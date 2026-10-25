// Reports and sending against a real PostgreSQL database (TEST_DATABASE_URL), migrated fresh.
// DELIVERY_MODE=test (see vitest.config.ts) logs messages without sending them.
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { businesses, messages, payRuns, users, workers, type Business } from "@/db/schema";
import { toNgwee as K } from "@/engine";
import { approveRun } from "../payroll";
import { afterApproval, buildFile, buildTable, sendRunPayslips } from "../reports";

let business: Business;
let runId = "";
let userId = "";

beforeAll(async () => {
  await db.execute(sql`drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade;`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [u] = await db.insert(users).values({ email: "owner@test.zm", name: "Owner", passwordHash: "x" }).returning();
  userId = u.id;
  [business] = await db
    .insert(businesses)
    .values({ name: "Kafue Bakery", tpin: "1001", autoPayslipSms: true, reportsEmail: "accounts@kafue.zm", autoReportsEmail: true })
    .returning();
  await db.insert(workers).values([
    {
      businessId: business.id,
      type: "permanent",
      firstName: "Ruth",
      lastName: "Zulu",
      basicMonthly: K("10000"),
      payMethod: "airtel",
      msisdn: "260971234567",
      email: "ruth@example.zm",
    },
    { businessId: business.id, type: "permanent", firstName: "Peter", lastName: "Mwale", basicMonthly: K("6000"), payMethod: "cash" },
  ]);
  const [r] = await db
    .insert(payRuns)
    .values({
      businessId: business.id,
      kind: "monthly",
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      payDate: "2026-11-25",
      reference: "NOV-2026",
    })
    .returning();
  runId = r.id;
});

afterAll(async () => db.$client.end());

describe("reports", () => {
  it("builds the register and returns from stored payslips", async () => {
    await approveRun(db, business.id, runId, userId);
    const reg = await buildTable(business, { kind: "payroll-register", runId });
    expect(reg?.rows.map((r) => r[0])).toEqual(["Peter Mwale", "Ruth Zulu"]);
    expect(reg?.totals?.[1]).toBe("K16,000.00");
    const paye = await buildTable(business, { kind: "paye-return", month: "2026-11" });
    expect(paye?.totals?.[5]).toBe("K1,506.00"); // Ruth K1,326 + Peter K180
    const summary = await buildTable(business, { kind: "payroll-summary", month: "2026-11" });
    expect(summary?.rows).toHaveLength(1);
  });

  it("makes PDFs and CSVs, and keeps other businesses out", async () => {
    const pdf = await buildFile(business, { kind: "payslips", runId });
    expect((await PDFDocument.load(pdf!.bytes)).getPageCount()).toBe(2);
    const csv = await buildFile(business, { kind: "whats-due", month: "2026-11" }, "csv");
    expect(new TextDecoder().decode(csv!.bytes)).toContain("ZRA,PAYE");
    const [other] = await db.insert(businesses).values({ name: "Other" }).returning();
    expect(await buildFile(other, { kind: "payroll-register", runId })).toBeNull();
  });
});

describe("sending", () => {
  it("sends payslips on each channel a worker can be reached on, and logs them", async () => {
    const s = await sendRunPayslips({ business, runId, channels: ["email", "sms"], baseUrl: "https://app.test", trigger: "manual" });
    expect(s.test).toBe(2); // Ruth by email and SMS
    expect(s.skipped).toEqual(["Peter Mwale (no email for Email)", "Peter Mwale (no phone number for SMS)"]);
    const log = await db.select().from(messages).where(eq(messages.businessId, business.id));
    const email = log.find((m) => m.channel === "email")!;
    expect(email.attachments).toEqual(["payslip-nov-2026.pdf"]);
    expect(log.find((m) => m.channel === "sms")!.body).toContain("https://app.test/p/");
  });

  it("does the switched-on sending after approval", async () => {
    await db.delete(messages);
    await afterApproval(business, runId, "https://app.test", userId);
    const log = await db.select().from(messages).where(eq(messages.businessId, business.id));
    expect(log.filter((m) => m.channel === "sms" && m.trigger === "auto")).toHaveLength(1);
    const toAccountant = log.find((m) => m.recipient === "accounts@kafue.zm")!;
    expect(toAccountant.attachments).toEqual(["payroll-register-nov-2026.pdf", "payment-list-nov-2026.pdf", "payslips-nov-2026.pdf"]);
  });
});
