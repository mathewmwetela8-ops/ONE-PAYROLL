import "server-only";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { workers } from "@/db/schema";

/** Departments the business already uses, for suggestions on the worker form. */
export async function departmentsOf(businessId: string) {
  const rows = await db
    .selectDistinct({ d: workers.department })
    .from(workers)
    .where(and(eq(workers.businessId, businessId), isNotNull(workers.department)))
    .orderBy(asc(workers.department));
  return rows.map((r) => r.d!);
}
