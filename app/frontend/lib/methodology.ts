// Content of the Methodology page. The tier thresholds come from score.ts (the ranking uses them);
// the weights and confidence rules mirror the score engine's SCORING_CONFIG
// (app/backend/app/logic/scoring/config.py). If they change there, change them here too
// (a reminder sits in app/docs/scoring.md, "Modifier la configuration").

/** Graded criteria of the default configuration (v2): weights add up to 100. */
export const SCORED_CRITERIA = [
  { label: "Sector", weight: 40, rule: "Full points if the fund targets the sector, half if it is a generalist." },
  { label: "Fund type", weight: 25, rule: "Full points when the deal is the fund's core business, half when it is a secondary one." },
  { label: "Lead capacity", weight: 15, rule: "Can the fund lead the deal: take control, or act as the minority partner it is built to be." },
  { label: "Geography", weight: 10, rule: "Full points when France is named, half for a French region or a wider zone including France." },
  { label: "Transaction speciality", weight: 10, rule: "Transmission, buy-and-build or carve-out shown by the fund for this type of deal." },
] as const;

/** Eliminatory filters: failing one rules the fund out; they carry no points. */
export const FILTERS = ["Deal type", "Minimum equity ticket", "Maximum equity ticket", "Stake sought"] as const;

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
