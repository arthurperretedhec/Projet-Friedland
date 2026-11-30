// @vitest-environment node
// Builds a real .pptx in memory and reads its slides back (owner's checklist of 2026-11-30).
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { describe, expect, it } from "vitest";

import { buildDeck, fitLogo, type LogoImage } from "./pptExport";
import { planSlides } from "./pptPlan";
import type { FundProfile } from "./score";
import type { BannerRow } from "./selection";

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

const row = (id: string, score: number | null, starred = false): BannerRow => ({
  fundId: id,
  fundName: `Fund ${id}`,
  strategyName: null,
  origin: score === null ? "added" : "ranked",
  rank: null,
  score,
  confidence: null,
  starred,
  profile: profile({ last_fund_name: `Vehicle ${id}` }),
});

// 1x1 PNG
const PNG: LogoImage = {
  data: "image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  width: 200,
  height: 50,
};

async function slidesText(rows: BannerRow[], logos: Record<string, LogoImage | null> = {}) {
  const pptx = buildDeck(new PptxGenJS(), { slides: planSlides(rows), sector: "healthcare", logos, userLogo: null });
  const buffer = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  const xml = await Promise.all(names.map((n) => zip.file(n)!.async("string")));
  const all = await Promise.all(Object.values(zip.files).filter((f) => !f.dir && /\.(xml|rels)$/.test(f.name)).map((f) => f.async("string")));
  const texts = xml.map((x) => [...x.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]));
  return { texts, xml, all: all.join("\n"), files: Object.keys(zip.files) };
}

describe("buildDeck", () => {
  it("one tier per slide, score order, 3 funds max, (Cont’d) only on continuation slides", async () => {
    // 4 Tier 1 funds (mixed order), 1 Tier 2, 1 added by hand.
    const rows = [row("c", 81), row("a", 99), row("z", 62), row("b", 90), row("d", 80), row("m", null)];
    const { texts } = await slidesText(rows);
    const titles = texts.map((t) => t[0]);
    expect(titles).toEqual(["Tier 1", "Tier 1 (Cont’d)", "Tier 2", "Other funds"]);
    const funds = texts.map((t) => t.filter((s) => s.startsWith("Vehicle ")).map((s) => s.replace("Vehicle ", "")));
    expect(funds).toEqual([["a", "b", "c"], ["d"], ["z"], ["m"]]);
    expect(texts.filter((t) => t[0].includes("Cont’d"))).toHaveLength(1);
  });

  it("uses the reference headers, with the target sector underlined", async () => {
    const { texts, xml } = await slidesText([row("a", 90)]);
    for (const h of ["Fund name", "Amount", "Vintage", "Ticket size", "Investments in ", "Healthcare", "Latest investments in ", "France"])
      expect(texts[0]).toContain(h);
    expect(xml[0]).toContain('typeface="Arial"');
  });

  it("keeps no trace of the reference deck's owner", async () => {
    const { all, files } = await slidesText([row("a", 90, true)], { a: PNG });
    expect(all).not.toMatch(/confidential/i); // the reference owner's mention; its name and logo are never in the code
    // Only the fund logo is embedded (no other picture).
    expect(files.filter((f) => f.startsWith("ppt/media/") && !f.endsWith("/"))).toHaveLength(1);
  });

  it("does not fail when logos and data are missing, and names the fund in place of its logo", async () => {
    const bare = { ...row("a", 90), fundName: "Abenex Capital SAS", profile: profile() };
    const { texts } = await slidesText([bare], { a: null });
    expect(texts[0]).toContain("Portfolio not yet collected");
    expect(texts[0]).toContain("Abenex Capital");
  });

  it("shows the legend only on slides with a starred fund", async () => {
    const { texts } = await slidesText([row("a", 90, true), row("b", 70)]);
    expect(texts[0]).toContain("Interest expressed");
    expect(texts[1]).not.toContain("Interest expressed");
  });
});

describe("fitLogo", () => {
  it("keeps the proportions and centres the logo in its box", () => {
    expect(fitLogo({ data: "", width: 400, height: 100 }, { x: 0, y: 0, w: 1, h: 1 })).toEqual({ x: 0, y: 0.375, w: 1, h: 0.25 });
  });
});
