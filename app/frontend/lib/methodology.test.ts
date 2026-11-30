import { describe, expect, it } from "vitest";

import { CRITERIA_TOTAL, MISSING_DATA_SHARE, SCORED_CRITERIA } from "./methodology";

// Values to keep equal to the engine's SCORING_CONFIG (config.py) and to app/docs/scoring.md.
describe("methodology content", () => {
  it("shows weights that add up to 100, as the engine requires", () => {
    expect(SCORED_CRITERIA.reduce((sum, c) => sum + c.weight, 0)).toBe(100);
    expect(SCORED_CRITERIA.map((c) => c.weight)).toEqual([40, 25, 15, 10, 10]);
  });

  it("counts the 9 active criteria of the confidence level and the neutral 50% rule", () => {
    expect(CRITERIA_TOTAL).toBe(9);
    expect(MISSING_DATA_SHARE).toBe(0.5);
  });
});
