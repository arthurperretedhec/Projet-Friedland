import { TIER_THRESHOLDS, type Tier, tierOf } from "@/lib/score";

/** Une tranche de l'histogramme « Score distribution ». */
export type HistogramBand = {
  label: string;
  /** Borne basse incluse ; la borne haute est la borne basse de la tranche du dessus (exclue). */
  min: number;
  count: number;
  /** Tier de la borne basse (tierOf) : donne la couleur de la barre. */
  tier: Tier;
};

// Tranches de 10 points, de la plus haute à la plus basse. Elles tombent pile sur les seuils actuels
// (80 et 60) ; si un seuil de lib/score.ts change (ex. 75), une tranche mélangerait deux Tiers et sa
// couleur suivrait sa borne basse.
const BANDS: { label: string; min: number }[] = [
  { label: "90–100", min: 90 },
  { label: "80–89", min: 80 },
  { label: "70–79", min: 70 },
  { label: "60–69", min: 60 },
  { label: "Below 60", min: Number.NEGATIVE_INFINITY },
];

/** Nombre de sociétés classées par tranche de score : la somme des comptes = nombre de scores. */
export function scoreHistogram(scores: number[]): HistogramBand[] {
  const bands = BANDS.map((b) => ({ ...b, count: 0, tier: tierOf(b.min) }));
  for (const score of scores) {
    const band = bands.find((b) => score >= b.min) ?? bands[bands.length - 1];
    band.count += 1;
  }
  return bands;
}

/** Libellé du seuil à tracer sous la tranche i (là où le Tier change), sinon null. */
export function thresholdAfter(bands: HistogramBand[], i: number): string | null {
  const next = bands[i + 1];
  if (!next || next.tier === bands[i].tier) return null;
  const tier = bands[i].tier;
  return `Tier ${tier} ≥ ${tier === 1 ? TIER_THRESHOLDS.tier1 : TIER_THRESHOLDS.tier2}`;
}

const firms = (n: number) => `${n} firm${n === 1 ? "" : "s"}`;

/**
 * Phrase sous le titre, ex. « 8 of 60 firms reach Tier 1 · 41 ruled out by the filters » (Tier 1 compté avec
 * tierOf, comme la liste). C'est le seul résumé chiffré du classement : il remplace les anciennes tuiles.
 */
export function histogramSummary(scores: number[], ruledOut?: number): string {
  const tier1 = scores.filter((s) => tierOf(s) === 1).length;
  const ranked = `${tier1} of ${firms(scores.length)} ${tier1 === 1 ? "reaches" : "reach"} Tier 1`;
  return ruledOut === undefined ? ranked : `${ranked} · ${ruledOut} ruled out by the filters`;
}

/** Texte lu par un lecteur d'écran à la place des barres. */
export function histogramLabel(bands: HistogramBand[]): string {
  const parts = bands.map((b) => `${b.label}: ${firms(b.count)}`).join("; ");
  return `Score distribution: ${parts}. Tier 1 starts at ${TIER_THRESHOLDS.tier1}, Tier 2 at ${TIER_THRESHOLDS.tier2}.`;
}
