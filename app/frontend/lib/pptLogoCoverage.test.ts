// @vitest-environment node
// Regression test: every fund in the reference database embeds an image in a real PPTX.
// This tests media embedding, rather than merely checking that a logo URL is present.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { buildDeck, type LogoImage } from "./pptExport";
import { planSlides } from "./pptPlan";
import type { FundProfile } from "./score";
import type { BannerRow } from "./selection";

const frontend = resolve(process.cwd());
const backend = resolve(frontend, "../backend/data");

function parseCsv(s: string): Array<Record<string, string>> {
  const lines = s.trim().replace(/^\uFEFF/, "").split(/\r?\n/);
  const keys = lines.shift()!.split(",");
  // fund names and logo asset paths are comma-free in the checked-in reference CSV.
  return lines.map((line) => Object.fromEntries(line.split(",").map((v, i) => [keys[i], v])));
}

const minimalProfile: FundProfile = {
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
};

describe("PPTX full-database logo embedding", () => {
  it("embeds one PNG image for each of the 112 reference funds, including CAPZA", async () => {
    const funds = parseCsv(readFileSync(join(backend, "funds.csv"), "utf8"));
    const entries = parseCsv(readFileSync(join(backend, "fund_logos.csv"), "utf8"));
    const byId = new Map(entries.map((r) => [r.fund_id, r]));
    expect(funds).toHaveLength(112);
    expect(entries).toHaveLength(funds.length);
    const logos: Record<string, LogoImage> = {};
    const rows: BannerRow[] = [];
    for (let i = 0; i < funds.length; i++) {
      const f = funds[i];
      const entry = byId.get(f.fund_id);
      expect(entry, `No logo row for ${f.fund_id}`).toBeDefined();
      expect(entry!.logo_url).toBe(`/logos/${f.fund_id}.png`);
      const buf = readFileSync(join(frontend, "public", entry!.logo_url.replace(/^\//, "")));
      const meta = await sharp(buf).metadata();
      expect(meta.format).toBe("png");
      expect(meta.width).toBeGreaterThan(1);
      expect(meta.height).toBeGreaterThan(1);
      logos[f.fund_id] = {
        data: `image/png;base64,${buf.toString("base64")}`,
        width: meta.width!,
        height: meta.height!,
      };
      rows.push({
        fundId: f.fund_id,
        fundName: f.management_company,
        strategyName: null,
        origin: "ranked",
        rank: i + 1,
        score: 75,
        confidence: null,
        starred: false,
        profile: minimalProfile,
      });
    }
    expect(logos["fund-031"], "CAPZA must have its own image").toBeDefined();
    const pptx = buildDeck(new PptxGenJS(), {
      slides: planSlides(rows),
      sector: "business_services",
      logos,
      userLogo: null,
    });
    const content = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
    const zip = await JSZip.loadAsync(content);
    const slideFiles = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p));
    const slideXmls = await Promise.all(slideFiles.map((p) => zip.file(p)!.async("string")));
    const pictureCount = slideXmls.reduce((sum, xml) => sum + (xml.match(/<p:pic\b/g) ?? []).length, 0);
    expect(pictureCount).toBe(112);
  }, 60000);
});
