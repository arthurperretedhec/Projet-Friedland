import type { RankedCompany, Tier } from "@/lib/score";
import { histogramLabel, histogramSummary, scoreHistogram, thresholdAfter } from "@/lib/scoreHistogram";

// Mêmes couleurs que les petites barres de score du classement (globals.css, --tierN-bar).
const BAR: Record<Tier, string> = {
  1: "bg-[var(--tier1-bar)]",
  2: "bg-[var(--tier2-bar)]",
  3: "bg-[var(--tier3-bar)]",
};

/**
 * Histogramme « Score distribution » : nombre de sociétés de gestion classées par tranche de 10 points,
 * calculé sur tout le classement renvoyé par POST /api/score (même total que « Compatible companies »),
 * pas sur les lignes filtrées à l'écran. Les seuils viennent de TIER_THRESHOLDS (lib/score.ts).
 */
export function ScoreHistogram({ companies, ruledOut }: { companies: RankedCompany[]; ruledOut?: number }) {
  const scores = companies.map((c) => c.score);
  if (scores.length === 0) return null;
  const bands = scoreHistogram(scores);
  const max = Math.max(...bands.map((b) => b.count));

  return (
    <section aria-labelledby="histogram-heading" data-testid="score-histogram" className="border border-[var(--border)] px-5 py-4">
      <h3 id="histogram-heading" className="label-caps">
        Score distribution
      </h3>
      <p className="mt-1 text-sm" data-testid="histogram-summary">
        {histogramSummary(scores, ruledOut)}
      </p>
      <div role="img" aria-label={histogramLabel(bands)} className="mt-3 flex flex-col gap-1.5">
        {bands.map((b, i) => {
          const threshold = thresholdAfter(bands, i);
          return (
            <div key={b.label}>
              <div className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-xs" data-testid="histogram-band">
                <span className="tabular-nums text-[var(--muted)]">{b.label}</span>
                <span className="flex items-center gap-2">
                  {b.count > 0 && <span className={`bar-grow h-3.5 ${BAR[b.tier]}`} style={{ width: `${(b.count / max) * 85}%` }} />}
                  <span className="tabular-nums font-medium text-[var(--heading)]">{b.count}</span>
                </span>
              </div>
              {threshold && (
                <div className="mt-1.5 flex items-center gap-2 text-[10px] tracking-wide text-[var(--muted)] uppercase">
                  <span className="flex-1 border-t border-dashed border-[var(--border-strong)]" />
                  {threshold}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
