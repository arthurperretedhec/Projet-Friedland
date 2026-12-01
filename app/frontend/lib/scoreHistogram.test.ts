import { describe, expect, it } from "vitest";

import { TIER_THRESHOLDS } from "@/lib/score";
import { histogramLabel, histogramSummary, scoreHistogram, thresholdAfter } from "@/lib/scoreHistogram";

// Scores renvoyés par POST /api/score le 2026-12-01 sur main 4eed3be (classement par société de gestion),
// LBO primaire, Food & beverage, majoritaire. Comptes par tranche faits à la main sur ces listes.
// VE 60 / ticket 25 : 60 sociétés ; 90–100 : 92,5 et 90 (2) ; 80–89 : six fois 80 (6) ; 70–79 : 77,5, six
// fois 75, 72,5, dix fois 70 (18) ; 60–69 : 67,5, 65, 62,5 x2, 60 x3 (7) ; moins de 60 : le reste (27).
const FB_60_25 = [
  92.5, 90, 80, 80, 80, 80, 80, 80, 77.5, 75, 75, 75, 75, 75, 75, 72.5, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 67.5, 65,
  62.5, 62.5, 60, 60, 60, 57.5, 57.5, 57.5, 57.5, 57.5, 55, 50, 50, 50, 45, 45, 45, 45, 45, 42.5, 42.5, 40, 37.5, 37.5,
  37.5, 37.5, 37.5, 37.5, 32.5, 32.5, 30, 25,
];
// VE 200 / ticket 80 : 46 sociétés ; 90 (1) ; 80 x2 (2) ; 77,5, 75 x3, 72,5, 70 x10 (15) ; 65 x2, 62,5 (3) ; 25.
const FB_200_80 = [
  90, 80, 80, 77.5, 75, 75, 75, 72.5, 70, 70, 70, 70, 70, 70, 70, 70, 70, 70, 65, 65, 62.5, 57.5, 57.5, 57.5, 57.5, 55,
  50, 50, 50, 45, 45, 45, 45, 45, 45, 42.5, 42.5, 40, 37.5, 37.5, 37.5, 37.5, 37.5, 32.5, 30, 25,
];

const counts = (scores: number[]) => scoreHistogram(scores).map((b) => b.count);
const total = (scores: number[]) => counts(scores).reduce((a, b) => a + b, 0);

describe("scoreHistogram", () => {
  it("has the five bands, top first, coloured by the tier of their lower bound", () => {
    const bands = scoreHistogram([]);
    expect(bands.map((b) => b.label)).toEqual(["90–100", "80–89", "70–79", "60–69", "Below 60"]);
    expect(bands.map((b) => b.tier)).toEqual([1, 1, 2, 2, 3]);
  });

  it("counts the F&B test case, EV 60 / ticket 25 (hand count)", () => {
    expect(FB_60_25).toHaveLength(60);
    expect(counts(FB_60_25)).toEqual([2, 6, 18, 7, 27]);
    expect(total(FB_60_25)).toBe(60);
  });

  it("counts the F&B test case, EV 200 / ticket 80 (hand count)", () => {
    expect(FB_200_80).toHaveLength(46);
    expect(counts(FB_200_80)).toEqual([1, 2, 15, 3, 25]);
    expect(total(FB_200_80)).toBe(46);
  });

  it("puts boundary scores in the band of their lower bound", () => {
    // 100 et 90 → 90–100 ; 89.9 et 80 → 80–89 ; 79.5 → 70–79 (Tier 2) ; 60 → 60–69 ; 59.9 et 0 → below 60.
    expect(counts([100, 90, 89.9, 80, 79.5, 60, 59.9, 0])).toEqual([2, 2, 1, 1, 2]);
  });

  it("always adds up to the number of ranked companies", () => {
    for (const scores of [[], [55], FB_60_25, FB_200_80, [100, 100, 0, 0]]) {
      expect(total(scores)).toBe(scores.length);
    }
  });
});

describe("thresholds and texts", () => {
  it("marks each tier threshold between the bands where the tier changes, from lib/score.ts", () => {
    const bands = scoreHistogram([]);
    expect(bands.map((_, i) => thresholdAfter(bands, i))).toEqual([
      null,
      `Tier 1 ≥ ${TIER_THRESHOLDS.tier1}`,
      null,
      `Tier 2 ≥ ${TIER_THRESHOLDS.tier2}`,
      null,
    ]);
  });

  it("summarises Tier 1 with the same total as the list", () => {
    expect(histogramSummary(FB_60_25)).toBe("8 of 60 firms reach Tier 1");
    expect(histogramSummary(FB_200_80)).toBe("3 of 46 firms reach Tier 1");
    expect(histogramSummary([85, 40])).toBe("1 of 2 firms reaches Tier 1");
    expect(histogramSummary([85, 40], 41)).toBe("1 of 2 firms reaches Tier 1 · 41 ruled out by the filters");
  });

  it("reads the whole chart as one sentence for screen readers", () => {
    expect(histogramLabel(scoreHistogram(FB_200_80))).toBe(
      "Score distribution: 90–100: 1 firm; 80–89: 2 firms; 70–79: 15 firms; 60–69: 3 firms; Below 60: 25 firms. " +
        `Tier 1 starts at ${TIER_THRESHOLDS.tier1}, Tier 2 at ${TIER_THRESHOLDS.tier2}.`,
    );
  });
});
