"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { auditLog, supportTickets } from "@/db/schema";
import type { ActionState } from "@/components/forms";
import { opt, safe, str } from "@/lib/action";
import { requireBusiness } from "@/lib/auth";
import { userAgent } from "@/lib/request";
import { hit } from "@/lib/security/rate-limit";
import { addTicketMessage, CATEGORY_LABEL, openTicket, type Category } from "@/lib/support";

export async function reportIssue(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireBusiness();
    if (!(await hit(`ticket:${user.id}`, 10, 3600)).ok) return { error: "That's a lot of reports in one hour. Please wait a little, or call One Digital." };
    const subject = str(fd, "subject");
    const body = str(fd, "body");
    if (subject.length < 3) return { error: "Give it a short title" };
    if (body.length < 5) return { error: "Tell us a little more about what happened" };
    const category = (str(fd, "category") in CATEGORY_LABEL ? str(fd, "category") : "problem") as Category;
    const t = await openTicket({
      businessId: business.id,
      user,
      subject,
      body,
      category,
      urgent: fd.get("urgent") === "on",
      pageUrl: opt(fd, "pageUrl"),
      userAgent: await userAgent(),
    });
    await db.insert(auditLog).values({ businessId: business.id, userId: user.id, action: "create", entity: "support_ticket", entityId: t.id, detail: { number: t.number } });
    revalidatePath("/app/help");
    redirect(`/app/help/${t.id}?new=1`);
  });
}

export async function replyToTicket(ticketId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireBusiness();
    const [t] = await db.select().from(supportTickets).where(and(eq(supportTickets.id, ticketId), eq(supportTickets.businessId, business.id)));
    if (!t) return { error: "Not found" };
    const body = str(fd, "body");
    if (body.length < 1) return { error: "Write your reply" };
    await addTicketMessage({ ticketId, user, body, fromStaff: false });
    revalidatePath(`/app/help/${ticketId}`);
    return { ok: "Sent to One Digital" };
  });
}

export async function closeTicket(ticketId: string) {
  const { business } = await requireBusiness();
  await db
    .update(supportTickets)
    .set({ status: "closed", updatedAt: new Date() })
    .where(and(eq(supportTickets.id, ticketId), eq(supportTickets.businessId, business.id)));
  revalidatePath(`/app/help/${ticketId}`);
}
