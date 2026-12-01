"use client";

import { type FormEvent, useId, useState } from "react";

import { CompanyLookup } from "@/components/CompanyLookup";
import { displayName } from "@/lib/companyLookup";
import { visibleAmountErrors } from "@/lib/liveFieldErrors";
import {
  DEAL_TYPES,
  type FieldErrors,
  type FormValues,
  SECTORS,
  STAKES,
  ticketShareOfEv,
} from "@/lib/score";

type Props = {
  values: FormValues;
  errors: FieldErrors;
  busy: boolean;
  onChange: (values: FormValues) => void;
  onSubmit: () => void;
};

// scroll-mb-28 : un champ amené à l'écran (focus, défilement) reste au-dessus de la barre collante « Find buyers ».
const input =
  "scroll-mb-28 w-full border-0 border-b border-[var(--border-strong)] bg-[var(--border-light)] px-3 py-2.5 text-sm text-[var(--foreground)] focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus)] aria-[invalid=true]:border-[var(--error)]";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-xs text-[var(--error)]">
      {message}
    </p>
  );
}

/** Astérisque des champs à remplir : visuel seulement, les lecteurs d'écran ont aria-required. */
function Mandatory() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-[var(--accent-text)]">
      *
    </span>
  );
}

/** Choix exclusifs présentés en boutons (plus rapide qu'un menu déroulant pour 2 à 5 options). */
function Segmented({
  legend,
  name,
  options,
  value,
  onSelect,
  error,
}: {
  legend: string;
  name: string;
  options: readonly { value: string; label: string; hint: string }[];
  value: string;
  onSelect: (value: string) => void;
  error?: string;
}) {
  const errorId = useId();
  const selected = options.find((o) => o.value === value);
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="label-caps mb-1.5">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative cursor-pointer border border-[var(--border-strong)] px-2.5 py-1.5 text-[13px] hover:border-[var(--accent)] has-[:checked]:border-[var(--accent)] has-[:checked]:bg-[var(--accent)] has-[:checked]:font-semibold has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)]"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onSelect(option.value)}
              // relative sur le libellé : la radio invisible reste dans le bouton, et le bouton qui reçoit le
              // focus clavier s'arrête au-dessus de la barre collante « Find buyers ».
              className="sr-only scroll-mb-28"
            />
            {option.label}
          </label>
        ))}
      </div>
      {selected && <p className="mt-1 text-xs text-[var(--muted)]">{selected.hint}</p>}
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}

