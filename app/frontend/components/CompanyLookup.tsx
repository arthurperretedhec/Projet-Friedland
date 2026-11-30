"use client";

import { useState } from "react";

import {
  displayName,
  formatRevenue,
  formatSiren,
  interpretLookup,
  type LookupCompany,
  type LookupResponse,
  lookupUrl,
} from "@/lib/companyLookup";
import { SECTORS, labelOf } from "@/lib/score";

type Props = {
  website: string;
  companyName: string;
  onUse: (company: LookupCompany) => void;
  onClear: () => void;
};

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "disabled"; message: string }
  | { kind: "error"; message: string }
  | { kind: "result"; data: LookupResponse }
  | { kind: "used"; company: LookupCompany };

const smallButton =
  "border border-[var(--border-strong)] px-2.5 py-1 text-[13px] hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)]";

function Warning({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 bg-[var(--warn-bg)] px-2 py-1 text-xs text-[var(--warn-text)]">{children}</p>;
}

function CompanyCard({ company, onUse }: { company: LookupCompany; onUse: () => void }) {
  const revenue = formatRevenue(company.revenue_eur, company.revenue_year);
  const place = [company.town, company.postcode && `(${company.postcode})`].filter(Boolean).join(" ");
  return (
    <li className="border border-[var(--border)] bg-[var(--surface)] p-3 text-[13px]" data-testid="lookup-company">
      <p className="font-semibold text-[var(--heading)]">{displayName(company.name)}</p>
      <p className="text-[var(--muted)]">
        SIREN {formatSiren(company.siren)}
        {place && ` · ${place}`}
      </p>
      <p>
        NAF <span className="tabular-nums">{company.naf_code ?? "unknown"}</span>
        {company.naf_label && ` · ${company.naf_label}`}
      </p>
      {revenue && <p>Revenue {revenue}</p>}
      {company.sector_suggestion && (
        <p>
          Suggested sector: <strong>{labelOf(SECTORS, company.sector_suggestion)}</strong>
        </p>
      )}
      {company.is_holding_code && (
        <Warning>
          Holding-company code: it does not describe the trade. Choose the sector by hand.
        </Warning>
      )}
      {!company.active && <Warning>This company is closed in the register.</Warning>}
      <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs">
        {company.source_url && (
          <a href={company.source_url} target="_blank" rel="noreferrer" className="underline">
            Page where the SIREN was found
          </a>
        )}
        <a href={company.registry_url} target="_blank" rel="noreferrer" className="underline">
          Official register
        </a>
      </p>
      <button type="button" className={`${smallButton} mt-2`} onClick={onUse}>
        Use this company
      </button>
    </li>
  );
}

/** Bouton « Find the company » sous le champ du site web, et la carte à confirmer. */
export function CompanyLookup({ website, companyName, onUse, onClear }: Props) {
  const [state, setState] = useState<State>({ kind: "idle" });

  const search = async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch(lookupUrl(website, companyName), { cache: "no-store" });
      const body: unknown = await res.json().catch(() => null);
      const result = interpretLookup(res.status, body);
      if (result.kind === "ok") setState({ kind: "result", data: result.data });
      else setState(result);
    } catch {
      setState(interpretLookup(null, null) as { kind: "error"; message: string });
    }
  };

  if (state.kind === "used") {
    const c = state.company;
    return (
      <p className="mt-1.5 text-xs text-[var(--ok)]" data-testid="lookup-used">
        Using {displayName(c.name)} · SIREN {formatSiren(c.siren)} · NAF {c.naf_code ?? "unknown"}
        {c.naf_code && !c.is_holding_code
          ? " · funds holding a similar company get extra points (G9)"
          : " · no activity code for G9"}{" "}
        <button
          type="button"
          className="ml-1 text-[var(--accent-text)] underline"
          onClick={() => {
            onClear();
            setState({ kind: "idle" });
          }}
        >
          change
        </button>
      </p>
    );
  }

  return (
    <div className="mt-1.5" aria-live="polite">
      <button
        type="button"
        className={smallButton}
        disabled={!website.trim() || state.kind === "loading"}
        onClick={() => void search()}
      >
        {state.kind === "loading" ? "Searching…" : "Find the company from its website"}
      </button>
      {state.kind === "loading" && (
        <p role="status" className="mt-1.5 text-xs text-[var(--muted)]">
          Reading the legal notice and the public company register (up to 30 s)…
        </p>
      )}
      {state.kind === "disabled" && (
        <p className="mt-1.5 text-xs text-[var(--muted)]" data-testid="lookup-disabled">
          {state.message}
        </p>
      )}
      {state.kind === "error" && (
        <p role="alert" className="mt-1.5 text-xs text-[var(--error)]">
          {state.message}
        </p>
      )}
      {state.kind === "result" && (
        <div className="mt-2" data-testid="lookup-result">
          {state.data.status === "candidates" ? (
            <Warning>{state.data.message}</Warning>
          ) : (
            <p className="text-xs text-[var(--muted)]">{state.data.message}</p>
          )}
          {state.data.companies.length > 0 && (
            <ul className="mt-2 grid gap-2">
              {state.data.companies.map((company) => (
                <CompanyCard
                  key={company.siren}
                  company={company}
                  onUse={() => {
                    onUse(company);
                    setState({ kind: "used", company });
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
