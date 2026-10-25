// Shared drawing for every OnePayroll PDF: brand colours, the P mark, the header band and footer.
// pdf-lib only, so it runs on the server and in the browser alike.
import { LineCapStyle, PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
export const FOREST = hex("#0E3B2E");
export const GREEN = hex("#2FCB74");
export const SUN = hex("#FFC72C");
export const SUN_SOFT = hex("#FFF1C2");
export const MUTED = hex("#3D5F55");
export const LINE = hex("#CFEADB");
export const MINT = hex("#EEF9F2");
export const PALE = hex("#B9D8CC");
export const WHITE = rgb(1, 1, 1);

export const A4: [number, number] = [595.28, 841.89];
export const A4_LANDSCAPE: [number, number] = [841.89, 595.28];
export const MARGIN = 48;
export const HEADER_H = 96;
export const FOOTER_H = 44;

export type Fonts = { regular: PDFFont; bold: PDFFont };

/** The standard PDF fonts only cover Latin-1 (WinAnsi); swap anything else so a name never breaks the file. */
export function safe(s: string) {
  return s
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

export function fit(s: string, font: PDFFont, size: number, maxWidth: number) {
  let t = safe(s);
  if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > maxWidth) t = t.slice(0, -1);
  return t + "...";
}

export function text(page: PDFPage, s: string, x: number, y: number, size: number, font: PDFFont, color = FOREST, maxWidth?: number) {
  page.drawText(maxWidth ? fit(s, font, size, maxWidth) : safe(s), { x, y, size, font, color });
}

export function right(page: PDFPage, s: string, xRight: number, y: number, size: number, font: PDFFont, color = FOREST, maxWidth?: number) {
  const t = maxWidth ? fit(s, font, size, maxWidth) : safe(s);
  page.drawText(t, { x: xRight - font.widthOfTextAtSize(t, size), y, size, font, color });
}

/** The OnePayroll P mark in a rounded green tile, drawn as vectors. `x, y` is the tile's top-left corner. */
export function mark(page: PDFPage, x: number, y: number, size: number) {
  const k = size / 200;
  const r = 44;
  const tile = `M${r},0 H${200 - r} Q200,0 200,${r} V${200 - r} Q200,200 ${200 - r},200 H${r} Q0,200 0,${200 - r} V${r} Q0,0 ${r},0 Z`;
  page.drawSvgPath(tile, { x, y, scale: k, color: GREEN });
  page.drawSvgPath("M67,178 V58 H117 A42,42 0 0 1 117,142 H81", {
    x,
    y,
    scale: k,
    borderColor: FOREST,
    borderWidth: 30,
    borderLineCap: LineCapStyle.Round,
  });
  page.drawCircle({ x: x + 117 * k, y: y - 100 * k, size: 14 * k, color: SUN });
  page.drawSvgPath("M71,48 C47,50 31,34 29,10 C55,8 69,24 71,48 Z", { x, y, scale: k, color: WHITE, borderColor: FOREST, borderWidth: 5 });
}

/** Forest-green band with a kicker ("PAYSLIP"), the business name and a small line under it. */
export function header(page: PDFPage, f: Fonts, o: { kicker: string; title: string; sub?: string | null }) {
  const { width: W, height: H } = page.getSize();
  page.drawRectangle({ x: 0, y: H - HEADER_H, width: W, height: HEADER_H, color: FOREST });
  page.drawRectangle({ x: 0, y: H - HEADER_H - 6, width: W, height: 6, color: SUN });
  text(page, o.kicker, MARGIN, H - 38, 10, f.bold, GREEN);
  text(page, o.title, MARGIN, H - 62, 20, f.bold, WHITE, W - 2 * MARGIN - 70);
  if (o.sub) text(page, o.sub, MARGIN, H - 80, 9.5, f.regular, PALE, W - 2 * MARGIN - 70);
  mark(page, W - MARGIN - 52, H - 22, 52);
}

export function footer(page: PDFPage, f: Fonts, left: string, rightText = "Made with OnePayroll by One Digital") {
  const { width: W } = page.getSize();
  page.drawRectangle({ x: 0, y: 0, width: W, height: FOOTER_H, color: MINT });
  page.drawRectangle({ x: 0, y: FOOTER_H, width: W, height: 2, color: GREEN });
  text(page, left, MARGIN, 18, 8.5, f.bold, MUTED);
  right(page, rightText, W - MARGIN, 18, 8.5, f.regular, MUTED);
}

export async function newPdf(title: string, author: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safe(title));
  pdf.setAuthor(safe(author));
  pdf.setCreator("OnePayroll by One Digital");
  pdf.setProducer("OnePayroll");
  const fonts: Fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  return { pdf, fonts };
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