export function ScreeningForm({ values, errors, busy, onChange, onSubmit }: Props) {
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => onChange({ ...values, [key]: value });
  const share = ticketShareOfEv(values);
  // Montants vérifiés quand on quitte le champ (pas à chaque touche), erreur effacée dès qu'elle est corrigée.
  // Erreur de l'envoi (ou du serveur) en priorité.
  const [leftAt, setLeftAt] = useState<FormValues | null>(null);
  const live = visibleAmountErrors(values, leftAt);
  const evError = errors.enterpriseValue ?? live.enterpriseValue;
  const ticketError = errors.equityTicket ?? live.equityTicket;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="form-heading"
      className="flex flex-col gap-5 border-l border-[var(--accent)] bg-[var(--surface-2)] p-6"
    >
      {/* La note sur l'astérisque partage la ligne du titre : le formulaire ne descend pas. */}
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="form-heading" className="label-caps !text-[var(--accent-text)]">
          1 · The target
        </h2>
        <p aria-hidden="true" className="text-xs text-[var(--muted)]">
          <span className="text-[var(--accent-text)]">*</span> mandatory field
        </p>
      </div>

      <div className="grid gap-4">
        <div>
          <label htmlFor="company-name" className="label-caps mb-1.5 block">
            Company name
            <Mandatory />
          </label>
          <input
            id="company-name"
            className={input}
            value={values.companyName}
            onChange={(e) => set("companyName", e.target.value)}
            placeholder="e.g. Durand Industries Group"
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.companyName}
            aria-describedby={errors.companyName ? "company-name-error" : undefined}
          />
          <FieldError id="company-name-error" message={errors.companyName} />
        </div>
        <div>
          <label htmlFor="website" className="label-caps mb-1.5 block">
            Website <span className="font-normal normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="website"
            type="url"
            className={input}
            value={values.website}
            // Un autre site : le NAF de l'ancienne entreprise ne vaut plus.
            onChange={(e) => onChange({ ...values, website: e.target.value, nafCode: "" })}
            placeholder="www.example.com"
            autoComplete="off"
          />
          {/* key : un nouveau site efface la carte de l'ancien. */}
          <CompanyLookup
            key={values.website}
            website={values.website}
            companyName={values.companyName}
            onUse={(company) =>
              onChange({
                ...values,
                // Un nom déjà saisi par le banquier est gardé ; le secteur proposé remplace le choix.
                companyName: values.companyName.trim() ? values.companyName : displayName(company.name),
                sector: company.sector_suggestion ?? values.sector,
                // Un code de holding ne dit pas le métier : pas de G9.
                nafCode: company.naf_code && !company.is_holding_code ? company.naf_code : "",
              })
            }
            onClear={() => onChange({ ...values, nafCode: "" })}
          />
        </div>
        <div>
          <label htmlFor="sector" className="label-caps mb-1.5 block">
            Sector
            <Mandatory />
          </label>
          <select
            id="sector"
            className={input}
            value={values.sector}
            onChange={(e) => set("sector", e.target.value)}
            aria-required="true"
            aria-invalid={!!errors.sector}
            aria-describedby={errors.sector ? "sector-error" : undefined}
          >
            <option value="">Choose a sector…</option>
            {SECTORS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <FieldError id="sector-error" message={errors.sector} />
        </div>
      </div>

      <h2 className="label-caps border-t border-[var(--border)] pt-4 !text-[var(--accent-text)]">2 · The deal</h2>

      <Segmented
        legend="Deal type"
        name="deal-type"
        options={DEAL_TYPES}
        value={values.dealType}
        onSelect={(v) => set("dealType", v)}
        error={errors.dealType}
      />
      <Segmented
        legend="Stake sought by the investor"
        name="stake"
        options={STAKES}
        value={values.stake}
        onSelect={(v) => set("stake", v)}
        error={errors.stake}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ev" className="label-caps mb-1.5 block">
            Enterprise value (€m)
            <Mandatory />
          </label>
          <input
            id="ev"
            inputMode="decimal"
            className={`${input} tabular-nums`}
            value={values.enterpriseValue}
            onChange={(e) => set("enterpriseValue", e.target.value)}
            onBlur={() => setLeftAt(values)}
            placeholder="e.g. 40"
            aria-required="true"
            aria-invalid={!!evError}
            aria-describedby={evError ? "ev-error" : undefined}
          />
          <FieldError id="ev-error" message={evError} />
        </div>
        <div>
          <label htmlFor="ticket" className="label-caps mb-1.5 block">
            Equity ticket sought (€m)
            <Mandatory />
          </label>
          <input
            id="ticket"
            inputMode="decimal"
            className={`${input} tabular-nums`}
            value={values.equityTicket}
            onChange={(e) => set("equityTicket", e.target.value)}
            onBlur={() => setLeftAt(values)}
            placeholder="e.g. 15"
            aria-required="true"
            aria-invalid={!!ticketError}
            aria-describedby={ticketError ? "ticket-error" : "ticket-hint"}
          />
          <FieldError id="ticket-error" message={ticketError} />
          {!ticketError && (
            <p id="ticket-hint" className="mt-1 text-xs text-[var(--muted)]">
              {share === null ? "Equity brought by the investor" : `i.e. ${share}% of EV`}
            </p>
          )}
        </div>
      </div>

      {/* Collé en bas de l'écran tant que le formulaire est visible : plus besoin de défiler pour lancer. */}
      <div data-testid="submit-bar" className="sticky bottom-0 z-10 -mx-6 -mb-6 border-t border-[var(--border)] bg-[var(--surface-2)] px-6 py-4">
        <button
          type="submit"
          disabled={busy}
          className="btn-primary bracket w-full"
        >
          {busy ? "Ranking…" : "Find buyers"}
        </button>
      </div>
    </form>
  );
}
