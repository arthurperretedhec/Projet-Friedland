// PowerPoint export: which fund goes on which slide, and what each banner says.
// No layout here (see pptExport.ts): only ordering and texts, so they can be tested.
//
// Rules (owner, 2026-11-30): funds grouped by tier (Tier 1, 2, 3), each tier sorted by the score the
// engine already computed (highest first), a new slide for every tier, 3 funds per slide at most.
// Title (owner, 2026-12-01): "List of potential buyers" on every slide, as in the reference deck, with
// "(Cont’d)" (not bold) from the second slide on; the subtitle names the tier and the page. Funds added by hand
// (excluded by the engine, so without a score) come last, in an "Other funds" group.

import { tierOf, type Tier } from "./score";
import { type BannerRow, fundAmount, fundTicket, fundVintage, investmentText } from "./selection";

export const FUNDS_PER_SLIDE = 3;
export const HOLDINGS_PER_COLUMN = 3; // same as the preview (BannerPreview)

export type SlideGroup = Tier | "other";

export const DECK_TITLE = "List of potential buyers";
export const CONTINUED = " (Cont’d)";

export type SlidePlan = {
  group: SlideGroup;
  title: string;
  continued: boolean; // second slide and after: the title is followed by "(Cont’d)", not bold
  subtitle: string;
  rows: BannerRow[];
};

const GROUP_ORDER: SlideGroup[] = [1, 2, 3, "other"];
const GROUP_FOCUS: Record<string, string> = {
  1: "Tier 1 funds",
  2: "Tier 2 funds",
  3: "Tier 3 funds",
  other: "funds added manually",
};

function groupOf(row: BannerRow): SlideGroup {
  return row.score === null ? "other" : tierOf(row.score);
}

/** Slides of the export, in order. Scores are the engine's, never recomputed here. */
export function planSlides(rows: BannerRow[]): SlidePlan[] {
  const slides: SlidePlan[] = [];
  for (const group of GROUP_ORDER) {
    const members = rows.filter((r) => groupOf(r) === group);
    if (group !== "other")
      members.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (a.rank ?? Infinity) - (b.rank ?? Infinity));
    const pages = Math.ceil(members.length / FUNDS_PER_SLIDE);
    for (let page = 0; page < pages; page++) {
      slides.push({
        group,
        title: DECK_TITLE,
        continued: slides.length > 0,
        subtitle: `Focus on ${GROUP_FOCUS[String(group)]} (${page + 1}/${pages})`,
        rows: members.slice(page * FUNDS_PER_SLIDE, (page + 1) * FUNDS_PER_SLIDE),
      });
    }
  }
  return slides;
}

export type HoldingLine = { name: string; year: number | null; text: string | null };

export type BannerContent = {
  fundId: string;
  fundName: string;
  amount: string; // size of the last fund raised, e.g. "€550m"; "" when unknown
  amountNote: string; // "first close" or "target" when the size is not a final close; else ""
  fundLabel: string; // fund (vehicle) name under the amount; "" when unknown
  vintage: string; // year of the last fund raised; "" when unknown
  ticket: string; // "" when unknown
  starred: boolean;
  logoUrl: string | null;
  logoWhite: boolean;
  sector: HoldingLine[];
  france: HoldingLine[];
  empty: string; // text of an empty column, as in the preview
};

/** Where the browser can read a logo: local files directly, other sites through GET /api/logo. */
export function logoSource(fundId: string, url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/logos/")) return url;
  if (url.startsWith("https://")) return `/api/logo/${encodeURIComponent(fundId)}`;
  return null;
}

const lines = (items: BannerRow["profile"]["sector_investments"]): HoldingLine[] =>
  items.slice(0, HOLDINGS_PER_COLUMN).map((inv) => ({
    name: inv.company_name,
    year: inv.entry_year,
    text: investmentText(inv).text,
  }));

/** Texts of one banner, taken from the same helpers as the preview. Missing data stays empty. */
export function bannerContent(row: BannerRow): BannerContent {
  const p = row.profile;
  const amount = fundAmount(p);
  return {
    fundId: row.fundId,
    fundName: row.fundName,
    amount: amount.amount ?? "",
    amountNote: amount.note ?? "",
    fundLabel: amount.name ?? "",
    vintage: fundVintage(p) ?? "",
    ticket: fundTicket(p) ?? "",
    starred: row.starred,
    logoUrl: logoSource(row.fundId, p.logo_url),
    logoWhite: !!p.logo_white,
    sector: lines(p.sector_investments ?? []),
    france: lines(p.latest_investments_france ?? []),
    empty: p.holdings_collected ? "No investment identified" : "Portfolio not yet collected",
  };
}
