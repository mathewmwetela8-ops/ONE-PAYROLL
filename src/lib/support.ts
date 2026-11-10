import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses, supportTickets, ticketMessages, users } from "@/db/schema";
import { deliver } from "./delivery";
import { baseUrl } from "./share";
import { APP_VERSION } from "./version";

export const CATEGORY_LABEL = { problem: "Something isn't working", question: "A question", idea: "An idea or request", billing: "Plan or billing" } as const;
export type Category = keyof typeof CATEGORY_LABEL;
export const STATUS_LABEL = { open: "Waiting for One Digital", answered: "One Digital replied", closed: "Closed" } as const;
export const STATUS_TONE = { open: "sun", answered: "good", closed: "neutral" } as const;

const env = (k: string) => process.env[k]?.trim() || undefined;

/** A customer reports a problem or asks something. One Digital is emailed at SUPPORT_EMAIL. */
export async function openTicket(o: {
  businessId: string;
  user: { id: string; name: string; email: string };
  subject: string;
  body: string;
  category: Category;
  urgent: boolean;
  pageUrl?: string | null;
  userAgent?: string | null;
}) {
  const [t] = await db
    .insert(supportTickets)
    .values({
      businessId: o.businessId,
      userId: o.user.id,
      subject: o.subject.slice(0, 160),
      category: o.category,
      urgent: o.urgent,
      pageUrl: o.pageUrl?.slice(0, 500) || null,
      appVersion: APP_VERSION,
      userAgent: o.userAgent?.slice(0, 300) || null,
    })
    .returning();
  await db.insert(ticketMessages).values({ ticketId: t.id, userId: o.user.id, body: o.body.slice(0, 5000) });
  const to = env("SUPPORT_EMAIL");
  if (to) {
    const [b] = await db.select({ name: businesses.name }).from(businesses).where(eq(businesses.id, o.businessId));
    await deliver({
      channel: "email",
      to,
      subject: `${o.urgent ? "[URGENT] " : ""}#${t.number} ${b?.name}: ${t.subject}`,
      text: `${o.user.name} (${o.user.email}) at ${b?.name} wrote:\n\n${o.body}\n\nPage: ${o.pageUrl ?? "-"}\nVersion: ${APP_VERSION}\n\nAnswer it in the admin panel: ${await baseUrl()}/admin/support/${t.id}`,
    });
  }
  return t;
}

export async function addTicketMessage(o: { ticketId: string; user: { id: string; name: string }; body: string; fromStaff: boolean; internal?: boolean; close?: boolean }) {
  const [t] = await db.select().from(supportTickets).where(eq(supportTickets.id, o.ticketId));
  if (!t) throw new Error("Ticket not found");
  await db.insert(ticketMessages).values({ ticketId: t.id, userId: o.user.id, fromStaff: o.fromStaff, internal: !!o.internal, body: o.body.slice(0, 5000) });
  const status = o.close ? "closed" : o.internal ? t.status : o.fromStaff ? "answered" : "open";
  await db.update(supportTickets).set({ status, updatedAt: new Date() }).where(eq(supportTickets.id, t.id));
  if (o.fromStaff && !o.internal && t.userId) {
    const [u] = await db.select().from(users).where(eq(users.id, t.userId));
    if (u)
      await deliver({
        channel: "email",
        to: u.email,
        toName: u.name,
        subject: `Re: ${t.subject} [#${t.number}]`,
        text: `Hello ${u.name.split(" ")[0]},\n\nOne Digital support replied to your request "${t.subject}":\n\n${o.body}\n\nSee the conversation or reply here: ${await baseUrl()}/app/help/${t.id}\n\nOnePayroll by One Digital`,
      });
  } else if (!o.fromStaff && env("SUPPORT_EMAIL")) {
    await deliver({
      channel: "email",
      to: env("SUPPORT_EMAIL")!,
      subject: `Re: #${t.number} ${t.subject}`,
      text: `${o.user.name} replied:\n\n${o.body}\n\n${await baseUrl()}/admin/support/${t.id}`,
    });
  }
  return { ...t, status };
}

export async function ticketThread(ticketId: string, o: { includeInternal: boolean }) {
  return db
    .select({ m: ticketMessages, who: users.name })
    .from(ticketMessages)
    .leftJoin(users, eq(users.id, ticketMessages.userId))
    .where(and(eq(ticketMessages.ticketId, ticketId), o.includeInternal ? undefined : eq(ticketMessages.internal, false)))
    .orderBy(asc(ticketMessages.createdAt));
}

export async function companyTickets(businessId: string) {
  return db
    .select({ t: supportTickets, who: users.name })
    .from(supportTickets)
    .leftJoin(users, eq(users.id, supportTickets.userId))
    .where(eq(supportTickets.businessId, businessId))
    .orderBy(desc(supportTickets.updatedAt))
    .limit(50);
}
