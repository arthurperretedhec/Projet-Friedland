"use client";

import { useEffect, useRef, useState } from "react";

import { RankingResults } from "@/components/RankingResults";
import { ResultsSkeleton } from "@/components/ResultsSkeleton";
import { ScreeningForm } from "@/components/ScreeningForm";
import type { Positions } from "@/lib/flip";
import {
  DEFAULT_VIEW,
  EMPTY_FORM,
  type FieldErrors,
  type FormValues,
  interpretScore,
  type ScoreResponse,
  validateForm,
  type ViewOptions,
} from "@/lib/score";

type Ranking = { data: ScoreResponse; website: string; sector: string; run: number };

type State =
  | { kind: "idle" }
  // previous: the last ranking, kept on screen (dimmed) while the new one is computed.
  | { kind: "loading"; previous: Ranking | null }
  | ({ kind: "ok" } & Ranking)
  | { kind: "error"; message: string };

// Champs de l'API -> champs du formulaire, pour afficher une erreur du serveur sous le bon champ.
const API_FIELDS: Record<string, keyof FormValues> = {
  company_name: "companyName",
  sector: "sector",
  deal_type: "dealType",
  stake_sought: "stake",
  enterprise_value_eur_m: "enterpriseValue",
  equity_ticket_eur_m: "equityTicket",
};

/** L'écran de screening : le formulaire, l'appel à POST /api/score et le classement. */
export function ScreeningApp() {
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, setState] = useState<State>({ kind: "idle" });
  // Row positions of the last table shown, so a new ranking slides from the previous one.
  const flipMemory = useRef<Positions>(new Map());
  const runs = useRef(0);
  // The banker's display options survive a new ranking: only what changed in the deal moves.
  const [view, setView] = useState<ViewOptions>(DEFAULT_VIEW);
  // Skeleton only when the first ranking takes more than 150 ms: a faster answer shows no flash.
  const [slow, setSlow] = useState(false);
  const loading = state.kind === "loading";
  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setSlow(true), 150);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [loading]);

  // Une erreur disparaît dès que l'utilisateur modifie le champ concerné.
  const change = (next: FormValues) => {
    const changed = (Object.keys(next) as (keyof FormValues)[]).filter((k) => next[k] !== values[k]);
    // EV et ticket se jugent ensemble (ticket ≤ VE) : modifier l'un efface l'erreur des deux ; la
    // vérification en direct (liveAmountErrors) réaffiche ce qui reste faux.
    if (changed.includes("enterpriseValue") || changed.includes("equityTicket")) changed.push("enterpriseValue", "equityTicket");
    if (changed.some((k) => errors[k])) {
      const rest = { ...errors };
      for (const k of changed) delete rest[k];
      setErrors(rest);
    }
    setValues(next);
  };

  const run = async () => {
    const checked = validateForm(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    setState({ kind: "loading", previous: state.kind === "ok" ? state : state.kind === "loading" ? state.previous : null });
    const website = values.website.trim();
    try {
      const res = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checked.request),
        cache: "no-store",
      });
      const body: unknown = await res.json().catch(() => null);
      const result = interpretScore(res.status, body);
      if (result.kind === "ok") {
        runs.current += 1;
        setState({ kind: "ok", data: result.data, website, sector: checked.request.sector, run: runs.current });
        return;
      }
      const fieldErrors: FieldErrors = {};
      for (const d of result.details) {
        const field = API_FIELDS[d.field];
        if (field) fieldErrors[field] = d.message;
      }
      setErrors(fieldErrors);
      setState({ kind: "error", message: result.message });
    } catch {
      const result = interpretScore(null, null);
      setState({ kind: "error", message: result.kind === "error" ? result.message : "" });
    }
  };

  const ranking = state.kind === "ok" ? state : state.kind === "loading" ? state.previous : null;

  // Sous 1024 px, les résultats sont sous le formulaire : on les amène à l'écran après chaque recherche
  // (ou le message d'erreur), et le focus va au titre des résultats pour le clavier et les lecteurs d'écran.
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.kind !== "ok" && state.kind !== "error") return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    if (state.kind === "ok") document.getElementById("results-heading")?.focus({ preventScroll: true });
  }, [state]);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <ScreeningForm values={values} errors={errors} busy={state.kind === "loading"} onChange={change} onSubmit={() => void run()} />
      <div aria-live="polite" ref={resultsRef} className="scroll-mt-4">
        {state.kind === "idle" && (
          <div className="border-l border-[var(--accent)] p-6 text-sm text-[var(--foreground)]">
            <p className="label-caps !text-[var(--accent-text)]">How it works</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Describe the target and the deal on the left.</li>
              <li>
                Funds that cannot do the deal (deal type, ticket, stake) are excluded, with the reason.
              </li>
              <li>The others are scored out of 100, grouped by management company and ranked in tiers.</li>
              <li>Tick or untick the funds to put in the PowerPoint; add an excluded fund if needed, and star those that have expressed interest.</li>
              <li>Click a fund to see its banner preview, the score detail and the sources.</li>
            </ol>
          </div>
        )}
        {state.kind === "loading" && !ranking && (
          <>
            <p role="status" className="sr-only">Ranking the funds…</p>
            {slow && <ResultsSkeleton />}
          </>
        )}
        {state.kind === "error" && (
          <p role="alert" data-testid="score-error" className=" border-l-4 border-[var(--error)] bg-[var(--surface)] px-3 py-2 text-sm">
            <span className="font-semibold text-[var(--error)]">Error</span>: {state.message}
          </p>
        )}
        {ranking && (
          // During a new run the previous ranking stays in place, dimmed and inert, until the new one
          // replaces it; the rows then slide from their old rank to the new one.
          <div aria-busy={loading} inert={loading} className={`transition-opacity duration-150 ${loading ? "opacity-50" : ""}`}>
            {loading && <p role="status" className="sr-only">Ranking the funds…</p>}
            <RankingResults key={ranking.run} data={ranking.data} website={ranking.website} sector={ranking.sector} flipMemory={flipMemory} view={view} onViewChange={setView} />
          </div>
        )}
      </div>
    </div>
  );
}
