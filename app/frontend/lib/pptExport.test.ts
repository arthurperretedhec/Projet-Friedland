// @vitest-environment node
// Builds a real .pptx in memory and reads its slides back (owner's checklist of 2026-11-30).
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { describe, expect, it } from "vitest";

import { PPT_COLORS, PPT_THEME, themeShade } from "./exportBranding";
import { BULLET_XML, buildDeck, fitLogo, gradientLine, type LogoImage, mixColor, withSquareBullets, withThemeColors } from "./pptExport";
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
  it("one tier per slide, score order, 3 funds max, (Cont’d) from the second slide, not bold", async () => {
    // 4 Tier 1 funds (mixed order), 1 Tier 2, 1 added by hand.
    const rows = [row("c", 81), row("a", 99), row("z", 62), row("b", 90), row("d", 80), row("m", null)];
    const { texts, xml } = await slidesText(rows);
    expect(texts.map((t) => t[0])).toEqual(Array(4).fill("List of potential buyers"));
    expect(texts.map((t) => t[1] === " (Cont’d)")).toEqual([false, true, true, true]);
    expect(texts.map((t) => t.find((s) => s.startsWith("Focus on")))).toEqual([
      "Focus on Tier 1 funds (1/2)",
      "Focus on Tier 1 funds (2/2)",
      "Focus on Tier 2 funds (1/1)",
      "Focus on funds added manually (1/1)",
    ]);
    // The title is bold, "(Cont’d)" is not.
    expect(xml[1]).toMatch(/<a:rPr[^>]*\bb="1"[^>]*>(?:(?!<a:t>).)*<a:t>List of potential buyers</s);
    expect(xml[1]).toMatch(/<a:rPr(?:(?!b="1")[^>])*>(?:(?!<a:t>).)*<a:t> \(Cont’d\)</s);
    const funds = texts.map((t) => t.filter((s) => s.startsWith("Vehicle ")).map((s) => s.replace("Vehicle ", "")));
    expect(funds).toEqual([["a", "b", "c"], ["d"], ["z"], ["m"]]);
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

  it("shows a dash in the amount, vintage and ticket cells when the data is missing", async () => {
    const bare = { ...row("a", 90), profile: profile() };
    const { texts } = await slidesText([bare], { a: null });
    expect(texts[0].filter((t) => t === "-")).toHaveLength(3);
    // Known values are shown as they are, with no dash.
    const full = { ...row("b", 90), profile: profile({ last_fund_name: "Abenex VI", ticket: { label: "", min_eur_m: 10, max_eur_m: 100, source_type: "base", source_url: "", to_confirm: false } }) };
    const known = await slidesText([full], { b: null });
    expect(known.texts[0]).toContain("Abenex VI");
    expect(known.texts[0]).toContain("€[10-100]m");
    expect(known.texts[0].filter((t) => t === "-")).toHaveLength(1); // vintage unknown
  });

  it("fills Amount and Vintage from the last fund raised (fund_vehicles.csv)", async () => {
    const lastVehicle = { name: "Access Fund IX", size_eur_m: 1100, year: 2022, size_type: "first_close" as const, source_url: "https://ex.com", to_confirm: true };
    const full = { ...row("b", 90), profile: profile({ last_fund_name: "Old name", last_vehicle: lastVehicle }) };
    const { texts } = await slidesText([full], { b: null });
    expect(texts[0]).toContain("€1.1bn");
    expect(texts[0]).toContain("Access Fund IX"); // the vehicle's name wins over the database's
    expect(texts[0]).not.toContain("Old name");
    expect(texts[0]).toContain("(first close)");
    expect(texts[0]).toContain("2022");
    expect(texts[0].filter((t) => t === "-")).toHaveLength(1); // only the unknown ticket
  });

  it("puts the two gradient lines of the reference on a slide master used by every slide", async () => {
    const pptx = buildDeck(new PptxGenJS(), { slides: planSlides([row("a", 90), row("b", 70)]), sector: "healthcare", logos: {}, userLogo: null });
    const zip = await JSZip.loadAsync((await pptx.write({ outputType: "nodebuffer" })) as Buffer);
    const layouts = await Promise.all(Object.keys(zip.files).filter((n) => /slideLayouts\/slideLayout\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async("string")));
    const master = layouts.find((x) => x.includes('name="BANNERS"'));
    expect(master).toBeDefined();
    expect(master!.match(/<p:sp>/g)!.length).toBeGreaterThanOrEqual(80); // 2 lines x 40 segments
    for (const n of ["ppt/slides/_rels/slide1.xml.rels", "ppt/slides/_rels/slide2.xml.rels"]) {
      const rels = await zip.file(n)!.async("string");
      const target = rels.match(/slideLayouts\/(slideLayout\d+\.xml)/)![1];
      expect(await zip.file(`ppt/slideLayouts/${target}`)!.async("string")).toContain('name="BANNERS"');
    }
  });

  it("shows the legend only on slides with a starred fund", async () => {
    const { texts } = await slidesText([row("a", 90, true), row("b", 70)]);
    expect(texts[0]).toContain("Interest expressed");
    expect(texts[1]).not.toContain("Interest expressed");
  });
});

