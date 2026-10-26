import "server-only";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { workers, type Business } from "@/db/schema";
import { limitsFor } from "./plans";

/** Stops adding workers past the company's plan limit. */
export async function assertWorkerRoom(b: Business, adding: number) {
  const { maxWorkers } = limitsFor(b);
  if (maxWorkers === null) return;
  const [{ n }] = await db
    .select({ n: count() })
    .from(workers)
    .where(and(eq(workers.businessId, b.id), eq(workers.active, true)));
  if (n + adding > maxWorkers)
    throw new Error(
      `Your plan allows ${maxWorkers} active workers and you have ${n}. Contact One Digital to move to a bigger plan${adding > 1 ? `, or import fewer than ${maxWorkers - n + 1}` : ""}.`,
    );
}
