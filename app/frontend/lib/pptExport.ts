// PowerPoint export: draws the slides planned by pptPlan.ts with pptxgenjs.
//
// Layout copied from the reference deck "Bandeaux de fonds" (A4 landscape, Arial, coordinates in
// inches): title 22 pt bold, subtitle 18 pt, six rounded header boxes (10 pt bold), and per fund a
// white frame (logo, fund name, vintage, ticket) next to a light-grey frame with two columns of square
// bullets (9 pt: company bold underlined, "(year)", " - description"). The reference has 4 funds per
// slide; the export has 3, so each banner is taller and the block ends where the reference's did.
// Branding: the user's (exportBranding.ts), never the reference owner's.

import JSZip from "jszip";
import type PptxGenJS from "pptxgenjs";

import {
  PPT_COLORS as C,
  PPT_THEME,
  USER_COMPANY_NAME,
  USER_FOOTER_TEXT,
} from "./exportBranding";
import { bannerContent, type BannerContent, CONTINUED, type HoldingLine, type SlidePlan } from "./pptPlan";
import { EMPTY_CELL, SECTOR_SHORT } from "./score";

export type LogoImage = { data: string; width: number; height: number }; // data: "image/png;base64,..."

export type DeckInput = {
  slides: SlidePlan[];
  sector: string; // engine sector code of the target company (e.g. "healthcare")
  logos: Record<string, LogoImage | null>; // by fund_id; missing or null = empty logo cell
  userLogo: LogoImage | null;
};

const FONT = "Arial";
/** Shown in the amount, vintage and ticket cells when the data is missing: the app's one marker (score.ts). */
export { EMPTY_CELL };
export const SLIDE = { width: 10.83, height: 7.5 }; // A4 landscape, as the reference

// Columns (x, width), from the reference slide.
const COL = {
  fund: { x: 0.53, w: 1.18 },
  amount: { x: 1.79, w: 0.71 },
  vintage: { x: 2.58, w: 0.67 },
  ticket: { x: 3.33, w: 0.91 },
  sector: { x: 4.31, w: 2.95 },
  france: { x: 7.35, w: 2.95 },
};
const LEFT_FRAME = { x: 0.53, w: 3.7 };
const RIGHT_FRAME = { x: 4.31, w: 5.99 };
const HEADER = { y: 1.39, h: 0.31 };
const BODY_TOP = 1.77;
const BODY_BOTTOM = 6.71; // bottom of the reference's 4th banner
const GAP = 0.07;
export const ROW_HEIGHT = (BODY_BOTTOM - BODY_TOP - 2 * GAP) / 3;
const RADIUS = 0.03;

const text = (extra: PptxGenJS.TextPropsOptions = {}): PptxGenJS.TextPropsOptions => ({
  fontFace: FONT,
  isTextBox: true,
  ...extra,
});

function header(slide: PptxGenJS.Slide, pptx: PptxGenJS, x: number, w: number, runs: PptxGenJS.TextProps[]) {
  slide.addText(runs, {
    ...text({ fontSize: 10, bold: true, color: C.headerText, align: "center", valign: "middle", margin: 0 }),
    shape: pptx.ShapeType.roundRect,
    rectRadius: RADIUS,
    x,
    y: HEADER.y,
    w,
    h: HEADER.h,
    fill: { color: C.headerFill },
    line: { color: C.headerFill, width: 0.75 },
  });
}

function holdingRuns(items: HoldingLine[], empty: string): PptxGenJS.TextProps[] {
  const bullet = { characterCode: "25AA", indent: 7 };
  const paragraph = { bullet, paraSpaceBefore: 1, paraSpaceAfter: 1 };
  if (items.length === 0) return [{ text: empty, options: { ...paragraph, color: C.text } }];
  return items.flatMap((item, i) => {
    const runs: PptxGenJS.TextProps[] = [
      { text: item.name, options: { ...paragraph, bold: true, underline: { style: "sng" }, color: C.title } },
    ];
    if (item.year) runs.push({ text: ` (${item.year})`, options: { color: C.title } });
    if (item.text) runs.push({ text: ` - ${item.text}`, options: { color: C.text } });
    runs[runs.length - 1].options = { ...runs[runs.length - 1].options, breakLine: i < items.length - 1 };
    return runs;
  });
}

