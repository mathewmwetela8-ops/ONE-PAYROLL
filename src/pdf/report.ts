// Any report table as a branded A4 PDF. Wide tables turn the page to landscape; long ones run onto
// more pages with the column headings repeated.
import type { PDFDocument, PDFPage } from "pdf-lib";
import type { ReportTable } from "../reports/build";
import {
  A4,
  A4_LANDSCAPE,
  FOOTER_H,
  FOREST,
  HEADER_H,
  LINE,
  MARGIN,
  MINT,
  MUTED,
  SUN,
  SUN_SOFT,
  fit,
  footer,
  header,
  newPdf,
  right,
  text,
  type Fonts,
} from "./brand";

const SIZE = 9;
const ROW_H = 20;
const PAD = 6;

/** Column widths from the longest value in each column, scaled to fill the page. */
function widths(t: ReportTable, f: Fonts, available: number) {
  const natural = t.columns.map((c, i) => {
    const values = [c.label, ...t.rows.map((r) => r[i] ?? ""), t.totals?.[i] ?? ""];
    const widest = Math.max(...values.map((v, j) => (j === 0 ? f.bold : f.regular).widthOfTextAtSize(v, SIZE)));
    return Math.min(widest + 2 * PAD, i === 0 ? 200 : 150);
  });
  const sum = natural.reduce((a, b) => a + b, 0);
  return natural.map((w) => (w / sum) * available);
}

function cell(page: PDFPage, value: string, x: number, w: number, y: number, money: boolean | undefined, f: Fonts, bold = false) {
  const font = bold ? f.bold : f.regular;
  if (money) right(page, value, x + w - PAD, y, SIZE, font, FOREST, w - 2 * PAD);
  else text(page, value, x + PAD, y, SIZE, font, FOREST, w - 2 * PAD);
}

/** Draws a report table onto new pages of an existing PDF and returns those pages (footers are added by the caller). */
export function drawTable(pdf: PDFDocument, f: Fonts, t: ReportTable): PDFPage[] {
  const size = t.columns.length > 5 ? A4_LANDSCAPE : A4;
  const [W, H] = size;
  const tableW = W - 2 * MARGIN;
  const cols = widths(t, f, tableW);
  const xs = cols.map((_, i) => MARGIN + cols.slice(0, i).reduce((a, b) => a + b, 0));
  const pages: PDFPage[] = [];

  let page!: PDFPage;
  let y = 0;
  const headings = () => {
    page.drawRectangle({ x: MARGIN, y: y - 6, width: tableW, height: ROW_H, color: MINT });
    t.columns.forEach((c, i) => {
      const label = fit(c.label.toUpperCase(), f.bold, 7.5, cols[i] - 2 * PAD);
      if (c.money) right(page, label, xs[i] + cols[i] - PAD, y, 7.5, f.bold, MUTED);
      else text(page, label, xs[i] + PAD, y, 7.5, f.bold, MUTED);
    });
    y -= ROW_H;
  };
  const newPage = (first: boolean) => {
    page = pdf.addPage(size);
    pages.push(page);
    header(page, f, { kicker: t.title.toUpperCase(), title: t.business, sub: t.businessIds.join("  ·  ") || null });
    y = H - HEADER_H - 34;
    if (first) {
      text(page, t.title, MARGIN, y, 16, f.bold);
      y -= 18;
      text(page, t.subtitle, MARGIN, y, 10, f.regular, MUTED, tableW);
      y -= 28;
    } else {
      text(page, `${t.title} (continued)`, MARGIN, y, 11, f.bold);
      y -= 24;
    }
    headings();
  };

  newPage(true);
  if (t.rows.length === 0) {
    text(page, "Nothing to show for this period yet.", MARGIN + PAD, y, 10, f.regular, MUTED);
    y -= ROW_H;
  }
  t.rows.forEach((r, n) => {
    if (y < FOOTER_H + 40 + ROW_H) newPage(false);
    if (n % 2 === 1) page.drawRectangle({ x: MARGIN, y: y - 6, width: tableW, height: ROW_H, color: MINT, opacity: 0.45 });
    r.forEach((v, i) => cell(page, v, xs[i], cols[i], y, t.columns[i]?.money, f, i === 0));
    page.drawLine({ start: { x: MARGIN, y: y - 6 }, end: { x: MARGIN + tableW, y: y - 6 }, thickness: 0.5, color: LINE });
    y -= ROW_H;
  });
  if (t.totals) {
    if (y < FOOTER_H + 40 + ROW_H) newPage(false);
    page.drawRectangle({ x: MARGIN, y: y - 7, width: tableW, height: ROW_H + 2, color: SUN_SOFT, borderColor: SUN, borderWidth: 1 });
    t.totals.forEach((v, i) => cell(page, v, xs[i], cols[i], y, t.columns[i]?.money, f, true));
    y -= ROW_H + 8;
  }
  for (const note of t.notes ?? []) {
    if (y < FOOTER_H + 30) newPage(false);
    y -= 6;
    text(page, note, MARGIN, y, 8.5, f.regular, MUTED, tableW);
    y -= 6;
  }
  return pages;
}

export async function reportPdf(t: ReportTable): Promise<Uint8Array> {
  const { pdf, fonts: f } = await newPdf(`${t.title} - ${t.reference}`, t.business);
  const pages = drawTable(pdf, f, t);
  pages.forEach((p, i) =>
    footer(p, f, `${t.title} · ${t.reference}`, `Page ${i + 1} of ${pages.length} · Made with OnePayroll by One Digital`),
  );
  return pdf.save();
}
