import "server-only";
import { and, desc, gt, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { releaseReads, releases } from "@/db/schema";

export const KIND_LABEL = { feature: "New feature", fix: "Fix", security: "Security", maintenance: "Planned maintenance", notice: "Notice" } as const;

/** Published updates a company can see: those for everyone and those aimed at it. */
const forBusiness = (businessId: string) =>
  and(isNotNull(releases.publishedAt), sql`(${releases.businessIds} = '[]'::jsonb or ${releases.businessIds} @> ${JSON.stringify([businessId])}::jsonb)`);

export async function releasesFor(businessId: string, limit = 50) {
  return db.select().from(releases).where(forBusiness(businessId)).orderBy(desc(releases.publishedAt)).limit(limit);
}

/** Updates from the last 60 days this person hasn't dismissed, newest first. */
export async function unreadReleases(businessId: string, userId: string) {
  return db
    .select()
    .from(releases)
    .where(
      and(
        forBusiness(businessId),
        gt(releases.publishedAt, new Date(Date.now() - 60 * 86400_000)),
        sql`not exists (select 1 from ${releaseReads} rr where rr.release_id = ${releases.id} and rr.user_id = ${userId})`,
      ),
    )
    .orderBy(desc(releases.publishedAt))
    .limit(5);
}