/** Amount cell, as in the reference: size bold underlined, then the fund's name (and "first close"
 * or "target" when the size is not the final one). Nothing known: the empty-cell mark. */
export function amountRuns(content: BannerContent): PptxGenJS.TextProps[] {
  const lines: PptxGenJS.TextProps[] = [];
  if (content.amount)
    lines.push({ text: content.amount, options: { bold: true, underline: { style: "sng" }, color: C.title } });
  if (content.fundLabel) lines.push({ text: content.fundLabel, options: { color: C.text } });
  if (content.amountNote) lines.push({ text: `(${content.amountNote})`, options: { color: C.text, italic: true } });
  if (lines.length === 0) return [{ text: EMPTY_CELL }];
  return lines.map((line, i) => ({ ...line, options: { ...line.options, breakLine: i < lines.length - 1 } }));
}

/** Fund name without its legal form, as in the preview ("Abenex Capital SAS" -> "Abenex Capital"). */
export function shortName(name: string): string {
  return name.replace(/\b(SAS|SA|SCA|S\.A\.)\b/g, "").replace(/\s+/g, " ").trim();
}

/** Fits a logo in a box, keeping its proportions, centred. */
export function fitLogo(logo: LogoImage, box: { x: number; y: number; w: number; h: number }) {
  const scale = Math.min(box.w / logo.width, box.h / logo.height);
  const w = logo.width * scale;
  const h = logo.height * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

function banner(slide: PptxGenJS.Slide, pptx: PptxGenJS, content: BannerContent, logo: LogoImage | null, y: number) {
  const h = ROW_HEIGHT;
  slide.addShape(pptx.ShapeType.roundRect, {
    x: LEFT_FRAME.x, y, w: LEFT_FRAME.w, h, rectRadius: RADIUS,
    fill: { color: "FFFFFF" }, line: { color: C.frame, width: 0.75 },
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x: RIGHT_FRAME.x, y, w: RIGHT_FRAME.w, h, rectRadius: RADIUS,
    fill: { color: C.panelFill }, line: { color: C.frame, width: 0.75 },
  });

  // Logo (or nothing: an empty cell stays clean), star above it when interest was expressed.
  const logoBox = { x: COL.fund.x + 0.08, y: y + 0.42, w: COL.fund.w - 0.16, h: Math.min(0.6, h - 0.62) };
  if (logo) slide.addImage({ data: logo.data, ...fitLogo(logo, logoBox), altText: content.fundName });
  else
    // Same fallback as the preview: the management company's name in place of the logo.
    slide.addText(shortName(content.fundName), text({ ...logoBox, fontSize: 10, bold: true, color: C.text, align: "center", valign: "middle", margin: 0 }));
  if (content.starred)
    slide.addShape(pptx.ShapeType.star5, {
      x: COL.fund.x + COL.fund.w / 2 - 0.13, y: y + 0.1, w: 0.26, h: 0.26,
      fill: { color: C.star }, line: { color: C.star, width: 0 },
    });

  const cell = { y, h, valign: "middle" as const, align: "center" as const, margin: [3, 0, 3, 0] as [number, number, number, number], fontSize: 9 };
  slide.addText(amountRuns(content), text({ ...cell, ...COL.amount, color: C.text }));
  slide.addText(content.vintage || EMPTY_CELL, text({ ...cell, ...COL.vintage, color: C.text }));
  slide.addText(content.ticket || EMPTY_CELL, text({ ...cell, ...COL.ticket, bold: true, color: C.title }));

  const column = { y, h, valign: "middle" as const, fontSize: 9, margin: 6 };
  // Text boxes a little narrower than their header, so the two columns never touch.
  slide.addText(holdingRuns(content.sector, content.empty), text({ ...column, x: COL.sector.x + 0.06, w: COL.sector.w - 0.16 }));
  slide.addText(holdingRuns(content.france, content.empty), text({ ...column, x: COL.france.x + 0.06, w: COL.france.w - 0.16 }));
}

function footer(slide: PptxGenJS.Slide, pptx: PptxGenJS, starred: boolean, userLogo: LogoImage | null) {
  slide.addText(
    [
      { text: "Source:", options: { bold: false } },
      { text: "  Public information" },
    ],
    text({ x: 2.5, y: 6.9, w: 4.0, h: 0.2, fontSize: 8, color: C.text, margin: 0 }),
  );
  if (starred) {
    slide.addText("Legend:", text({ x: 6.91, y: 6.96, w: 1.0, h: 0.16, fontSize: 8, italic: true, color: C.muted, margin: 0 }));
    slide.addShape(pptx.ShapeType.star5, {
      x: 7.12, y: 7.18, w: 0.2, h: 0.2, fill: { color: C.star }, line: { color: C.star, width: 0 },
    });
    slide.addText("Interest expressed", text({ x: 7.5, y: 7.2, w: 1.2, h: 0.16, fontSize: 8, bold: true, color: C.muted, margin: 0 }));
  }
  // User branding (placeholders in exportBranding.ts): nothing is drawn while they are empty.
  if (userLogo) slide.addImage({ data: userLogo.data, ...fitLogo(userLogo, { x: 0.53, y: 6.9, w: 1.6, h: 0.45 }), altText: USER_COMPANY_NAME || "Logo" });
  const mention = [USER_COMPANY_NAME, USER_FOOTER_TEXT].filter(Boolean).join("\n");
  if (mention) slide.addText(mention, text({ x: 8.3, y: 6.88, w: 2.0, h: 0.3, fontSize: 10, color: C.muted, align: "right", margin: 0 }));
  slide.slideNumber = { x: 9.8, y: 7.17, w: 0.5, h: 0.2, fontFace: FONT, fontSize: 9, color: C.muted, align: "right" };
}

// --- Slide master (the reference's "masque") ------------------------------------------------------
// Two 1 pt lines with a colour gradient: above the title (x 0.535 -> 10.30, light to dark) and across
// the whole slide above the footer (y 6.898, dark to light). pptxgenjs cannot draw a gradient line,
// so each line is a row of thin segments whose colour changes step by step.
export const MASTER_NAME = "BANNERS";
const LINE_PT = 1 / 72; // 1 pt in inches
const LINE_STEPS = 40;

/** Colour at `t` (0..1) between two hex colours, as hex without "#". */
export function mixColor(from: string, to: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return [0, 2, 4]
    .map((i) => Math.round(ch(from, i) + (ch(to, i) - ch(from, i)) * t).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export function gradientLine(x: number, y: number, w: number, from: string, to: string): PptxGenJS.SlideMasterProps["objects"] {
  const step = w / LINE_STEPS;
  return Array.from({ length: LINE_STEPS }, (_, i) => {
    const color = mixColor(from, to, i / (LINE_STEPS - 1));
    // Each segment overlaps the next one slightly, so no gap shows between them.
    return { rect: { x: x + i * step, y, w: step + 0.005, h: LINE_PT, fill: { color }, line: { color, width: 0 } } };
  });
}

function defineMaster(pptx: PptxGenJS) {
  pptx.defineSlideMaster({
    title: MASTER_NAME,
    background: { color: "FFFFFF" },
    objects: [
      ...(gradientLine(0.535, 0.21, 9.764, C.lineLight, C.lineDark) ?? []),
      ...(gradientLine(0, 6.898, SLIDE.width, C.lineDark, C.lineLight) ?? []),
    ],
  });
}

/** Builds the deck. The caller writes it (browser: blob; tests: nodebuffer). */
export function buildDeck(pptx: PptxGenJS, input: DeckInput): PptxGenJS {
  pptx.defineLayout({ name: "A4_LANDSCAPE", width: SLIDE.width, height: SLIDE.height });
  pptx.layout = "A4_LANDSCAPE";
  pptx.title = "Financial partners";
  pptx.author = USER_COMPANY_NAME || "";
  pptx.company = (USER_COMPANY_NAME || "").replace(/&/g, "&amp;");
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const sectorName = SECTOR_SHORT[input.sector] ?? input.sector;
  defineMaster(pptx);

  for (const plan of input.slides) {
    const slide = pptx.addSlide({ masterName: MASTER_NAME });
    const title: PptxGenJS.TextProps[] = [{ text: plan.title, options: { bold: true } }];
    if (plan.continued) title.push({ text: CONTINUED, options: { bold: false } });
    slide.addText(title, text({ x: 0.53, y: 0.25, w: 9.76, h: 0.44, fontSize: 22, color: C.title, margin: 0, valign: "middle" }));
    slide.addText(plan.subtitle, text({ x: 0.53, y: 0.7, w: 9.76, h: 0.4, fontSize: 18, color: C.subtitle, margin: 0, valign: "top" }));

    header(slide, pptx, COL.fund.x, COL.fund.w, [{ text: "Fund name" }]);
    header(slide, pptx, COL.amount.x, COL.amount.w, [{ text: "Amount" }]);
    header(slide, pptx, COL.vintage.x, COL.vintage.w, [{ text: "Vintage" }]);
    header(slide, pptx, COL.ticket.x, COL.ticket.w, [{ text: "Ticket size" }]);
    header(slide, pptx, COL.sector.x, COL.sector.w, [
      { text: "Investments in " },
      { text: sectorName, options: { underline: { style: "sng" } } },
    ]);
    header(slide, pptx, COL.france.x, COL.france.w, [
      { text: "Latest investments in " },
      { text: "France", options: { underline: { style: "sng" } } },
    ]);

    plan.rows.forEach((row, i) => {
      banner(slide, pptx, bannerContent(row), input.logos[row.fundId] ?? null, BODY_TOP + i * (ROW_HEIGHT + GAP));
    });
    footer(slide, pptx, plan.rows.some((r) => r.starred), input.userLogo);
  }
  return pptx;
}

/**
 * The square bullets as in the preview: pptxgenjs writes the bullet at 100 % of the first run (bold,
 * so it came out too big and sat high). Here: violet like the holding names, Arial, 85 % (about the size of a non-bold bullet).
 */
export const BULLET_XML = `<a:buClr><a:srgbClr val="${C.title}"/></a:buClr><a:buSzPct val="85000"/><a:buFont typeface="Arial"/><a:buChar char="&#x25AA;"/>`;

export function withSquareBullets(slideXml: string): string {
  return slideXml.replace(/<a:buSzPct val="100000"\/><a:buChar char="(?:&#x25AA;|\u25AA)"\/>/g, BULLET_XML);
}

const THEME_SLOTS = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"] as const;

/** The theme colour scheme (first row of PowerPoint's colour picker, shades below it). */
export function themeColorScheme(name = "Financial partners"): string {
  const slots = THEME_SLOTS.map((k) => `<a:${k}><a:srgbClr val="${PPT_THEME[k]}"/></a:${k}>`).join("");
  return `<a:clrScheme name="${name}">${slots}</a:clrScheme>`;
}

/**
 * pptxgenjs cannot write theme colours: this puts the violet theme into the written file, so that
 * PowerPoint's colour picker offers the same palette as the slides when the user edits them.
 */
export async function withThemeColors<T extends "blob" | "uint8array">(
  file: Blob | ArrayBuffer | Uint8Array,
  outputType: T,
): Promise<T extends "blob" ? Blob : Uint8Array> {
  const zip = await JSZip.loadAsync(file);
  for (const path of Object.keys(zip.files).filter((p) => /^ppt\/theme\/theme\d+\.xml$/.test(p))) {
    const xml = await zip.file(path)!.async("string");
    zip.file(path, xml.replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, themeColorScheme()));
  }
  for (const path of Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))) {
    const xml = await zip.file(path)!.async("string");
    zip.file(path, withSquareBullets(xml));
  }
  return zip.generateAsync({
    type: outputType,
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  }) as Promise<T extends "blob" ? Blob : Uint8Array>;
}
