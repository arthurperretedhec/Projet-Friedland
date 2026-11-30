import type { Criterion } from "@/lib/score";

/** Une part de la barre de décomposition du score : un critère noté (G1 secteur, G5 type, etc.). */
export type ScoreSegment = {
  id: string;
  label: string;
  points: number;
  max: number;
  /** Part remplie de la case du critère, de 0 à 100 (%). */
  fillPct: number;
  /** Points donnés par la règle neutre (donnée manquante), pas par une donnée vérifiée. */
  estimated: boolean;
  /** Bonus (G9) : s'ajoute aux 100 points des autres critères, le score reste plafonné à 100. */
  bonus: boolean;
};

/**
 * Critères notés dans l'ordre du moteur. La largeur de chaque case est son poids ; la somme des points
 * est le score du fonds (plafonné à 100 quand un bonus s'y ajoute). Les filtres (critères
 * éliminatoires) n'ont pas de points.
 */
export function scoreSegments(criteria: Criterion[]): ScoreSegment[] {
  return criteria
    .filter((c) => c.kind === "graded" && (c.max_points ?? 0) > 0)
    .map((c) => {
      const max = c.max_points as number;
      const points = c.points ?? 0;
      return {
        id: c.id,
        label: c.label,
        points,
        max,
        fillPct: Math.min(100, Math.max(0, (points / max) * 100)),
        estimated: c.status === "missing",
        bonus: c.bonus === true,
      };
    });
}

/** Texte lu par un lecteur d'écran à la place de la barre. */
export function breakdownLabel(segments: ScoreSegment[]): string {
  const parts = segments.map(
    (s) => `${s.label}${s.bonus ? " bonus" : ""} ${s.points} of ${s.max}${s.estimated ? " (estimated, missing data)" : ""}`,
  );
  const cap = segments.some((s) => s.bonus) ? " (score capped at 100)" : "";
  return `Score breakdown: ${parts.join(", ")}${cap}`;
}
