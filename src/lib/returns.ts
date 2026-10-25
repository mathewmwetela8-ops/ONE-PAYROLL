import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, payslips, workers } from "@/db/schema";
import { statutorySummary, type ReturnRow } from "@/engine";

/** Every approved payment in a tax month, ready for the returns. */
export async function returnRows(businessId: string, month: string): Promise<ReturnRow[]> {
  const rows = await db
    .select({ result: payslips.result, worker: workers })
    .from(payslips)
    .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .where(and(eq(payslips.businessId, businessId), eq(payslips.taxMonth, month), inArray(payRuns.status, ["approved", "paid"])));
  return rows.map(({ result, worker }) => ({
    name: `${worker.firstName} ${worker.lastName}`,
    nrc: worker.nrc ?? `id:${worker.id}`,
    tpin: worker.tpin,
    napsaNumber: worker.napsaNo,
    nhimaNumber: worker.nhimaNo,
    result,
  }));
}

export async function monthSummary(businessId: string, month: string) {
  return statutorySummary(month, await returnRows(businessId, month));
}
