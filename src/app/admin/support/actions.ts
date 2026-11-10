"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { supportTickets } from "@/db/schema";
import type { ActionState } from "@/components/forms";
import { safe, str } from "@/lib/action";
import { requireStaff } from "@/lib/auth";
import { adminLog } from "@/lib/platform";
import { addTicketMessage } from "@/lib/support";

export async function staffReply(ticketId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const body = str(fd, "body");
    if (!body) return { error: "Write a reply" };
    const internal = fd.get("internal") === "on";
    const t = await addTicketMessage({ ticketId, user, body, fromStaff: true, internal, close: fd.get("close") === "on" });
    await adminLog(internal ? "ticket_note" : "ticket_reply", { actorId: user.id, businessId: t.businessId, detail: { number: t.number } });
    revalidatePath(`/admin/support/${ticketId}`);
    return { ok: internal ? "Note saved (only staff see it)" : "Reply sent. The customer is emailed if email is set up." };
  });
}

export async function setTicketStatus(ticketId: string, status: "open" | "closed") {
  const { user } = await requireStaff();
  await db.update(supportTickets).set({ status, updatedAt: new Date() }).where(eq(supportTickets.id, ticketId));
  await adminLog("ticket_status", { actorId: user.id, detail: { ticketId, status } });
  revalidatePath(`/admin/support/${ticketId}`);
}

export async function assignToMe(ticketId: string) {
  const { user } = await requireStaff();
  await db.update(supportTickets).set({ assignedTo: user.id }).where(eq(supportTickets.id, ticketId));
  revalidatePath(`/admin/support/${ticketId}`);
}
