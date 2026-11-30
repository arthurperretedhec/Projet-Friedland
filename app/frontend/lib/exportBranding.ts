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

/**
 * Violet theme (owner's choice, 2026-11-30), built like the reference deck's theme: first row of the
 * PowerPoint colour picker = dark, bright and very light brand colour, then three greys; the slides use
 * shades of these (PowerPoint "lumMod / lumOff"), as the reference does with its own colours.
 * Hex without "#", as pptxgenjs expects.
 */
export const PPT_THEME = {
  dk1: "000000",
  lt1: "FFFFFF",
  dk2: "000000",
  lt2: "808080",
  accent1: "5B2A86", // dark violet (brand)
  accent2: "9A5CE6", // bright violet
  accent3: "D8C4F5", // very light violet
  accent4: "808080",
  accent5: "B2B2B2",
  accent6: "E5E5E5",
  hlink: "4B2C8F",
  folHlink: "4B2C8F",
} as const;

/** PowerPoint's shade of a theme colour: luminance (HSL) x lumMod + lumOff, both in [0, 1]. */
export function themeShade(hex: string, lumMod: number, lumOff = 0): string {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  const L = Math.min(1, Math.max(0, l * lumMod + lumOff));
  const q = L < 0.5 ? L * (1 + s) : L + s - L * s;
  const p = 2 * L - q;
  const channel = (t: number) => {
    const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    const v = u < 1 / 6 ? p + (q - p) * 6 * u : u < 1 / 2 ? q : u < 2 / 3 ? p + (q - p) * (2 / 3 - u) * 6 : p;
    return Math.round(v * 255).toString(16).padStart(2, "0");
  };
  return (s === 0 ? [L, L, L].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")
    : channel(h + 1 / 3) + channel(h) + channel(h - 1 / 3)).toUpperCase();
}

const T = PPT_THEME;

/** Colours of the slides: the same shades of the theme as the reference deck uses of its own. */
export const PPT_COLORS = {
  title: themeShade(T.accent1, 0.75), // titles, frames, holding names, ticket (reference: accent1 75%)
  subtitle: themeShade(T.accent3, 0.75), // subtitle (reference: accent3 75%)
  headerFill: themeShade(T.accent2, 0.2, 0.8), // header boxes (reference: accent2 lighter 80%)
  headerText: themeShade(T.accent1, 0.75),
  frame: themeShade(T.accent1, 0.75),
  panelFill: "F7F7F7", // investments panel, as in the reference
  text: "1F1F1F",
  muted: "7F7F7F", // footer and legend
  star: "993366", // "interest expressed" star, as in the app
  lineLight: themeShade(T.accent2, 0.6, 0.4), // master lines: reference gradient accent2 lighter 40%…
  lineDark: themeShade(T.accent1, 0.75), // …to accent1 75%
} as const;
