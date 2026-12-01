/**
 * Grey shapes in the place of the ranking while the first one is computed: the screen keeps its
 * structure (key figures, shortlist bar, filters, table rows). Static on purpose: no shimmer.
 */
const BLOCK = "bg-[var(--surface-2)]";

export function ResultsSkeleton() {
  return (
    <div data-testid="results-skeleton" aria-hidden="true" className="flex flex-col gap-4">
      <div className="space-y-3">
        <div className={`${BLOCK} h-3 w-40`} />
        <div className={`${BLOCK} h-9 w-72 max-w-full`} />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 border border-[var(--border)] px-5 py-4">
            <div className={`${BLOCK} h-8 w-16`} />
            <div className={`${BLOCK} h-3 w-28 max-w-full`} />
          </div>
        ))}
      </div>
      <div className="h-[60px] bg-[var(--navy)] opacity-15" />
      <div className="flex flex-wrap gap-2">
        <div className={`${BLOCK} h-8 w-56`} />
        <div className={`${BLOCK} h-8 w-64`} />
      </div>
      <div className="border-t-2 border-[var(--border-strong)]">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-[var(--border)] px-3 py-3.5">
            <div className={`${BLOCK} h-4 w-4 shrink-0`} />
            <div className={`${BLOCK} h-4 w-6 shrink-0`} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className={`${BLOCK} h-3.5`} style={{ width: `${55 - (i % 3) * 10}%` }} />
              <div className={`${BLOCK} h-3 w-1/3`} />
            </div>
            <div className={`${BLOCK} h-3.5 w-20 shrink-0`} />
          </div>
        ))}
      </div>
    </div>
  );
}
