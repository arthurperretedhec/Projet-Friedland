import type { Criterion } from "@/lib/score";
import { breakdownLabel, scoreSegments } from "@/lib/scoreBreakdown";

/**
 * Barre de décomposition du score : une case par critère noté, de largeur égale à son poids (sur 100),
 * remplie à hauteur des points obtenus. Aubergine = points gagnés, mauve clair = points estimés
 * (donnée manquante), gris = points manqués. Couleurs décoratives : les chiffres sont toujours écrits
 * dans la légende.
 */
export function ScoreBreakdown({ criteria }: { criteria: Criterion[] }) {
  const segments = scoreSegments(criteria);
  if (segments.length === 0) return null;
  const anyEstimated = segments.some((s) => s.estimated);

  return (
    <div data-testid="score-breakdown" className="mb-3">
      <div role="img" aria-label={breakdownLabel(segments)} className="flex h-3.5 w-full gap-0.5">
        {segments.map((s) => (
          <div
            key={s.id}
            data-testid="score-segment"
            className="h-full bg-[var(--border-strong)]"
            style={{ flexGrow: s.max, flexBasis: 0 }}
            title={`${s.label}: ${s.points} / ${s.max}`}
          >
            <div
              className={`h-full ${s.estimated ? "bg-[var(--tier2-bar)]" : "bg-[var(--accent)]"}`}
              style={{ width: `${s.fillPct}%` }}
            />
          </div>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {segments.map((s) => (
          <li key={s.id} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-block h-2.5 w-2.5 ${s.estimated ? "bg-[var(--tier2-bar)]" : s.points > 0 ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"}`}
            />
            <span>{s.label}</span>
            <span className="tabular-nums text-[var(--muted)]">
              {s.points} / {s.max}
            </span>
          </li>
        ))}
      </ul>
      {anyEstimated && (
        <p className="mt-1 text-xs text-[var(--muted)]">Light segments: points estimated because the fund&apos;s data is missing.</p>
      )}
    </div>
  );
}
