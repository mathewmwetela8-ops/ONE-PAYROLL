// Runs against a real PostgreSQL database (TEST_DATABASE_URL), migrated fresh.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { and, eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { toNgwee as K } from "@/engine";
import { approveRun, calculateRun, PayrollError } from "../payroll";

const url = process.env.TEST_DATABASE_URL ?? "postgres://onepayroll:onepayroll@localhost:5432/onepayroll_test";
const pool = new Pool({ connectionString: url });
const db = drizzle(pool, { schema });
const { businesses, users, workers, payRuns, payslips, registerEntries, recurringItems, runAdjustments } = schema;

let bizId = "";
let otherBizId = "";
let userId = "";

beforeAll(async () => {
  await db.execute(sql`drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade;`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [u] = await db.insert(users).values({ email: "owner@test.zm", name: "Owner", passwordHash: "x" }).returning();
  userId = u.id;
  const [b] = await db.insert(businesses).values({ name: "Kabwe Farm Supplies" }).returning();
  const [o] = await db.insert(businesses).values({ name: "Another Business" }).returning();
  bizId = b.id;
  otherBizId = o.id;
});

afterAll(async () => pool.end());

async function run(kind: "monthly" | "casual", periodStart: string, periodEnd: string, payDate: string, businessId = bizId) {
  const [r] = await db
    .insert(payRuns)
    .values({ businessId, kind, periodStart, periodEnd, payDate, reference: `${kind}-${payDate}` })
    .returning();
  return r;
}

describe("monthly payroll", () => {
  it("pays staff, pro-rates joiners, applies allowances and loans", async () => {
    const [full] = await db
      .insert(workers)
      .values({
        businessId: bizId,
        type: "permanent",
        firstName: "Ruth",
        lastName: "Zulu",
        basicMonthly: K("10000"),
        startDate: "2025-03-01",
        payMethod: "bank",
        accountNumber: "001",
      })
      .returning();
    const [joiner] = await db
      .insert(workers)
      .values({
        businessId: bizId,
        type: "contract",
        firstName: "Peter",
        lastName: "Mwale",
        basicMonthly: K("9000"),
        startDate: "2026-11-16",
        payMethod: "mtn",
        msisdn: "260961234567",
      })
      .returning();
    await db
      .insert(workers)
      .values({ businessId: otherBizId, type: "permanent", firstName: "Not", lastName: "Mine", basicMonthly: K("5000") });
    await db.insert(recurringItems).values([
      { businessId: bizId, workerId: full.id, kind: "earning", label: "Transport", amount: K("500"), taxable: false, pensionable: false },
      { businessId: bizId, workerId: full.id, kind: "deduction", label: "Loan", amount: K("1000"), balance: K("1500") },
    ]);

    const nov = await run("monthly", "2026-11-01", "2026-11-30", "2026-11-25");
    expect(await calculateRun(db, bizId, nov.id)).toBe(2);
    const slips = await db.select().from(payslips).where(eq(payslips.runId, nov.id));
    const ruth = slips.find((s) => s.workerId === full.id)!.result;
    expect(ruth.gross).toBe(K("10500"));
    expect(ruth.paye).toBe(K("1326"));
    // Transport is outside PAYE and NAPSA, but NHIMA is on gross.
    expect(ruth.nhimaEmployee).toBe(K("105"));
    expect(ruth.net).toBe(K("10500") - K("1326") - K("500") - K("105") - K("1000"));
    const peter = slips.find((s) => s.workerId === joiner.id)!.result;
    expect(peter.gross).toBe(K("4500"));
    expect(peter.paye).toBe(0);

    await approveRun(db, bizId, nov.id, userId);
    const [loan] = await db.select().from(recurringItems).where(eq(recurringItems.label, "Loan"));
    expect(loan.balance).toBe(K("500"));

    // December takes only what is left of the loan, then it stops.
    const dec = await run("monthly", "2026-12-01", "2026-12-31", "2026-12-24");
    await approveRun(db, bizId, dec.id, userId);
    const [decRuth] = await db
      .select()
      .from(payslips)
      .where(and(eq(payslips.runId, dec.id), eq(payslips.workerId, full.id)));
    expect(decRuth.result.otherDeductions).toBe(K("500"));
    const [loanAfter] = await db.select().from(recurringItems).where(eq(recurringItems.label, "Loan"));
    expect(loanAfter.balance).toBe(0);
    expect(loanAfter.active).toBe(false);
  });

  it("will not recalculate an approved run", async () => {
    const [r] = await db.select().from(payRuns).where(eq(payRuns.status, "approved")).limit(1);
    await expect(calculateRun(db, bizId, r.id)).rejects.toBeInstanceOf(PayrollError);
  });

  it("will not touch another business's run", async () => {
    const theirs = await run("monthly", "2026-11-01", "2026-11-30", "2026-11-25", otherBizId);
    await expect(calculateRun(db, bizId, theirs.id)).rejects.toThrow("not found");
  });
});

describe("casual workers", () => {
  it("pays register days once and taxes on month-to-date pay", async () => {
    const [c] = await db
      .insert(workers)
      .values({
        businessId: bizId,
        type: "casual",
        firstName: "Mary",
        lastName: "Banda",
        payFrequency: "weekly",
        dailyRate: K("500"),
        pieceRates: { crates: { label: "crates", rate: K("2") } },
        payMethod: "airtel",
        msisdn: "260971234567",
      })
      .returning();
    // Two weeks of five days at K500 = K2,500 a week.
    const days = ["02", "03", "04", "05", "06", "09", "10", "11", "12", "13"];
    await db.insert(registerEntries).values(days.map((d) => ({ businessId: bizId, workerId: c.id, date: `2026-11-${d}`, present: true })));
    await db
      .update(registerEntries)
      .set({ units: { crates: 50 } })
      .where(eq(registerEntries.date, "2026-11-02"));

    const w1 = await run("casual", "2026-11-02", "2026-11-08", "2026-11-06");
    await approveRun(db, bizId, w1.id, userId);
    const [s1] = await db.select().from(payslips).where(eq(payslips.runId, w1.id));
    expect(s1.gross).toBe(K("2600"));
    expect(s1.result.paye).toBe(0);

    // Running the same week again finds nothing left to pay.
    const again = await run("casual", "2026-11-02", "2026-11-08", "2026-11-07");
    expect(await calculateRun(db, bizId, again.id)).toBe(0);
    await db.delete(payRuns).where(eq(payRuns.id, again.id));

    const w2 = await run("casual", "2026-11-09", "2026-11-15", "2026-11-13");
    await db
      .insert(runAdjustments)
      .values({ businessId: bizId, runId: w2.id, workerId: c.id, kind: "earning", label: "Bonus", amount: K("3000") });
    await approveRun(db, bizId, w2.id, userId);
    const [s2] = await db.select().from(payslips).where(eq(payslips.runId, w2.id));
    // Month to date: K2,600 + K2,500 + K3,000 = K8,100, tax K700, nothing withheld yet.
    expect(s2.gross).toBe(K("5500"));
    expect(s2.result.paye).toBe(K("700"));

    const paidDays = await db.select().from(registerEntries).where(eq(registerEntries.workerId, c.id));
    expect(paidDays.every((d) => d.payRunId)).toBe(true);
  });

  it("refuses to approve when net pay is below zero", async () => {
    const [c] = await db
      .insert(workers)
      .values({ businessId: bizId, type: "casual", firstName: "Low", lastName: "Pay", dailyRate: K("100") })
      .returning();
    await db.insert(registerEntries).values({ businessId: bizId, workerId: c.id, date: "2026-11-20", present: true });
    const r = await run("casual", "2026-11-20", "2026-11-20", "2026-11-20");
    await db
      .insert(runAdjustments)
      .values({ businessId: bizId, runId: r.id, workerId: c.id, kind: "deduction", label: "Advance", amount: K("500") });
    await expect(approveRun(db, bizId, r.id, userId)).rejects.toThrow(/below zero/);
    const [still] = await db.select().from(payRuns).where(eq(payRuns.id, r.id));
    expect(still.status).toBe("draft");
  });
});
