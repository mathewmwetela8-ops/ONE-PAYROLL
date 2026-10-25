import { describe, expect, it } from "vitest";
import { importTemplateCsv, importedGross, parseCsv, readImport } from "../import-workers";

describe("parseCsv", () => {
  it("handles quotes, commas, BOM and semicolons", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
    expect(parseCsv("a;b\n1,5;2")).toEqual([["a", "b"], ["1,5", "2"]]);
  });
});

describe("readImport", () => {
  it("reads the template", () => {
    const r = readImport(importTemplateCsv());
    expect(r.problems.filter((p) => p.blocking)).toEqual([]);
    expect(r.workers).toHaveLength(2);
    const [grace, john] = r.workers;
    expect(grace).toMatchObject({ firstName: "Grace", department: "Shop", payMethod: "bank", basicMonthly: 400000 });
    expect(grace.allowances.map((a) => a.label)).toEqual(["Housing allowance", "Lunch allowance", "Transport allowance", "Leave pay"]);
    expect(importedGross(grace)).toBe(640000);
    expect(john).toMatchObject({ type: "casual", payMethod: "mtn", dailyRate: 15000, payFrequency: "weekly" });
  });

  it("splits full names, flags gaps and duplicate accounts, and blocks bad rows", () => {
    const csv = [
      "NAMES,ACCT NO.,BANK NAME,POSITION,Basic Pay,Housing Allowance",
      "CHANDA MACLEAN,016-2322672,ABSA,Manager,\"4,650.00\",\"3,487.50\"",
      "CALEB,,,Security,1276.80,957.60",
      "STELLA MUFUZA,0162322672,ABSA,Manager,4650,",
      "BAD ROW,,ABSA,Driver,lots,",
    ].join("\n");
    const r = readImport(csv);
    expect(r.workers.map((w) => [w.firstName, w.lastName])).toEqual([["Chanda", "Maclean"], ["Caleb", ""], ["Stella", "Mufuza"]]);
    expect(r.workers[0].basicMonthly).toBe(465000);
    const msgs = r.problems.map((p) => `${p.name}: ${p.message}`);
    expect(msgs).toContain("Caleb: Only one name given");
    expect(msgs).toContain("Caleb: No bank or mobile money details. Add them before paying");
    expect(msgs).toContain("Stella Mufuza: Same account number as Chanda Maclean");
    expect(r.problems.find((p) => p.name === "Bad Row")?.blocking).toBe(true);
  });
});
