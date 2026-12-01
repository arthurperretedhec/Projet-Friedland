import { describe, expect, it } from "vitest";

import type { FundProfile, Investment } from "./score";
import type { BannerRow } from "./selection";
import { bannerContent, logoSource, planSlides } from "./pptPlan";

const profile = (extra: Partial<FundProfile> = {}): FundProfile => ({
  website: null,
  source_url: null,
  last_fund_name: null,
  equity_ticket_min_eur_m: null,
  equity_ticket_max_eur_m: null,
  target_ev_min_eur_m: null,
  target_ev_max_eur_m: null,
  latest_investments_france: [],
  sector_investments: [],
  holdings_collected: false,
  ...extra,
});

// score null = fonds ajouté à la main (exclu par le moteur, donc sans tier).
function row(id: string, score: number | null, rank: number | null = null): BannerRow {
  return {
    fundId: id,
    fundName: `Fund ${id}`,
    strategyName: null,
    origin: score === null ? "added" : "ranked",
    rank,
    score,
    confidence: null,
    starred: false,
    profile: profile(),
  };
}

const ids = (slide: { rows: BannerRow[] }) => slide.rows.map((r) => r.fundId);

describe("planSlides", () => {
  it("groups by tier, Tier 1 first, then by score from highest to lowest", () => {
    // Tiers : >= 80 -> 1, >= 60 -> 2, sinon 3 (TIER_THRESHOLDS). Ordre d'entrée volontairement mélangé.
    const slides = planSlides([row("t3", 40), row("t1b", 85), row("t2", 70), row("t1a", 92)]);
    expect(slides.map((s) => s.subtitle)).toEqual([
      "Focus on Tier 1 funds (1/1)",
      "Focus on Tier 2 funds (1/1)",
      "Focus on Tier 3 funds (1/1)",
    ]);
    expect(slides.map(ids)).toEqual([["t1a", "t1b"], ["t2"], ["t3"]]);
  });

  it("never puts two tiers on the same slide, even when each has one fund", () => {
    const slides = planSlides([row("a", 90), row("b", 61)]);
    expect(slides).toHaveLength(2);
    expect(slides.map((s) => [s.group, ids(s)])).toEqual([
      [1, ["a"]],
      [2, ["b"]],
    ]);
  });

  it("puts 3 funds per slide at most; same title everywhere, (Cont’d) from the second slide", () => {
    const seven = [95, 94, 93, 92, 91, 90, 89].map((s, i) => row(`f${i}`, s));
    const slides = planSlides(seven);
    expect(slides.map((s) => s.rows.length)).toEqual([3, 3, 1]);
    expect(slides.map((s) => s.title)).toEqual(Array(3).fill("List of potential buyers"));
    expect(slides.map((s) => s.continued)).toEqual([false, true, true]);
    expect(slides.map((s) => s.subtitle)).toEqual([
      "Focus on Tier 1 funds (1/3)",
      "Focus on Tier 1 funds (2/3)",
      "Focus on Tier 1 funds (3/3)",
    ]);
  });

  it("keeps the engine rank for equal scores", () => {
    const slides = planSlides([row("second", 80, 2), row("first", 80, 1)]);
    expect(ids(slides[0])).toEqual(["first", "second"]);
  });

  it("puts manually added funds in a last group, in the order they were added", () => {
    const slides = planSlides([row("x", null), row("a", 50), row("y", null)]);
    expect(slides.map((s) => s.group)).toEqual([3, "other"]);
    expect(slides.map((s) => s.continued)).toEqual([false, true]); // a new tier is still a later slide
    expect(ids(slides[1])).toEqual(["x", "y"]);
    expect(slides[1].subtitle).toBe("Focus on funds added manually (1/1)");
  });

  it("gives no slide for an empty selection", () => {
    expect(planSlides([])).toEqual([]);
  });
});

const inv = (name: string, year: number | null, short: string | null): Investment => ({
  company_name: name,
  entry_year: year,
  country: "France",
  description_short: short,
  description_short_by_ai: true,
  description: null,
  source_url: "",
  sector: null,
  sector_by_ai: false,
});

describe("bannerContent", () => {
  it("uses the same texts as the preview: ticket, fund name, three holdings per column", () => {
    const r = {
      ...row("a", 90),
      starred: true,
      profile: profile({
        last_fund_name: "Abenex VI",
        ticket: { label: "", min_eur_m: 10, max_eur_m: 100, source_type: "base", source_url: "", to_confirm: false },
        holdings_collected: true,
        sector_investments: [inv("A", 2024, "Maker of a"), inv("B", null, "Maker of b"), inv("C", 2022, null), inv("D", 2021, "x")],
      }),
    };
    const c = bannerContent(r);
    expect(c.ticket).toBe("€[10-100]m");
    expect(c.fundLabel).toBe("Abenex VI");
    expect(c.starred).toBe(true);
    expect(c.sector.map((i) => [i.name, i.year, i.text])).toEqual([
      ["A", 2024, "Maker of a"],
      ["B", null, "Maker of b"],
      ["C", 2022, null],
    ]);
    expect(c.france).toEqual([]);
    expect(c.empty).toBe("No investment identified");
  });

  it("takes Amount and Vintage from the last fund raised; a final close needs no note", () => {
    const v = { name: "Abenex Industries 9.0", size_eur_m: 150, year: 2026, size_type: "target" as const, source_url: null, to_confirm: false };
    const c = bannerContent({ ...row("a", 90), profile: profile({ last_vehicle: v }) });
    expect([c.amount, c.fundLabel, c.amountNote, c.vintage]).toEqual(["€150m", "Abenex Industries 9.0", "target", "2026"]);
    const final = bannerContent({ ...row("a", 90), profile: profile({ last_vehicle: { ...v, size_type: "final_close" } }) });
    expect(final.amountNote).toBe("");
    // Year known, size not: no amount, no note.
    const yearOnly = bannerContent({ ...row("a", 90), profile: profile({ last_vehicle: { ...v, size_eur_m: null } }) });
    expect([yearOnly.amount, yearOnly.amountNote, yearOnly.vintage]).toEqual(["", "", "2026"]);
  });

  it("leaves missing data empty instead of failing", () => {
    const c = bannerContent(row("a", 90));
    expect(c.ticket).toBe("");
    expect(c.fundLabel).toBe("");
    expect([c.amount, c.vintage]).toEqual(["", ""]);
    expect(c.empty).toBe("Portfolio not yet collected");
  });
});

describe("logoSource", () => {
  it("serves local logos directly and relays logos from other sites through the API", () => {
    expect(logoSource("fund-031", "/logos/fund-031.png")).toBe("/logos/fund-031.png");
    expect(logoSource("fund-001", "https://example.org/a.png")).toBe("/api/logo/fund-001");
    expect(logoSource("fund-002", null)).toBeNull();
    expect(logoSource("fund-002", "javascript:alert(1)")).toBeNull();
  });
});
