// PowerPoint export, browser side: loads the logos, builds the deck (pptExport.ts) and downloads it.
// Logos are redrawn as PNG on a canvas: PowerPoint does not reliably show SVG, and white logos are
// turned black here, as in the preview (CSS brightness(0)).

import { USER_LOGO_URL } from "./exportBranding";
import { buildDeck, type LogoImage, withThemeColors } from "./pptExport";
import { bannerContent, planSlides } from "./pptPlan";
import type { BannerRow } from "./selection";

const MAX_LOGO_PX = 600;

/** Loads an image of this site (or relayed by /api/logo) as PNG; null when it cannot be read. */
export async function loadLogo(url: string | null, white = false): Promise<LogoImage | null> {
  if (!url) return null;
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const natW = img.naturalWidth || 300;
    const natH = img.naturalHeight || 100;
    const scale = Math.min(1, MAX_LOGO_PX / Math.max(natW, natH)) || 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(natW * scale * 2));
    canvas.height = Math.max(1, Math.round(natH * scale * 2));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    if (white) ctx.filter = "brightness(0)";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL("image/png").replace(/^data:/, ""), width: canvas.width, height: canvas.height };
  } catch {
    return null; // missing or broken logo: the cell stays empty
  }
}

export function pptFileName(companyName: string): string {
  return `financial-partners-${companyName.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "selection"}.pptx`;
}

/** Builds the .pptx of the shortlist and starts the download. */
export async function downloadPpt(rows: BannerRow[], sector: string, companyName: string): Promise<void> {
  const slides = planSlides(rows);
  const contents = rows.map(bannerContent);
  const loaded = await Promise.all(contents.map((c) => loadLogo(c.logoUrl, c.logoWhite)));
  const logos = Object.fromEntries(contents.map((c, i) => [c.fundId, loaded[i]]));
  const userLogo = await loadLogo(USER_LOGO_URL);
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = buildDeck(new PptxGenJS(), { slides, sector, logos, userLogo });
  const raw = (await pptx.write({ outputType: "blob" })) as Blob;
  const file = await withThemeColors(raw, "blob");
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = pptFileName(companyName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
