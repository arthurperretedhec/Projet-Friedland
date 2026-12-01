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

/**
 * Erreurs des montants à afficher : vérifiées quand l'utilisateur quitte le champ (`leftAt` = valeurs du
 * formulaire à ce moment, null tant qu'aucun montant n'a été quitté), effacées dès que la valeur actuelle
 * est corrigée. Ainsi « 12. » ou « 0 » en cours de frappe ne s'affichent pas en rouge.
 */
export function visibleAmountErrors(values: FormValues, leftAt: FormValues | null): FieldErrors {
  if (!leftAt) return {};
  const atLeave = liveAmountErrors(leftAt);
  const now = liveAmountErrors(values);
  const visible: FieldErrors = {};
  for (const field of AMOUNT_FIELDS) {
    if (atLeave[field] && now[field]) visible[field] = now[field];
  }
  return visible;
}
