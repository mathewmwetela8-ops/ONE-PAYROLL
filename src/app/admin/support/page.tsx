import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import Link from "next/link";
import { db } from "@/db";
import { businesses, supportTickets, users } from "@/db/schema";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { CATEGORY_LABEL } from "@/lib/support";
import { ago } from "../format";

export const metadata = { title: "Support" };

const TABS = [
  { id: "open", label: "Needs a reply" },
  { id: "answered", label: "Waiting on customer" },
  { id: "closed", label: "Closed" },
  { id: "all", label: "All" },
] as const;

export default async function Support({ searchParams }: { searchParams: Promise<{ status?: string; company?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const status = (TABS.find((t) => t.id === sp.status)?.id ?? "open") as (typeof TABS)[number]["id"];
  const company = sp.company && /^[0-9a-f-]{36}$/.test(sp.company) ? sp.company : null;
  const staff = alias(users, "staff");
  const rows = await db
    .select({ t: supportTickets, company: businesses.name, who: users.name, assignee: staff.name })
    .from(supportTickets)
    .innerJoin(businesses, eq(businesses.id, supportTickets.businessId))
    .leftJoin(users, eq(users.id, supportTickets.userId))
    .leftJoin(staff, eq(staff.id, supportTickets.assignedTo))
    .where(and(status === "all" ? undefined : eq(supportTickets.status, status), company ? eq(supportTickets.businessId, company) : undefined))
    .orderBy(desc(supportTickets.urgent), desc(supportTickets.updatedAt))
    .limit(200);
  return (
    <>
      <PageHeader title="Support" sub="Problems, questions and ideas sent from inside the app. Urgent ones come first." />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/support?status=${t.id}${company ? `&company=${company}` : ""}`}
            className={`rounded-xl px-3 py-1.5 text-sm font-bold ${t.id === status ? "bg-forest text-white" : "bg-white/70 text-forest"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>
      <Card>
        {rows.length ? (
          <ul className="divide-y divide-line text-sm">
            {rows.map(({ t, company, who, assignee }) => (
              <li key={t.id}>
                <Link href={`/admin/support/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-white/40">
                  <span className="min-w-0">
                    <span className="font-bold">
                      #{t.number} {t.subject}
                    </span>
                    <span className="block text-xs text-muted">
                      {company} · {who ?? "someone"} · {CATEGORY_LABEL[t.category]} · {ago(t.updatedAt)}
                      {assignee && ` · with ${assignee}`}
                    </span>
                  </span>
                  <span className="flex gap-1">
                    {t.urgent && <Badge tone="bad">Urgent</Badge>}
                    <Badge tone={t.status === "open" ? "sun" : t.status === "answered" ? "good" : "neutral"}>{t.status}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-muted">Nothing here. 🎉</p>
        )}
      </Card>
    </>
  );
}
