import { describe, expect, it } from "vitest";

import {
  CRITERIA_TOTAL,
  EXAMPLE_DEAL,
  EXAMPLE_FUND,
  groupWeight,
  MISSING_DATA_SHARE,
  SCORED_CRITERIA,
  TICKET_MARGIN,
  WEIGHT_GROUPS,
} from "./methodology";
import { tierOf } from "./score";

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

  it("groups every criterion once, heaviest group first (40, 40, 20)", () => {
    const groups = WEIGHT_GROUPS.map(groupWeight);
    expect(groups).toEqual([40, 40, 20]);
    expect(WEIGHT_GROUPS.flatMap((g) => [...g.criteria]).sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("states the ticket example by hand: €5–20m with a 25% margin is €3.75–25m", () => {
    expect(5 * (1 - TICKET_MARGIN)).toBe(3.75);
    expect(20 * (1 + TICKET_MARGIN)).toBe(25);
  });

  it("keeps the worked example consistent: 40 + 25 + 15 + 10 + 0 = 90, Tier 1, funnel adds up", () => {
    expect(EXAMPLE_FUND.criteria.reduce((s, c) => s + (c.points ?? 0), 0)).toBe(EXAMPLE_FUND.score);
    expect(tierOf(EXAMPLE_FUND.score)).toBe(1);
    expect(EXAMPLE_DEAL.ruledOut + EXAMPLE_DEAL.passed).toBe(EXAMPLE_DEAL.screened);
    const t = EXAMPLE_DEAL.tiers;
    expect(t[1] + t[2] + t[3]).toBe(EXAMPLE_DEAL.firms);
  });
});
