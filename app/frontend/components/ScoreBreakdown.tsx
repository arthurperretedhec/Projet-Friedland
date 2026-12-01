import type { Criterion } from "@/lib/score";
import { breakdownLabel, type ScoreSegment, scoreSegments } from "@/lib/scoreBreakdown";

const WON = "bg-[var(--accent)]";
const ESTIMATED = "score-estimated";
const MISSED = "bg-[var(--score-missed)]";

function swatchClass(s: ScoreSegment): string {
  if (s.estimated) return ESTIMATED;
  return s.points > 0 ? WON : MISSED;
}

function Swatch({ className }: { className: string }) {
  return <span aria-hidden="true" className={`inline-block h-3 w-3 shrink-0 ${className}`} />;
}

/**
 * Barre de décomposition du score : une case par critère noté, de largeur égale à son poids (un bonus,
 * G9, est séparé par un espace plus large et marqué « bonus » ; le score reste plafonné à 100),
 * remplie à hauteur des points obtenus. Aubergine uni = points gagnés, hachures aubergine = points
 * estimés (donnée manquante), gris = points manqués. Couleurs décoratives : les chiffres sont toujours
 * écrits dans la légende.
 */
export function ScoreBreakdown({ criteria }: { criteria: Criterion[] }) {
  const segments = scoreSegments(criteria);
  if (segments.length === 0) return null;
  const anyEstimated = segments.some((s) => s.estimated);
  const anyBonus = segments.some((s) => s.bonus);

  return (
    <div data-testid="score-breakdown" className="mb-3">
      <div role="img" aria-label={breakdownLabel(segments)} className="flex h-3.5 w-full gap-0.5">
        {segments.map((s) => (
          <div
            key={s.id}
            data-testid="score-segment"
            className={`h-full ${MISSED} ${s.bonus ? "ml-1.5" : ""}`}
            style={{ flexGrow: s.max, flexBasis: 0 }}
            title={`${s.label}${s.bonus ? " (bonus)" : ""}: ${s.points} / ${s.max}`}
          >
            <div className={`bar-grow h-full ${s.estimated ? ESTIMATED : WON}`} style={{ width: `${s.fillPct}%` }} />
          </div>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {segments.map((s) => (
          <li key={s.id} className="flex items-center gap-1.5">
            <Swatch className={swatchClass(s)} />
            <span>
              {s.label}
              {s.bonus && " (bonus)"}
            </span>
            <span className="tabular-nums text-[var(--muted)]">
              {s.bonus ? `+${s.points} / ${s.max}` : `${s.points} / ${s.max}`}
              {s.estimated && " (estimated)"}
            </span>
          </li>
        ))}
      </ul>
      <p data-testid="score-key" className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
        <span className="flex items-center gap-1.5">
          <Swatch className={WON} /> Points won
        </span>
        {anyEstimated && (
          <span className="flex items-center gap-1.5">
            <Swatch className={ESTIMATED} /> Estimated: the fund&apos;s data is missing
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <Swatch className={MISSED} /> Points missed
        </span>
        {anyBonus && <span data-testid="score-bonus-note">Bonus added on top of 100; the score is capped at 100</span>}
      </p>
    </div>
  );
}
