"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { BannerPreview } from "@/components/BannerPreview";
import { ScoreBreakdown } from "@/components/ScoreBreakdown";
import { type ExcludedCompany, formatRange, humanize, type RankedCompany } from "@/lib/score";
import { type BannerRow, type FundChoice, fundAmount, fundTicket, ticketSourceLabel } from "@/lib/selection";

type Props = {
  row: BannerRow;
  sector: string;
  company?: RankedCompany;
  excluded?: ExcludedCompany;
  choice: FundChoice;
  onToggle: (key: keyof FundChoice) => void;
  onClose: () => void;
};

function externalUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

// Exit slide (globals.css .drawer-exit): the parent removes the panel once it has slid out.
const EXIT_MS = 180;

/** Panneau latéral d'un fonds : sélection, aperçu du bandeau, détail du score et sources. */
export function FundDrawer({ row, sector, company, excluded, choice, onToggle, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  // Closing: the panel slides out while clicks already reach the page behind (no pointer events).
  const [closing, setClosing] = useState(false);
  const requestClose = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onCloseRef.current();
    else setClosing(true);
  }, []);
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => onCloseRef.current(), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);
  useEffect(() => {
    // Focus goes to "Close" on open and back to what opened the panel on close (keyboard users).
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && requestClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [requestClose]);
  const p = row.profile;

  return (
    <>
      <div className={`fixed inset-0 z-30 bg-[#072535]/40 ${closing ? "veil-exit pointer-events-none" : "veil-enter"}`} onClick={requestClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        data-testid="fund-drawer"
        className={`scroll-thin fixed inset-y-0 right-0 z-40 flex w-full max-w-[900px] flex-col overflow-y-auto overscroll-contain border-l border-[var(--border-strong)] bg-[var(--surface)] ${closing ? "drawer-exit pointer-events-none" : "drawer-enter"}`}
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-2)] px-6 py-5">
          <div>
            <p className="label-caps">{row.origin === "ranked" ? `Rank ${row.rank} · score ${row.score?.toLocaleString("en-GB")} / 100` : "Excluded by the filters"}</p>
            <h2 id="drawer-title" className="display-light mt-1 text-3xl">
              {row.fundName}
            </h2>
            <p className="text-sm text-[var(--muted)]">{row.strategyName}</p>
          </div>
          <button ref={closeRef} type="button" onClick={requestClose} className="link-cta">
            Close
          </button>
        </header>

        <div className="flex flex-col gap-5 p-5">
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={choice.included} onChange={() => onToggle("included")} className="h-4 w-4 accent-[var(--accent)]" />
              Include in the PowerPoint
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={choice.starred} onChange={() => onToggle("starred")} className="h-4 w-4 accent-[var(--gold)]" />
              <span className="text-[var(--gold)]">★</span> Interest expressed
            </label>
          </div>

          <section aria-labelledby="banner-heading">
            <h3 id="banner-heading" className="label-caps mb-2">
              PowerPoint banner preview
            </h3>
            <BannerPreview row={{ ...row, starred: choice.starred }} sector={sector} />
            {p.last_vehicle?.to_confirm && (
              <p className="mt-2 text-xs text-[var(--muted)]">
                Fund size and vintage from the trade press, to check before sending
                {p.last_vehicle.source_url && (
                  <>
                    {" "}(
                    <a href={p.last_vehicle.source_url} target="_blank" rel="noreferrer" className="underline">
                      source
                    </a>
                    )
                  </>
                )}
                .
              </p>
            )}
            {p.logo_url && !p.logo_verified && (
              <p className="mt-2 text-xs text-[var(--muted)]">Logo from a public source (fund website or directory), to check.</p>
            )}
            {[...p.sector_investments, ...p.latest_investments_france].some((i) => i.description_short_by_ai || i.sector_by_ai) && (
              <p className="mt-2 text-xs text-[var(--muted)]">Holding descriptions and sectors summarised or classified by AI, to review before sending.</p>
            )}
          </section>

          {company && (
            <section aria-labelledby="why-heading">
              <h3 id="why-heading" className="label-caps mb-2">
                Why this score
              </h3>
              <ScoreBreakdown criteria={company.criteria} />
              <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="text-[var(--muted)]">
                  <tr className="border-b border-[var(--border)]">
                    <th className="py-1.5 pr-2 font-medium">Criterion</th>
                    <th className="py-1.5 pr-2 font-medium">Result</th>
                    <th className="py-1.5 pr-2 text-right font-medium">Points</th>
                    <th className="py-1.5 font-medium">Explanation</th>
                  </tr>
                </thead>
                <tbody>
                  {company.criteria.map((c) => (
                    <tr key={c.id} className="border-b border-[var(--border)] align-top">
                      <td className="py-1.5 pr-2 whitespace-nowrap">
                        {c.label}
                        {c.kind === "eliminatory" && <span className="ml-1 text-[var(--muted)]">(filter)</span>}
                        {c.bonus && <span className="ml-1 text-[var(--muted)]">(bonus)</span>}
                      </td>
                      <td className={`py-1.5 pr-2 whitespace-nowrap ${c.status === "missing" ? "text-[var(--warn)]" : ""}`}>{c.status_label}</td>
                      <td className="py-1.5 pr-2 text-right whitespace-nowrap tabular-nums">{c.max_points === null ? "–" : `${c.bonus ? "+" : ""}${c.points ?? 0} / ${c.max_points}`}</td>
                      <td className="py-1.5 text-[var(--muted)]">{humanize(c.explanation)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </section>
          )}

          {excluded && (
            <section aria-labelledby="excl-heading">
              <h3 id="excl-heading" className="label-caps mb-2">
                Why this fund is excluded
              </h3>
              <ul className="space-y-1 text-sm">
                {excluded.strategies.map((s) => (
                  <li key={s.strategy_id}>
                    <span className="font-medium">{s.strategy_name ?? s.strategy_id}</span>:{" "}
                    <span className="text-[var(--muted)]">{s.exclusion_reasons.map(humanize).join("; ")}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <section aria-labelledby="profile-heading">
              <h3 id="profile-heading" className="label-caps mb-2">
                Financial criteria
              </h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-[var(--muted)]">Screening ticket</dt>
                <dd data-testid="drawer-ticket">
                  <span className="tabular-nums">{fundTicket(p) ?? "unknown"}</span>
                  {p.ticket && (
                    <span className="block text-xs text-[var(--muted)]">
                      {p.ticket.label && `${p.ticket.label} · `}
                      {p.ticket.source_url ? (
                        <a href={p.ticket.source_url} target="_blank" rel="noreferrer noopener" className="link-cta normal-case">
                          {ticketSourceLabel(p.ticket)}
                        </a>
                      ) : (
                        ticketSourceLabel(p.ticket)
                      )}
                      {p.ticket.to_confirm && <span className="text-[var(--warn)]"> · third-party source, to confirm</span>}
                    </span>
                  )}
                </dd>
                <dt className="text-[var(--muted)]">Target EV</dt>
                <dd className="tabular-nums">{formatRange(p.target_ev_min_eur_m, p.target_ev_max_eur_m)}</dd>
                <dt className="text-[var(--muted)]">Last fund</dt>
                <dd>{fundAmount(p).name ?? "not published"}</dd>
              </dl>
              {p.ticket && (
                <p className="mt-2 text-xs text-[var(--muted)]">
                  Screening uses 75% of the selected minimum and 125% of the selected maximum
                  when available.
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {p.website && (
                  <a href={externalUrl(p.website)} target="_blank" rel="noreferrer noopener" className="link-cta">
                    Fund website
                  </a>
                )}
                {p.source_url && (
                  <a href={externalUrl(p.source_url)} target="_blank" rel="noreferrer noopener" className="link-cta">
                    Criteria source
                  </a>
                )}
              </div>
            </section>
            {company && (company.warnings.length > 0 || company.other_strategies.length > 0) && (
              <section aria-labelledby="check-heading">
                {company.warnings.length > 0 && (
                  <>
                    <h3 id="check-heading" className="label-caps mb-2 text-[var(--warn)]">
                      To check before contact
                    </h3>
                    <ul className="list-disc pl-4 text-sm">
                      {company.warnings.map((w) => (
                        <li key={w}>{humanize(w)}</li>
                      ))}
                    </ul>
                  </>
                )}
                {company.other_strategies.length > 0 && (
                  <>
                    <h3 className="label-caps mt-3 mb-2">Other strategies</h3>
                    <ul className="text-sm">
                      {company.other_strategies.map((o) => (
                        <li key={o.strategy_id}>
                          {o.strategy_name ?? o.strategy_id}:{" "}
                          {o.excluded ? (
                            <span className="text-[var(--muted)]">excluded ({humanize(o.exclusion_reasons[0] ?? "")})</span>
                          ) : (
                            <span className="tabular-nums">{o.score.toLocaleString("en-GB")} / 100</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
