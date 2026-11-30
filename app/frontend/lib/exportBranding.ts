// Branding of the PowerPoint export: the app user's own company, logo and footer.
//
// The app has no user profile, account or settings yet (2026-11-30), so these are placeholders to
// connect later. While a value is empty, nothing is drawn in its place (no text, no empty frame).
// None of the reference deck's own branding (its owner's logo, name, "Confidential" mention, brand
// colours) is used.

/** User logo: a path under /public (e.g. "/branding/logo.png") or null. Bottom left of each slide. */
export const USER_LOGO_URL: string | null = null;

/** Company name of the user, bottom right of each slide (where the reference had its mention). */
export const USER_COMPANY_NAME = "";

/** Footer mention of the user (e.g. "Strictly confidential"), bottom right, under the company name. */
export const USER_FOOTER_TEXT = "";

/** Neutral charcoal palette (owner's choice, 2026-11-30); hex without "#", as pptxgenjs expects. */
export const PPT_COLORS = {
  title: "36454F", // charcoal: titles, frames, fund names, ticket
  subtitle: "6B7B86", // slate grey
  headerFill: "EEF1F3", // light grey header boxes
  headerText: "36454F",
  frame: "36454F",
  panelFill: "F7F7F7", // investments panel, as in the reference
  text: "1F1F1F",
  muted: "7F7F7F", // footer and legend
  star: "993366", // "interest expressed" star, as in the app
  lineLight: "B8C2C9", // master lines: gradient from light slate…
  lineDark: "36454F", // …to charcoal (the reference fades light blue <-> navy)
} as const;