describe("master lines", () => {
  it("mixes colours from one end to the other", () => {
    expect(mixColor("000000", "FFFFFF", 0)).toBe("000000");
    expect(mixColor("000000", "FFFFFF", 1)).toBe("FFFFFF");
    expect(mixColor("000000", "FF0080", 0.5)).toBe("800040");
  });

  it("draws a line as 40 segments covering its whole width, from the first colour to the second", () => {
    const parts = gradientLine(1, 2, 8, "000000", "FFFFFF")! as { rect: { x: number; w: number; fill: { color: string } } }[];
    expect(parts).toHaveLength(40);
    expect(parts[0].rect.x).toBe(1);
    expect(parts[39].rect.x + parts[39].rect.w).toBeGreaterThanOrEqual(9);
    expect([parts[0].rect.fill.color, parts[39].rect.fill.color]).toEqual(["000000", "FFFFFF"]);
  });
});

describe("fitLogo", () => {
  it("keeps the proportions and centres the logo in its box", () => {
    expect(fitLogo({ data: "", width: 400, height: 100 }, { x: 0, y: 0, w: 1, h: 1 })).toEqual({ x: 0, y: 0.375, w: 1, h: 0.25 });
  });
});

describe("violet theme", () => {
  it("computes PowerPoint shades by scaling the HSL luminance (hand-worked values)", () => {
    expect(themeShade("FF0000", 0.5)).toBe("800000"); // red: L 0.5 -> 0.25
    expect(themeShade("808080", 0.5)).toBe("404040"); // grey: L 0.502 -> 0.251
    expect(themeShade("000000", 0.2, 0.8)).toBe("CCCCCC"); // "lighter 80%" of black: L 0 -> 0.8
    expect(themeShade("FFFFFF", 0.2, 0.8)).toBe("FFFFFF");
  });

  it("uses the reference's shades of its theme, on violet colours", () => {
    expect(PPT_COLORS.title).toBe(themeShade(PPT_THEME.accent1, 0.75));
    expect(PPT_COLORS.headerFill).toBe(themeShade(PPT_THEME.accent2, 0.2, 0.8));
    expect(PPT_COLORS.subtitle).toBe(themeShade(PPT_THEME.accent3, 0.75));
    expect(PPT_COLORS.lineDark).toBe(PPT_COLORS.title);
  });

  it("writes the violet theme colours into the file, with none of the stock Office palette", async () => {
    const pptx = buildDeck(new PptxGenJS(), { slides: planSlides([row("a", 90)]), sector: "healthcare", logos: {}, userLogo: null });
    const file = await withThemeColors((await pptx.write({ outputType: "nodebuffer" })) as Buffer, "uint8array");
    const zip = await JSZip.loadAsync(file);
    const theme = await zip.file("ppt/theme/theme1.xml")!.async("string");
    expect(theme).toContain(`<a:accent1><a:srgbClr val="${PPT_THEME.accent1}"/></a:accent1>`);
    expect(theme).toContain(`<a:accent3><a:srgbClr val="${PPT_THEME.accent3}"/></a:accent3>`);
    expect(theme.match(/<a:clrScheme\b/g)).toHaveLength(1);
    expect(theme).not.toContain("4472C4"); // Office's default accent1 blue
    expect(Object.keys(zip.files)).toContain("ppt/slides/slide1.xml");
  });

  it("draws the square bullets like the preview: violet, Arial, smaller than the text", async () => {
    const rows = [row("a", 90)];
    rows[0].profile.sector_investments = [{ company_name: "Holding A", entry_year: 2021 } as never];
    const pptx = buildDeck(new PptxGenJS(), { slides: planSlides(rows), sector: "healthcare", logos: {}, userLogo: null });
    const file = await withThemeColors((await pptx.write({ outputType: "uint8array" })) as Uint8Array, "uint8array");
    const slide = await (await JSZip.loadAsync(file)).file("ppt/slides/slide1.xml")!.async("string");
    expect(slide).toContain(BULLET_XML);
    expect(slide).not.toContain('<a:buSzPct val="100000"/><a:buChar');
    expect(BULLET_XML).toContain(`<a:srgbClr val="${PPT_COLORS.title}"/>`);
    expect(withSquareBullets('<a:buSzPct val="100000"/><a:buChar char="&#x2022;"/>')).toContain("2022"); // other bullets untouched
  });
});
