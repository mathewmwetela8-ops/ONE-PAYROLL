"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { releaseReads } from "@/db/schema";
import { requireBusiness } from "@/lib/auth";
import { unreadReleases } from "@/lib/releases";

/** Hide the What's new banner for this person until the next update. */
export async function dismissUpdates() {
  const { business, user } = await requireBusiness();
  const unread = await unreadReleases(business.id, user.id);
  if (unread.length)
    await db
      .insert(releaseReads)
      .values(unread.map((r) => ({ releaseId: r.id, userId: user.id })))
      .onConflictDoNothing();
  revalidatePath("/app", "layout");
}
