import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { calculatePay } from "../engine";
import { payslipFileName, payslipsPdf, type PayslipDoc } from "./payslip";

const result = calculatePay({
  payDate: "2026-10-25",
  earnings: [{ code: "basic", label: "Basic pay", amount: 1_000_000 }],
  deductions: [{ code: "loan", label: "Loan repayment", amount: 40_000 }],
});
const doc: PayslipDoc = {
  businessName: "Chilanga Fresh Produce",
  workerName: "Ruth Zulu",
  period: "October 2026",
  payDate: "25 October 2026",
  payMethod: "Airtel Money",
  reference: "OCT-2026",
  result,
};

describe("payslip PDF", () => {
  it("makes one A4 page per payslip", async () => {
    const bytes = await payslipsPdf([doc, { ...doc, workerName: "Peter Mwale" }]);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(595);
  });

  it("does not break on names outside the standard PDF fonts", async () => {
    await expect(payslipsPdf([{ ...doc, workerName: "Mwila Ng’andu – Ŵ ✓" }])).resolves.toBeInstanceOf(Uint8Array);
  });

  it("names files so people can find them", () => {
    expect(payslipFileName("Ruth Zulu", "OCT-2026")).toBe("payslip-ruth-zulu-oct-2026.pdf");
  });
});
