import { describe, expect, it } from "vitest";
import {
  applyRate,
  bankBulkFile,
  casualEarnings,
  casualTenureAlert,
  detectNetwork,
  formatK,
  formatMsisdn,
  mobileMoneyBulkFile,
  normalizeMsisdn,
  proRate,
  remittanceDue,
  statutorySummary,
  calculatePay,
  toNgwee as K,
  workingDaysBetween,
} from "..";

describe("money", () => {
  it("parses and formats kwacha", () => {
    expect(K("1,861.80")).toBe(186180);
    expect(K("K250")).toBe(25000);
    expect(K(0.1 + 0.2)).toBe(30);
    expect(formatK(186180)).toBe("K1,861.80");
    expect(formatK(-5)).toBe("-K0.05");
  });
  it("rounds half up", () => {
    expect(applyRate(1, 5000)).toBe(1); // 0.5 ngwee → 1
    expect(applyRate(3, 500)).toBe(0); // 0.15 → 0
  });
  it("rejects nonsense", () => {
    expect(() => K("ten")).toThrow();
  });
});

describe("pro-rata", () => {
  const nov = { start: "2026-11-01", end: "2026-11-30" };
  it("pays a joiner for the days they were employed", () => {
    expect(proRate(K("9000"), nov, { start: "2026-11-16" }).amount).toBe(K("4500"));
  });
  it("pays a leaver up to their last day", () => {
    expect(proRate(K("9000"), nov, { end: "2026-11-10" }).amount).toBe(K("3000"));
  });
  it("pays in full for a whole month", () => {
    expect(proRate(K("9000"), nov, { start: "2024-01-01" }).amount).toBe(K("9000"));
  });
  it("supports working days", () => {
    expect(workingDaysBetween("2026-11-01", "2026-11-30")).toBe(21);
    expect(proRate(K("2100"), nov, { start: "2026-11-23" }, "working").amount).toBe(K("600"));
  });
});

describe("casual workers", () => {
  it("builds day-rate, piece-rate and overtime lines from the register", () => {
    const lines = casualEarnings(
      [
        { date: "2026-11-02", present: true, units: { crates: 40 } },
        { date: "2026-11-03", present: true, units: { crates: 50 } },
        { date: "2026-11-04", present: false },
        { date: "2026-11-05", present: true, days: 0.5, units: { crates: 30 }, overtimeHours: 2 },
      ],
      {
        dailyRate: K("150"),
        pieceRates: { crates: { label: "crates", rate: K("2") } },
        overtimeHourly: K("25"),
      },
    );
    expect(lines.map((l) => [l.code, l.amount])).toEqual([
      ["daily", K("375")],
      ["piece:crates", K("240")],
      ["overtime", K("50")],
    ]);
  });
  it("flags long casual engagements", () => {
    expect(casualTenureAlert("2026-06-01", "2026-11-01", 180).level).toBe("near");
    expect(casualTenureAlert("2026-01-01", "2026-11-01", 180).level).toBe("over");
    expect(casualTenureAlert("2026-10-01", "2026-11-01", 180).level).toBe("ok");
  });
});

describe("mobile money numbers", () => {
  it.each([
    ["0971234567", "260971234567", "airtel"],
    ["+260 77 123 4567", "260771234567", "airtel"],
    ["0961234567", "260961234567", "mtn"],
    ["260761234567", "260761234567", "mtn"],
    ["0951234567", "260951234567", "zamtel"],
    ["751234567", "260751234567", "zamtel"],
  ])("%s → %s (%s)", (input, msisdn, net) => {
    expect(normalizeMsisdn(input)).toBe(msisdn);
    expect(detectNetwork(input)).toBe(net);
  });
  it("rejects numbers that are not Zambian mobiles", () => {
    expect(normalizeMsisdn("0211123456")).toBeNull();
    expect(normalizeMsisdn("12345")).toBeNull();
  });
  it("formats for display", () => {
    expect(formatMsisdn("260971234567")).toBe("0971 234 567");
  });
});

describe("payout files", () => {
  const lines = [
    { workerName: "Mary Banda", method: "airtel" as const, amount: K("807.40"), reference: "NOV26", msisdn: "0971234567" },
    { workerName: "John Phiri", method: "mtn" as const, amount: K("500"), reference: "NOV26", msisdn: "0961234567" },
    {
      workerName: "Ruth Zulu, Jr",
      method: "bank" as const,
      amount: K("8074"),
      reference: "NOV26",
      accountNumber: "0012345",
      bankName: "Zanaco",
    },
  ];
  it("writes one network's lines only", () => {
    expect(mobileMoneyBulkFile("airtel", lines)).toBe("MSISDN,Amount,Name,Reference\r\n260971234567,807.40,Mary Banda,NOV26\r\n");
  });
  it("quotes names with commas in the bank file", () => {
    expect(bankBulkFile(lines)).toContain('"Ruth Zulu, Jr",0012345,Zanaco,,8074.00,NOV26');
  });
  it("refuses a worker with a bad number", () => {
    expect(() => mobileMoneyBulkFile("mtn", [{ workerName: "X", method: "mtn", amount: 100, reference: "R", msisdn: "123" }])).toThrow(/X/);
  });
});

describe("returns", () => {
  it("is due on the 10th of the next month", () => {
    expect(remittanceDue("2026-11", 10)).toBe("2026-12-10");
    expect(remittanceDue("2026-12", 10)).toBe("2027-01-10");
  });
  it("totals what to remit", () => {
    const r = calculatePay({ payDate: "2026-11-27", earnings: [{ code: "basic", label: "Basic", amount: K("10000") }] });
    const s = statutorySummary("2026-11", [
      { name: "A", nrc: "1", result: r },
      { name: "B", nrc: "2", result: r },
    ]);
    expect(s.workers).toBe(2);
    expect(s.paye).toBe(K("2652"));
    expect(s.totalToRemit).toBe(K("2652") + K("2000") + K("400") + K("100"));
    expect(s.dueDate).toBe("2026-12-10");
  });
});
