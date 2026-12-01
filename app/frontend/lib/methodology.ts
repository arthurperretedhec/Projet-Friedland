// Content of the Methodology page. The tier thresholds come from score.ts (the ranking uses them);
// the weights and confidence rules mirror the score engine's SCORING_CONFIG
// (app/backend/app/logic/scoring/config.py). If they change there, change them here too
// (a reminder sits in app/docs/scoring.md, "Modifier la configuration").
// The worked example is checked against the live API by e2e/methodology.spec.ts.

import type { Criterion } from "./score";

/** Graded criteria of the default configuration (v2): weights add up to 100. */
export const SCORED_CRITERIA = [
  { label: "Sector", weight: 40, rule: "Full points if the fund targets the sector, half if it is a generalist." },
  { label: "Fund type", weight: 25, rule: "Full points when the deal is the fund's core business, half when it is a secondary one." },
  { label: "Lead capacity", weight: 15, rule: "Can the fund lead the deal: take control, or act as the minority partner it is built to be." },
  { label: "Geography", weight: 10, rule: "Full points when France is named, half for a French region or a wider zone including France." },
  { label: "Transaction speciality", weight: 10, rule: "Transmission, buy-and-build or carve-out shown by the fund for this type of deal." },
] as const;

/** The three questions the weights answer, heaviest first (indexes into SCORED_CRITERIA). */
export const WEIGHT_GROUPS = [
  { question: "Does it invest in this sector?", criteria: [0], note: "The main signal on its own." },
  { question: "Can it do and lead this deal?", criteria: [1, 2], note: "Fund type and lead capacity." },
  { question: "Does it fit the details?", criteria: [3, 4], note: "Geography and transaction speciality." },
] as const;

/** Points of a weight group: the sum of its criteria's weights. */
export function groupWeight(group: (typeof WEIGHT_GROUPS)[number]): number {
  return group.criteria.reduce<number>((sum, i) => sum + SCORED_CRITERIA[i].weight, 0);
}

/** Eliminatory filters: failing one rules the fund out; they carry no points. */
export const FILTERS = ["Deal type", "Minimum equity ticket", "Maximum equity ticket", "Stake sought"] as const;

/** Margin around a published ticket range (E2, E3): 0.75 × minimum to 1.25 × maximum. */
export const TICKET_MARGIN = 0.25;

/** The filters as a banker reads them: three questions (minimum and maximum ticket together). */
export const GATES = [
  { title: "Deal type", text: "Does the fund do this kind of deal: LBO, build-up, minority, growth?" },
  {
    title: "Ticket size",
    text: `Is your equity ticket within the fund's published range? A ${TICKET_MARGIN * 100}% margin applies: a fund publishing €5–20m stays in from €3.75m to €25m.`,
  },
  { title: "Stake", text: "Does the fund take the majority or minority position you are offering?" },
] as const;

/** Share of a criterion's points given when the fund does not publish the data. */
export const MISSING_DATA_SHARE = 0.5;

/** Active criteria counted by the confidence level (4 filters + 5 scored criteria). */
export const CRITERIA_TOTAL = FILTERS.length + SCORED_CRITERIA.length;

/** Confidence level from the number of criteria whose data is not published. */
export const CONFIDENCE_LEVELS = [
  { level: "High", missing: "0 or 1 missing" },
  { level: "Medium", missing: "2 or 3 missing" },
  { level: "Low", missing: "4 or more missing" },
] as const;

/** Order used when two funds have the same score (scoring.md, "Départage des ex æquo"). */
export const TIE_BREAKS = [
  "Fewest missing data, filters included",
  "Best source quality (the fund's own description first)",
  "Strategy identifier, alphabetical",
] as const;

/** G9 proven experience: bonus per comparable holding, by closest NAF level, capped at 15. */
export const NAF_BONUS = {
  cap: 15,
  levels: [
    { level: "Same full code (e.g. 10.71C)", points: 7.5 },
    { level: "Same class, other letter", points: 5 },
    { level: "Same group (3 digits)", points: 3 },
    { level: "Same division (2 digits)", points: 1.5 },
  ],
} as const;

/** Universe of the screen: firms and strategies in the base, strategies set aside after review. */
export const DATABASE = { firms: 112, strategies: 153, setAside: 8 } as const;

/** Worked example, re-run through POST /api/score by e2e/methodology.spec.ts. */
export const EXAMPLE_DEAL = {
  request: {
    deal_type: "primary_lbo",
    sector: "industrials",
    enterprise_value_eur_m: 60,
    equity_ticket_eur_m: 25,
    stake_sought: "majority",
  },
  label: "Primary LBO of an industrial company · EV €60m · equity ticket €25m · majority",
  screened: 145,
  ruledOut: 77,
  passed: 68,
  firms: 60,
  tiers: { 1: 21, 2: 20, 3: 19 },
  /** Firms sharing the most common score in this example (8 firms at 90). */
  tie: { score: 90, firms: 8 },
} as const;

/** One firm of the example, as the ranking shows it (graded criteria only). */
export const EXAMPLE_FUND = {
  firm: "Abenex Capital SAS",
  strategy: "Abenex Industries 9.0",
  score: 90,
  known: 9,
  criteria: [
    { id: "G1", label: "Sector", kind: "graded", status: "full", status_label: "Full match", points: 40, max_points: 40, explanation: "Sector industrials targeted by the fund." },
    { id: "G5", label: "Fund type", kind: "graded", status: "full", status_label: "Full match", points: 25, max_points: 25, explanation: "Main fund type BUYOUT, matching the deal." },
    { id: "G6", label: "Lead capacity", kind: "graded", status: "full", status_label: "Full match", points: 15, max_points: 15, explanation: "Suited to lead a majority deal." },
    { id: "G7", label: "Geography", kind: "graded", status: "full", status_label: "Full match", points: 10, max_points: 10, explanation: "Investment area includes France." },
    { id: "G8", label: "Transaction speciality", kind: "graded", status: "none", status_label: "No match", points: 0, max_points: 10, explanation: "No transmission speciality stated." },
  ] satisfies Criterion[],
} as const;

/** What the score does not take into account (the honesty line of the v3 brief, 2026-12-01). */
export const NOT_COUNTED = [
  { title: "Remaining capacity", text: "How much the fund can still invest from its current vehicle." },
  { title: "Last fundraise", text: "When the fund last raised money. The fund panel shows it, the score does not use it." },
  { title: "Your relationship", text: "Past deals and contacts between your bank and the fund." },
] as const;
