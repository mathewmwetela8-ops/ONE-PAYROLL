// Payslips as a real PDF file: one A4 page per worker, drawn with pdf-lib so the same code runs
// on the server (the app) and in the browser (the test drive). Imports stay relative for that reason.
import type { PDFPage } from "pdf-lib";
import { formatK, type PayResult } from "../engine";
import { A4, FOREST, LINE, MARGIN as M, MUTED, SUN, SUN_SOFT, footer, header, newPdf, right, slug, text, type Fonts } from "./brand";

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

function drawSlip(page: PDFPage, d: PayslipDoc, f: Fonts) {
  const r = d.result;

  const [W, H] = A4;
  header(page, f, { kicker: "PAYSLIP", title: d.businessName, sub: d.businessTpin && `TPIN ${d.businessTpin}` });

  // Who and when.
  let y = H - 96 - 40;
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

  footer(page, f, `Ref ${d.reference}`);
}

/** One or more payslips in a single PDF, one page each. */
export async function payslipsPdf(docs: PayslipDoc[]): Promise<Uint8Array> {
  const { pdf, fonts } = await newPdf(
    docs.length === 1 ? `Payslip - ${docs[0].workerName} - ${docs[0].period}` : `Payslips - ${docs[0]?.reference ?? ""}`,
    docs[0]?.businessName ?? "OnePayroll",
  );
  for (const d of docs) drawSlip(pdf.addPage(A4), d, fonts);
  return pdf.save();
}

/** A file name people can recognise in their downloads, e.g. "payslip-ruth-zulu-oct-2026.pdf". */
export function payslipFileName(workerName: string, reference: string) {
  return `payslip-${slug(workerName)}-${slug(reference)}.pdf`;
}
