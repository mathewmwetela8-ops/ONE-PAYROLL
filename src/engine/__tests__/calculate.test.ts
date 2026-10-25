import { describe, expect, it } from "vitest";
import { calculatePay, EMPTY_MTD, toNgwee as K, type PayResult } from "..";

const pay = (gross: string, extra: Partial<Parameters<typeof calculatePay>[0]> = {}) =>
  calculatePay({
    payDate: "2026-11-27",
    earnings: [{ code: "basic", label: "Basic pay", amount: K(gross) }],
    ...extra,
  });

describe("PAYE bands (2026)", () => {
  it.each([
    ["0", "0"],
    ["4000", "0"],
    ["5100", "0"],
    ["5100.01", "0"], // 20% of 1 ngwee rounds to nothing
    ["5100.05", "0.01"],
    ["6000", "180"],
    ["7100", "400"],
    ["8000", "670"],
    ["9200", "1030"],
    ["10000", "1326"],
    ["20000", "5026"],
    ["40000", "12426"],
  ])("gross K%s pays PAYE K%s", (gross, tax) => {
    expect(pay(gross).paye).toBe(K(tax));
  });
});

describe("worked example: K10,000 a month", () => {
  const r = pay("10000");
  it("deducts PAYE, NAPSA and NHIMA", () => {
    expect(r.paye).toBe(K("1326"));
    expect(r.napsaEmployee).toBe(K("500"));
    expect(r.nhimaEmployee).toBe(K("100"));
    expect(r.net).toBe(K("8074"));
  });
  it("adds the employer's share and SDL to employer cost", () => {
    expect(r.napsaEmployer).toBe(K("500"));
    expect(r.nhimaEmployer).toBe(K("100"));
    expect(r.sdl).toBe(K("50"));
    expect(r.employerCost).toBe(K("10650"));
  });
});

describe("NAPSA ceiling", () => {
  it("caps contributions at K1,861.80 each above K37,236", () => {
    const r = pay("40000");
    expect(r.napsaBase).toBe(K("37236"));
    expect(r.napsaEmployee).toBe(K("1861.80"));
    expect(r.napsaEmployer).toBe(K("1861.80"));
    expect(r.net).toBe(K("25312.20"));
  });
  it("applies exactly at the ceiling", () => {
    expect(pay("37236").napsaEmployee).toBe(K("1861.80"));
  });
  it("NHIMA has no ceiling", () => {
    expect(pay("100000").nhimaEmployee).toBe(K("1000"));
  });
});

describe("month-to-date: several payments in one month", () => {
  function payWeeks(amounts: string[]) {
    let mtd = EMPTY_MTD;
    const results: PayResult[] = [];
    for (const a of amounts) {
      const r = calculatePay({
        payDate: "2026-11-27",
        earnings: [{ code: "daily", label: "Days worked", amount: K(a) }],
        monthToDate: mtd,
      });
      results.push(r);
      mtd = r.monthToDateAfter;
    }
    return results;
  }

  it("four weekly payments of K2,500 total the same PAYE as K10,000 monthly", () => {
    const weeks = payWeeks(["2500", "2500", "2500", "2500"]);
    expect(weeks.map((w) => w.paye)).toEqual([0, 0, K("520"), K("806")]);
    expect(weeks.reduce((a, w) => a + w.paye, 0)).toBe(pay("10000").paye);
  });

  it("the NAPSA ceiling spans payments", () => {
    const [a, b, c] = payWeeks(["20000", "20000", "5000"]);
    expect(a.napsaEmployee).toBe(K("1000"));
    expect(b.napsaEmployee).toBe(K("861.80"));
    expect(c.napsaEmployee).toBe(0);
    expect(a.napsaEmployee + b.napsaEmployee + c.napsaEmployee).toBe(K("1861.80"));
  });
});

describe("earning and deduction options", () => {
  it("leaves non-taxable allowances out of PAYE but in gross", () => {
    const r = calculatePay({
      payDate: "2026-11-27",
      earnings: [
        { code: "basic", label: "Basic pay", amount: K("7100") },
        { code: "allow:transport", label: "Transport", amount: K("1000"), taxable: false },
      ],
    });
    expect(r.gross).toBe(K("8100"));
    expect(r.taxable).toBe(K("7100"));
    expect(r.paye).toBe(K("400"));
    expect(r.napsaEmployee).toBe(K("405"));
  });

  it("can put NHIMA on basic pay instead of gross", () => {
    const r = calculatePay({
      payDate: "2026-11-27",
      nhimaOn: "basic",
      earnings: [
        { code: "basic", label: "Basic pay", amount: K("6000") },
        { code: "allow:housing", label: "Housing", amount: K("2000") },
      ],
    });
    expect(r.nhimaEmployee).toBe(K("60"));
  });

  it("takes advances and loans after tax", () => {
    const r = pay("10000", { deductions: [{ code: "advance", label: "Salary advance", amount: K("1000") }] });
    expect(r.paye).toBe(K("1326"));
    expect(r.net).toBe(K("7074"));
  });

  it("warns when deductions exceed pay", () => {
    const r = pay("1000", { deductions: [{ code: "loan", label: "Loan", amount: K("2000") }] });
    expect(r.net).toBeLessThan(0);
    expect(r.warnings.length).toBe(1);
  });

  it("honours exemptions", () => {
    const r = pay("10000", { exempt: { napsa: true } });
    expect(r.napsaEmployee).toBe(0);
    expect(r.napsaEmployer).toBe(0);
    expect(r.paye).toBe(K("1326"));
  });

  it("adds Workers' Compensation at the employer's rate", () => {
    expect(pay("10000", { workersCompRate: 150 }).workersComp).toBe(K("150"));
  });

  it("refuses pay dates before any rules exist", () => {
    expect(() => pay("1000", { payDate: "2025-12-31" })).toThrow();
  });
});
