// Payslips as a real PDF file: one A4 page per worker, drawn with pdf-lib so the same code runs
// on the server (the app) and in the browser (the test drive). Imports stay relative for that reason.
import { LineCapStyle, PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { formatK, type PayResult } from "../engine";

export type PayslipDoc = {
  businessName: string;
  businessTpin?: string | null;
  workerName: string;
  jobTitle?: string | null;
  nrc?: string | null;
  napsaNo?: string | null;
  /** Already formatted, e.g. "October 2026" or "19 October 2026 to 25 October 2026". */
  period: string;
  /** Already formatted, e.g. "25 October 2026". */
  payDate: string;
  payMethod: string;
  reference: string;
  result: PayResult;
};

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const FOREST = hex("#0E3B2E");
const GREEN = hex("#2FCB74");
const SUN = hex("#FFC72C");
const SUN_SOFT = hex("#FFF1C2");
const MUTED = hex("#3D5F55");
const LINE = hex("#CFEADB");
const MINT = hex("#EEF9F2");
const WHITE = rgb(1, 1, 1);

const W = 595.28;
const H = 841.89;
const M = 48;

/** The standard PDF fonts only cover Latin-1 (WinAnsi); swap anything else so a name never breaks the file. */
function safe(s: string) {
  return s
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

type Fonts = { regular: PDFFont; bold: PDFFont };

function text(page: PDFPage, s: string, x: number, y: number, size: number, font: PDFFont, color = FOREST, maxWidth?: number) {
  let t = safe(s);
  if (maxWidth && font.widthOfTextAtSize(t, size) > maxWidth) {
    while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > maxWidth) t = t.slice(0, -1);
    t += "...";
  }
  page.drawText(t, { x, y, size, font, color });
}

function right(page: PDFPage, s: string, xRight: number, y: number, size: number, font: PDFFont, color = FOREST) {
  const t = safe(s);
  page.drawText(t, { x: xRight - font.widthOfTextAtSize(t, size), y, size, font, color });
}

/** The OnePayroll P mark in a rounded green tile, drawn as vectors. `x, y` is the tile's top-left corner. */
function mark(page: PDFPage, x: number, y: number, size: number) {
  const k = size / 200;
  const r = 44;
  page.drawSvgPath(
    `M${r},0 H${200 - r} Q200,0 200,${r} V${200 - r} Q200,200 ${200 - r},200 H${r} Q0,200 0,${200 - r} V${r} Q0,0 ${r},0 Z`,
    {
      x,
      y,
      scale: k,
      color: GREEN,
    },
  );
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

function drawSlip(page: PDFPage, d: PayslipDoc, f: Fonts) {
  const r = d.result;

  // Header band in the brand colours.
  const bandH = 96;
  page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: FOREST });
  page.drawRectangle({ x: 0, y: H - bandH - 6, width: W, height: 6, color: SUN });
  text(page, "PAYSLIP", M, H - 38, 10, f.bold, GREEN);
  text(page, d.businessName, M, H - 62, 20, f.bold, WHITE, W - 2 * M - 70);
  if (d.businessTpin) text(page, `TPIN ${d.businessTpin}`, M, H - 80, 9.5, f.regular, hex("#B9D8CC"));
  mark(page, W - M - 52, H - 22, 52);

  // Who and when.
  let y = H - bandH - 40;
  const colR = W - M;
  text(page, "EMPLOYEE", M, y, 8, f.bold, MUTED);
  right(page, "PERIOD", colR, y, 8, f.bold, MUTED);
  y -= 16;
  text(page, d.workerName, M, y, 13, f.bold, FOREST, 280);
  right(page, d.period, colR, y, 11, f.bold);
  const leftLines = [d.jobTitle, d.nrc && `NRC ${d.nrc}`, d.napsaNo && `NAPSA ${d.napsaNo}`].filter(Boolean) as string[];
  const rightLines = [`Paid ${d.payDate}`, d.payMethod];
  for (let i = 0; i < Math.max(leftLines.length, rightLines.length); i++) {
    y -= 14;
    if (leftLines[i]) text(page, leftLines[i], M, y, 9.5, f.regular, MUTED, 280);
    if (rightLines[i]) right(page, rightLines[i], colR, y, 9.5, f.regular, MUTED);
  }

  const section = (title: string) => {
    y -= 30;
    text(page, title, M, y, 11, f.bold);
    y -= 7;
    page.drawLine({ start: { x: M, y }, end: { x: colR, y }, thickness: 1, color: LINE });
  };
  const row = (label: string, amount: number, opts: { bold?: boolean; muted?: boolean } = {}) => {
    y -= 18;
    const font = opts.bold ? f.bold : f.regular;
    const color = opts.muted ? MUTED : FOREST;
    text(page, label, M, y, 10, font, color, 360);
    right(page, formatK(amount), colR, y, 10, font, color);
  };

  section("Earnings");
  for (const e of r.earnings) row(e.label + (e.taxable === false ? " (not taxed)" : ""), e.amount);
  y -= 4;
  row("Gross pay", r.gross, { bold: true });

  section("Deductions");
  row("PAYE", r.paye);
  row("NAPSA (5%)", r.napsaEmployee);
  row("NHIMA (1%)", r.nhimaEmployee);
  for (const dd of r.deductions) row(dd.label, dd.amount);
  y -= 4;
  row("Total deductions", r.totalDeductions, { bold: true });

  // Net pay in a sun-yellow panel.
  y -= 52;
  page.drawRectangle({ x: M, y: y - 14, width: colR - M, height: 46, color: SUN_SOFT, borderColor: SUN, borderWidth: 1.5 });
  text(page, "Net pay", M + 16, y + 3, 13, f.bold);
  right(page, formatK(r.net), colR - 16, y + 1, 20, f.bold);

  y -= 34;
  text(page, "Paid by your employer on top of your pay", M, y - 8, 9, f.bold, MUTED);
  y -= 8;
  const small = (label: string, amount: number) => {
    y -= 15;
    text(page, label, M, y, 9, f.regular, MUTED);
    right(page, formatK(amount), colR, y, 9, f.regular, MUTED);
  };
  small("NAPSA employer share", r.napsaEmployer);
  small("NHIMA employer share", r.nhimaEmployer);

  // Footer.
  page.drawRectangle({ x: 0, y: 0, width: W, height: 44, color: MINT });
  page.drawRectangle({ x: 0, y: 44, width: W, height: 2, color: GREEN });
  text(page, `Ref ${d.reference}`, M, 18, 8.5, f.bold, MUTED);
  right(page, "Made with OnePayroll by One Digital", colR, 18, 8.5, f.regular, MUTED);
}

/** One or more payslips in a single PDF, one page each. */
export async function payslipsPdf(docs: PayslipDoc[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(
    docs.length === 1 ? `Payslip - ${safe(docs[0].workerName)} - ${safe(docs[0].period)}` : `Payslips - ${safe(docs[0]?.reference ?? "")}`,
  );
  pdf.setAuthor(safe(docs[0]?.businessName ?? "OnePayroll"));
  pdf.setCreator("OnePayroll by One Digital");
  pdf.setProducer("OnePayroll");
  const fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  for (const d of docs) drawSlip(pdf.addPage([W, H]), d, fonts);
  return pdf.save();
}

/** A file name people can recognise in their downloads, e.g. "payslip-ruth-zulu-oct-2026.pdf". */
export function payslipFileName(workerName: string, reference: string) {
  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return `payslip-${slug(workerName)}-${slug(reference)}.pdf`;
}
