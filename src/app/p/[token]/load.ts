import { eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses, payRuns, payslips, workers } from "@/db/schema";

/** A payslip by its share token. Draft payslips change until approval, so they are not shown to workers. */
export async function loadPayslip(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const [row] = await db
    .select({ slip: payslips, worker: workers, run: payRuns, business: businesses })
    .from(payslips)
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .innerJoin(payRuns, eq(payRuns.id, payslips.runId))
    .innerJoin(businesses, eq(businesses.id, payslips.businessId))
    .where(eq(payslips.shareToken, token));
  return row && row.run.status !== "draft" ? row : null;
}
