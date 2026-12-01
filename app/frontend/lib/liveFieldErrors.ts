import { type FieldErrors, type FormValues, validateForm } from "@/lib/score";

const AMOUNT_FIELDS = ["enterpriseValue", "equityTicket"] as const;

/**
 * Erreurs des montants à afficher pendant la saisie, avant l'envoi : la même règle que validateForm
 * (lib/score.ts), limitée aux champs EV et ticket déjà remplis. Un champ vide n'est signalé (« Required »)
 * qu'à l'envoi, pour ne pas afficher d'erreur sur un formulaire qu'on commence à remplir.
 */
export function liveAmountErrors(values: FormValues): FieldErrors {
  const checked = validateForm(values);
  if (checked.ok) return {};
  const live: FieldErrors = {};
  for (const field of AMOUNT_FIELDS) {
    const message = checked.errors[field];
    if (message && values[field].trim() !== "") live[field] = message;
  }
  return live;
}
