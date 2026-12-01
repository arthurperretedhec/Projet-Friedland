"use client";

import { type RefObject, useRef, useState } from "react";

import { FundDrawer } from "@/components/FundDrawer";
import { NotPublished } from "@/components/NotPublished";
import { PulseNumber } from "@/components/PulseNumber";
import { ScoreHistogram } from "@/components/ScoreHistogram";
import { useFlipRows } from "@/components/useFlipRows";
import type { Positions } from "@/lib/flip";
import { downloadPpt } from "@/lib/pptDownload";
import {
  HIDE_CHECKS_FROM,
  DEFAULT_VIEW,
  exclusionSummary,
  filterCompanies,
  humanize,
  type ScoreResponse,
  TIER_LABELS,
  TIER_THRESHOLDS,
  type Tier,
  tierOf,
  type ViewOptions,
} from "@/lib/score";
import {
  initialSelection,
  rowFromExcluded,
  rowFromRanked,
  type Selection,
  selectedRows,
  selectionCsv,
  setIncluded,
  fundTicket,
  toggle,
} from "@/lib/selection";

const control =
  "border-0 border-b border-[var(--border-strong)] bg-[var(--border-light)] px-2.5 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-[var(--focus)]";

// Une seule teinte, de la plus forte (Tier 1) à la plus discrète (Tier 3) : voir globals.css.
const TIER_TONE: Record<Tier, string> = {
  1: "bg-[var(--tier1-bg)] text-[var(--tier1-text)]",
  2: "bg-[var(--tier2-bg)] text-[var(--tier2-text)]",
  3: "bg-[var(--tier3-bg)] text-[var(--tier3-text)]",
};
const TIER_BAR: Record<Tier, string> = {
  1: "bg-[var(--tier1-bar)]",
  2: "bg-[var(--tier2-bar)]",
  3: "bg-[var(--tier3-bar)]",
};

function TierBadge({ score }: { score: number }) {
  const tier = tierOf(score);
  return (
    <span title={TIER_LABELS[tier]} className={`inline-block rounded-sm px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${TIER_TONE[tier]}`}>
      T{tier}
    </span>
  );
}

function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 text-right font-semibold tabular-nums">{score.toLocaleString("en-GB")}</span>
      <div className="hidden h-1 w-14 rounded bg-[var(--border)] sm:block" aria-hidden="true">
        <div className={`bar-grow h-1 rounded ${TIER_BAR[tierOf(score)]}`} style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
      </div>
    </div>
  );
}

function Star({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title="Interest expressed"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`text-base leading-none focus-visible:outline-2 focus-visible:outline-[var(--focus)] ${on ? "text-[var(--gold)]" : "text-[var(--border-strong)] hover:text-[var(--muted)]"}`}
    >
      ★
    </button>
  );
}

