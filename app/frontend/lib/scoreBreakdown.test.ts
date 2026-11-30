import { describe, expect, it } from "vitest";

import type { Criterion } from "@/lib/score";
import { breakdownLabel, scoreSegments } from "@/lib/scoreBreakdown";

function crit(id: string, kind: Criterion["kind"], status: string, points: number | null, max: number | null): Criterion {
  return { id, label: id, kind, status, status_label: status, points, max_points: max, explanation: "" };
}

// DEMEA Agro, cas F&B (LBO primaire, VE 65, ticket 30) : détail lu dans le panneau et recalculé à la
// main avec les poids de scoring.md : 40 + 25 + 7,5 (rôle « contrôle non vérifié » = 50 % de 15) + 10 + 10 = 92,5.
const demea: Criterion[] = [
  crit("deal_type", "eliminatory", "pass", null, null),
  crit("ticket_min", "eliminatory", "missing", null, null),
  crit("sector", "graded", "full", 40, 40),
  crit("fund_type", "graded", "full", 25, 25),
  crit("lead_capacity", "graded", "partial", 7.5, 15),
  crit("geography", "graded", "full", 10, 10),
  crit("speciality", "graded", "full", 10, 10),
];

describe("scoreSegments", () => {
  it("keeps only graded criteria, in order, and their points add up to the score", () => {
    const segs = scoreSegments(demea);
    expect(segs.map((s) => s.id)).toEqual(["sector", "fund_type", "lead_capacity", "geography", "speciality"]);
    expect(segs.map((s) => s.max)).toEqual([40, 25, 15, 10, 10]);
    expect(segs.reduce((t, s) => t + s.points, 0)).toBe(92.5);
    expect(segs.find((s) => s.id === "lead_capacity")?.fillPct).toBe(50);
    expect(segs.find((s) => s.id === "sector")?.fillPct).toBe(100);
  });

  it("marks points given for missing data as estimated", () => {
    // Donnée manquante : 50 % des points (règle neutre), soit 5 / 10.
    const segs = scoreSegments([crit("geography", "graded", "missing", 5, 10), crit("sector", "graded", "none", 0, 40)]);
    expect(segs[0]).toMatchObject({ points: 5, max: 10, fillPct: 50, estimated: true });
    expect(segs[1]).toMatchObject({ points: 0, fillPct: 0, estimated: false });
  });

  it("treats null points as 0, skips criteria without a weight and clamps the fill to 0-100", () => {
    const segs = scoreSegments([
      crit("a", "graded", "none", null, 10),
      crit("b", "graded", "full", 5, 0),
      crit("c", "graded", "full", 12, 10),
      crit("d", "graded", "full", -1, 10),
    ]);
    expect(segs.map((s) => [s.id, s.fillPct])).toEqual([["a", 0], ["c", 100], ["d", 0]]);
  });
});

describe("breakdownLabel", () => {
  it("reads the whole breakdown as one sentence for screen readers", () => {
    expect(breakdownLabel(scoreSegments(demea.slice(2, 5)))).toBe(
      "Score breakdown: sector 40 of 40, fund_type 25 of 25, lead_capacity 7.5 of 15",
    );
    expect(breakdownLabel(scoreSegments([crit("geo", "graded", "missing", 5, 10)]))).toBe(
      "Score breakdown: geo 5 of 10 (estimated, missing data)",
    );
  });
});

describe("bonus criterion (G9)", () => {
  // Spécialiste brasserie (100 sur les critères v2) qui détient une brasserie de même NAF : +15, score plafonné à 100.
  const withBonus: Criterion[] = [...demea, { ...crit("Proven experience", "graded", "full", 15, 15), bonus: true }];
  it("marks only the bonus segment and keeps its weight", () => {
    const segs = scoreSegments(withBonus);
    expect(segs.map((s) => s.bonus)).toEqual([false, false, false, false, false, true]);
    expect(segs[5]).toMatchObject({ points: 15, max: 15, fillPct: 100 });
  });
  it("says the score is capped for screen readers", () => {
    expect(breakdownLabel(scoreSegments(withBonus.slice(7)))).toBe(
      "Score breakdown: Proven experience bonus 15 of 15 (score capped at 100)",
    );
  });
});
