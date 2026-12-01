// Recherche de l'entreprise cible par son site web (GET /api/company-lookup).
// Le serveur lit le SIREN des mentions légales puis interroge le registre public (base Sirene).
// Activée avec npm run dev, désactivée avec npm run demo : sans COMPANY_LOOKUP=live, le serveur
// répond 503 « lookup_disabled ». Rien n'est retenu sans un clic de l'utilisateur.

export type LookupCompany = {
  siren: string;
  name: string;
  naf_code: string | null;
  naf_label: string | null;
  town: string | null;
  postcode: string | null;
  active: boolean;
  revenue_eur: number | null;
  revenue_year: string | null;
  is_holding_code: boolean;
  sector_suggestion: string | null;
  found_by: "legal_notice" | "name_search";
  source_url: string | null;
  registry_url: string;
};

export type LookupResponse = {
  status: "found" | "candidates" | "not_found";
  website: string;
  pages_checked: string[];
  companies: LookupCompany[];
  message: string;
};

export type LookupResult =
  | { kind: "ok"; data: LookupResponse }
  | { kind: "disabled"; message: string }
  | { kind: "error"; message: string };

export const LOOKUP_UNREACHABLE = "The server is not responding. Is the app running?";

export function lookupUrl(website: string, name: string): string {
  const params = new URLSearchParams({ website: website.trim() });
  if (name.trim()) params.set("name", name.trim());
  return `/api/company-lookup?${params.toString()}`;
}

/** Réponse du serveur -> ce que l'écran affiche. Ne fait pas confiance à un corps inattendu. */
export function interpretLookup(status: number | null, body: unknown): LookupResult {
  const error = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  const message = typeof error?.message === "string" ? error.message : null;
  if (status === 503 && error?.code === "lookup_disabled") {
    return { kind: "disabled", message: message ?? "Website lookup is switched off." };
  }
  if (status === null) return { kind: "error", message: LOOKUP_UNREACHABLE };
  const data = body as LookupResponse | null;
  if (
    status === 200 &&
    data !== null &&
    typeof data === "object" &&
    ["found", "candidates", "not_found"].includes(data.status) &&
    Array.isArray(data.companies)
  ) {
    return { kind: "ok", data };
  }
  if (message) return { kind: "error", message };
  if (status >= 500) return { kind: "error", message: LOOKUP_UNREACHABLE };
  return { kind: "error", message: `Unexpected server response (HTTP ${status}).` };
}

/** « COJEAN SAS (COJEAN SAS) » -> « COJEAN SAS » : le registre répète parfois le nom. */
export function displayName(name: string): string {
  const match = /^(.*) \((.*)\)$/.exec(name);
  return match && match[1].trim() === match[2].trim() ? match[1].trim() : name;
}

/** « 552032534 » -> « 552 032 534 ». */
export function formatSiren(siren: string): string {
  return /^\d{9}$/.test(siren) ? siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3") : siren;
}

/** 14 500 000 -> « €14.5m » ; 27 376 000 000 -> « €27,376m ». */
export function formatRevenue(eur: number | null, year: string | null): string | null {
  if (eur === null) return null;
  const m = eur / 1_000_000;
  const shown = m.toLocaleString("en-GB", { maximumFractionDigits: m < 100 ? 1 : 0 });
  return year ? `€${shown}m (${year})` : `€${shown}m`;
}