function download(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

type Props = {
  data: ScoreResponse;
  website?: string;
  sector: string;
  /** Last row positions, kept by the parent so a new ranking slides from the previous one. */
  flipMemory?: RefObject<Positions>;
  /** Display options (tiers, search, Top N) held by the parent, so they survive a new ranking. */
  view?: ViewOptions;
  onViewChange?: (view: ViewOptions) => void;
};

export function RankingResults({ data, website = "", sector, flipMemory, view: heldView, onViewChange }: Props) {
  const [localView, setLocalView] = useState<ViewOptions>(DEFAULT_VIEW);
  const view = heldView ?? localView;
  const setView = onViewChange ?? setLocalView;
  const [selection, setSelection] = useState<Selection>(() => initialSelection(data));
  const [open, setOpen] = useState<string | null>(null);
  const [pptState, setPptState] = useState<"idle" | "busy" | "error">("idle");
  const { shown, matching } = filterCompanies(data.companies, view);
  const chosen = selectedRows(data, selection);
  const added = chosen.filter((r) => r.origin === "added").length;
  const starred = chosen.filter((r) => r.starred).length;
  const tierCounts = ([1, 2, 3] as Tier[]).map((t) => data.companies.filter((c) => tierOf(c.score) === t).length);
  const exclusions = exclusionSummary(data.excluded);
  const set = (patch: Partial<ViewOptions>) => setView({ ...view, ...patch });
  const allShownIncluded = shown.length > 0 && shown.every((c) => selection[c.fund_id]?.included);
  const shownIds = new Set(shown.map((c) => c.fund_id));
  // Rows slide to their new place when a filter or a new ranking changes the list.
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const localMemory = useRef<Positions>(new Map());
  useFlipRows(tbodyRef, shown.map((c) => c.fund_id).join(","), flipMemory ?? localMemory);
  const selectedOutsideView = chosen.filter((r) => r.origin === "ranked" && !shownIds.has(r.fundId)).length;

  const openCompany = data.companies.find((c) => c.fund_id === open);
  const openExcluded = data.excluded_companies.find((e) => e.fund_id === open);
  const openRow = openCompany ? rowFromRanked(openCompany) : openExcluded ? rowFromExcluded(openExcluded) : null;

  return (
    <section aria-labelledby="results-heading" className="flex flex-col gap-4" data-testid="results">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label-caps">Potential financial buyers</p>
          <h2 id="results-heading" className="display-light rule-blue mt-1 text-4xl">
            {data.company_name}
          </h2>
          <p className="mt-3 text-xs text-[var(--muted)]">
            {website && (
              <>
                <a href={/^https?:\/\//i.test(website) ? website : `https://${website}`} target="_blank" rel="noreferrer noopener" className="link-cta normal-case">
                  {website}
                </a>
                {" · "}
              </>
            )}
            Analysis of {new Date(data.analysis_date).toLocaleDateString("en-GB")} · grid {data.config_version}
          </p>
        </div>
      </header>

      {/* One summary line (in the histogram) instead of key-figure tiles: the tier counts are already on the
          histogram and on the tier buttons, the firms ruled out in the list at the bottom. */}
      <ScoreHistogram companies={data.companies} ruledOut={data.excluded_companies.length} />
      {data.companies.length === 0 && (
        <p data-testid="results-summary" className="border border-[var(--border)] px-5 py-4 text-sm">
          No firm can do this deal · {data.excluded_companies.length} ruled out by the filters. Open the list below to
          see why, or change the ticket or the stake.
        </p>
      )}

      {/* PowerPoint selection is deliberately separate from tier visibility. */}
      <div
        data-testid="selection-bar"
        className="on-dark sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 bg-[var(--navy)] px-5 py-3 text-sm text-white"
      >
        <div aria-live="polite">
          <PulseNumber value={chosen.length} className="inline-block text-lg font-semibold tabular-nums" /> funds in shortlist
          {added > 0 && <span className="text-white/75"> · {added} added manually</span>}
          {starred > 0 && <span className="text-white/90"> · ★ {starred} expressed interest</span>}
          {selectedOutsideView > 0 && (
            <p className="mt-0.5 text-xs text-white/70">{selectedOutsideView} selected fund(s) outside the current view</p>
          )}
        </div>
        <div role="group" aria-label="Shortlist actions" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            aria-label="Use visible funds only"
            title="Replace the shortlist with precisely the funds shown in the table"
            disabled={shown.length === 0}
            onClick={() => setSelection((previous) => {
              const allIds = [...data.companies, ...data.excluded_companies].map((c) => c.fund_id);
              return setIncluded(setIncluded(previous, allIds, false), shown.map((c) => c.fund_id), true);
            })}
            className="link-cta !text-white disabled:opacity-40"
          >
            Use visible
          </button>
          <button
            type="button"
            aria-label="Add visible funds"
            title="Add the shown funds to the shortlist without removing earlier choices"
            disabled={shown.length === 0}
            onClick={() => setSelection((previous) => setIncluded(previous, shown.map((c) => c.fund_id), true))}
            className="link-cta !text-white disabled:opacity-40"
          >
            Add visible
          </button>
          <button
            type="button"
            aria-label="Clear shortlist"
            disabled={chosen.length === 0}
            onClick={() => setSelection((previous) => setIncluded(previous, [...data.companies, ...data.excluded_companies].map((c) => c.fund_id), false))}
            className="link-cta !text-white disabled:opacity-40"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={chosen.length === 0}
            onClick={() => download(`selection-${data.company_name.replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`, selectionCsv(chosen))}
            className="btn-primary bracket !py-2.5"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={chosen.length === 0 || pptState === "busy"}
            onClick={async () => {
              setPptState("busy");
              try {
                await downloadPpt(chosen, sector, data.company_name);
                setPptState("idle");
              } catch {
                setPptState("error");
              }
            }}
            className="btn-primary bracket !py-2.5"
          >
            {pptState === "busy" ? "Building PPT…" : "Export PPT"}
          </button>
          {pptState === "error" && (
            <span role="alert" className="text-xs text-white">
              The PowerPoint could not be built. Try again.
            </span>
          )}
        </div>
      </div>

      {data.message && (
        <p role="status" className="border-l-4 border-[var(--warn)] bg-[var(--surface-2)] px-3 py-2">
          {data.message}
        </p>
      )}

      {data.companies.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Display options">
            <input
              type="search"
              aria-label="Search a management company"
              placeholder="Search a fund…"
              value={view.search}
              onChange={(e) => set({ search: e.target.value })}
              className={`${control} w-full sm:w-56`}
            />
            <div role="group" aria-label="Show tiers" className="flex flex-wrap items-center gap-1 text-sm">
              <span className="mr-1 text-xs text-[var(--muted)]">Show:</span>
              <button
                type="button"
                aria-label="Show all tiers"
                aria-pressed={view.selectedTier === null}
                onClick={() => set({ selectedTier: null })}
                className={`border px-2.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus)] ${view.selectedTier === null ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border-strong)] text-[var(--foreground)] hover:bg-[var(--surface-2)]"}`}
              >
                All tiers
              </button>
              {([1, 2, 3] as Tier[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  aria-label={`Show Tier ${tier} only`}
                  aria-pressed={view.selectedTier === tier}
                  onClick={() => set({ selectedTier: tier })}
                  className={`border px-2.5 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus)] ${view.selectedTier === tier ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border-strong)] text-[var(--foreground)] hover:bg-[var(--surface-2)]"}`}
                >
                  Tier {tier} <span className="text-xs opacity-70">({tierCounts[tier - 1]})</span>
                </button>
              ))}
            </div>
            <select
              aria-label="Funds shown per tier"
              value={view.perTierLimit ?? "all"}
              onChange={(e) => set({ perTierLimit: e.target.value === "all" ? null : Number(e.target.value) })}
              className={control}
            >
              <option value={5}>Top 5 per tier</option>
              <option value={10}>Top 10 per tier</option>
              <option value={20}>Top 20 per tier</option>
              <option value="all">All per tier</option>
            </select>
            <label className="flex items-center gap-1.5 text-[var(--muted)]">
              <input type="checkbox" checked={view.hideManyChecks} onChange={(e) => set({ hideManyChecks: e.target.checked })} className="accent-[var(--accent)]" />
              Hide funds with {HIDE_CHECKS_FROM}+ to check
            </label>
            <span className="ml-auto text-xs text-[var(--muted)]" aria-live="polite">
              {shown.length} shown of {matching}
            </span>
          </div>

          <div className="scroll-thin overflow-x-auto border-t-2 border-[var(--accent)]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--surface-2)] text-[var(--foreground)]">
                <tr className="label-caps">
                  <th scope="col" className="w-9 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Tick or untick all funds shown"
                      checked={allShownIncluded}
                      onChange={() => setSelection(setIncluded(selection, shown.map((c) => c.fund_id), !allShownIncluded))}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </th>
                  <th scope="col" className="w-7 px-1 py-2">
                    <span className="sr-only">Interest expressed</span>★
                  </th>
                  <th scope="col" className="px-2 py-2 font-semibold">#</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Tier</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Management company · strategy</th>
                  <th scope="col" className="px-2 py-2 font-semibold">Score</th>
                  <th scope="col" className="hidden px-2 py-2 font-semibold md:table-cell">Ticket</th>
                  <th scope="col" className="hidden px-2 py-2 font-semibold lg:table-cell">To check</th>
                </tr>
              </thead>
              <tbody ref={tbodyRef}>
                {shown.map((c) => {
                  const choice = selection[c.fund_id] ?? { included: false, starred: false };
                  return (
                    <tr
                      key={c.fund_id}
                      data-flip-key={c.fund_id}
                      data-testid="ranking-row"
                      onClick={() => setOpen(c.fund_id)}
                      className={`cursor-pointer border-t border-[var(--border)] align-middle ${choice.included ? "bg-[var(--row-selected)]" : "bg-white hover:bg-[var(--row-hover)]"}`}
                    >
                      <td
                        className={`border-l-[3px] px-3 py-2 ${choice.included ? "border-l-[var(--accent)]" : "border-l-transparent"}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Include ${c.management_company ?? c.fund_id} in the PowerPoint`}
                          checked={choice.included}
                          onChange={() => setSelection(toggle(selection, c.fund_id, "included"))}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                      </td>
                      <td className="px-1 py-2">
                        <Star on={choice.starred} label={`Interest expressed by ${c.management_company ?? c.fund_id}`} onClick={() => setSelection(toggle(selection, c.fund_id, "starred"))} />
                      </td>
                      <td className="px-2 py-2 tabular-nums text-[var(--muted)]">{c.rank}</td>
                      <td className="px-2 py-2">
                        <TierBadge score={c.score} />
                      </td>
                      <td className="px-2 py-2">
                        <button type="button" className="text-left focus-visible:outline-2 focus-visible:outline-[var(--focus)]" onClick={() => setOpen(c.fund_id)}>
                          <span className="font-medium text-[var(--heading)]">{c.management_company ?? c.fund_id}</span>
                          <span className="block text-xs text-[var(--muted)]">
                            {c.best_strategy_name}
                            {c.other_strategies.length > 0 && ` · +${c.other_strategies.length}`}
                          </span>
                        </button>
                      </td>
                      <td className="px-2 py-2">
                        <ScoreBar score={c.score} />
                      </td>
                      <td className="hidden px-2 py-2 text-xs tabular-nums md:table-cell">
                        {fundTicket(c.profile) ?? <NotPublished className="text-[var(--muted)]" />}
                      </td>
                      <td className="hidden px-2 py-2 text-xs lg:table-cell">
                        {/* The one confidence signal: what is missing or third-party, listed on hover and in the panel. */}
                        {c.warnings.length > 0 ? (
                          <span data-testid="to-check" title={c.warnings.join("\n")} className="inline-block bg-[var(--warn-bg)] px-1.5 py-0.5 font-medium text-[var(--warn-text)]">
                            {c.warnings.length} to check
                          </span>
                        ) : (
                          <span data-testid="to-check" className="text-[var(--muted)]">None</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-[var(--muted)]">
                      No fund matches these display options.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Click a fund for its banner preview. Tier 1: score ≥ {TIER_THRESHOLDS.tier1} · Tier 2: {TIER_THRESHOLDS.tier2}–
            {TIER_THRESHOLDS.tier1 - 1} · Tier 3: below {TIER_THRESHOLDS.tier2}. Missing data never excludes a fund.
          </p>
        </>
      )}

      {data.excluded_companies.length > 0 && (
        <details className="bg-[var(--surface-2)] text-sm" data-testid="excluded-companies">
          <summary className="cursor-pointer px-4 py-3">
            <span className="font-medium">{data.excluded_companies.length} management companies excluded by the filters</span>
            <span className="text-[var(--muted)]"> · you can add one to the selection</span>
            <span className="block text-xs text-[var(--muted)]">
              Strategies excluded: {exclusions.map((e) => `${e.criterion} (${e.count})`).join(", ")}
            </span>
          </summary>
          <ul className="scroll-thin max-h-96 overflow-y-auto border-t border-[var(--border)]">
            {data.excluded_companies.map((e) => {
              const choice = selection[e.fund_id] ?? { included: false, starred: false };
              return (
                <li key={e.fund_id} className="flex items-start gap-3 border-b border-[var(--border)] px-4 py-2">
                  <input
                    type="checkbox"
                    aria-label={`Add ${e.management_company ?? e.fund_id} to the selection`}
                    checked={choice.included}
                    onChange={() => setSelection(toggle(selection, e.fund_id, "included"))}
                    className="mt-1 h-4 w-4 accent-[var(--accent)]"
                  />
                  <Star on={choice.starred} label={`Interest expressed by ${e.management_company ?? e.fund_id}`} onClick={() => setSelection(toggle(selection, e.fund_id, "starred"))} />
                  <button type="button" onClick={() => setOpen(e.fund_id)} className="text-left focus-visible:outline-2 focus-visible:outline-[var(--focus)]">
                    <span className="font-medium text-[var(--heading)]">{e.management_company ?? e.fund_id}</span>
                    <span className="block text-xs text-[var(--muted)]">{humanize(e.strategies[0]?.exclusion_reasons[0] ?? "")}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {openRow && (
        <FundDrawer
          // One panel per fund: opening another fund during the exit slide starts a fresh panel.
          key={openRow.fundId}
          row={openRow}
          sector={sector}
          company={openCompany}
          excluded={openExcluded}
          choice={selection[openRow.fundId] ?? { included: false, starred: false }}
          onToggle={(key) => setSelection(toggle(selection, openRow.fundId, key))}
          onClose={() => setOpen((current) => (current === openRow.fundId ? null : current))}
        />
      )}
    </section>
  );
}
