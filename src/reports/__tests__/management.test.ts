import { describe, expect, it } from "vitest";
import { calculatePay, toNgwee as K } from "../../engine";
import { managementPack, type PackLine } from "../management";

const line = (name: string, gross: string, department: string | null, type: PackLine["type"] = "permanent", paidTo = "Bank"): PackLine => ({
  name,
  department,
  type,
  paidTo,
  account: paidTo === "Bank" ? "ABSA 0123" : null,
  result: calculatePay({ payDate: "2026-10-25", earnings: [{ code: "basic", label: "Basic pay", amount: K(gross) }] }),
});
const run = (reference: string, status: string) => ({
  reference,
  kindLabel: "Monthly payroll",
  period: "October 2026",
  payDate: "25 October 2026",
  status,
});
const base = { business: { name: "Sample Group" }, month: "2026-10", monthLabel: "October 2026", due: "10 November 2026" };

describe("managementPack", () => {
  const lines = [
    line("Chanda Maclean", "11625", "Management"),
    line("Mary Phiri", "2660", "Administration"),
    line("Ann Banda", "2660", "Administration", "permanent", "Airtel"),
  ];
  const pack = managementPack({
    ...base,
    runs: [{ run: run("OCT-2026", "approved"), lines }],
    returnRows: lines,
    previous: { monthLabel: "September 2026", gross: K("15000"), employerCost: K("16000"), people: 2 },
  });

  it("puts the headline figures first and every report after", () => {
    expect(pack.highlights.find((h) => h.label === "Gross pay")?.value).toBe("K16,945.00");
    expect(pack.highlights.find((h) => h.label === "PAYE to ZRA")?.value).toBe("K1,927.25");
    expect(pack.highlights.find((h) => h.label === "People paid")?.note).toBe("Up 50.0% on last month");
    expect(pack.sections.map((t) => t.kind)).toEqual([
      "department-summary",
      "payroll-summary",
      "whats-due",
      "payout-summary",
      "payroll-register",
      "payment-list",
      "paye-return",
      "napsa-return",
      "nhima-return",
    ]);
  });

  it("totals cost by department, biggest first", () => {
    const d = pack.sections[0];
    expect(d.title).toBe("Cost by department");
    expect(d.rows.map((r) => [r[0], r[1]])).toEqual([
      ["Management", "1"],
      ["Administration", "2"],
    ]);
    expect(d.totals?.[2]).toBe("K16,945.00");
  });

  it("counts drafts in what is due, says so, and skips comparisons for an empty month", () => {
    const draft = managementPack({ ...base, runs: [{ run: run("OCT-2026", "draft"), lines }], returnRows: [] });
    expect(draft.highlights.find((h) => h.label === "PAYE to ZRA")?.value).toBe("K1,927.25");
    expect(draft.points[0]).toContain("still a draft");
    expect(draft.sections[2].notes?.at(-1)).toContain("draft");
    const empty = managementPack({
      ...base,
      runs: [],
      returnRows: [],
      previous: { monthLabel: "September 2026", gross: 1, employerCost: 1, people: 1 },
    });
    expect(empty.points).toEqual(["No payroll has been run for October 2026 yet."]);
    expect(empty.highlights.every((h) => !h.note?.includes("last month"))).toBe(true);
    expect(empty.sections[0].title).toBe("Cost by type of worker");
  });
});
