import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { businesses, supportTickets, users } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { CATEGORY_LABEL, ticketThread } from "@/lib/support";
import { openSupportView } from "../../actions";
import { when } from "../../format";
import { assignToMe, setTicketStatus, staffReply } from "../actions";

export const metadata = { title: "Support request" };

export default async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [row] = await db
    .select({ t: supportTickets, b: businesses, who: users })
    .from(supportTickets)
    .innerJoin(businesses, eq(businesses.id, supportTickets.businessId))
    .leftJoin(users, eq(users.id, supportTickets.userId))
    .where(eq(supportTickets.id, id));
  if (!row) notFound();
  const { t, b, who } = row;
  const thread = await ticketThread(id, { includeInternal: true });
  return (
    <>
      <PageHeader
        title={`#${t.number} ${t.subject}`}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={t.status === "open" ? "sun" : t.status === "answered" ? "good" : "neutral"}>{t.status}</Badge>
            {t.urgent && <Badge tone="bad">Urgent</Badge>}
            <span>{CATEGORY_LABEL[t.category]}</span>
          </span>
        }
        action={
          <Link href="/admin/support" className="text-sm font-bold text-brand-dark">
            All tickets
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {thread.map(({ m, who }) => (
            <Card key={m.id} className={m.internal ? "!bg-sun/20" : m.fromStaff ? "!bg-forest/5" : ""}>
              <p className="mb-1 text-xs text-muted">
                <b className="text-forest">{who ?? "?"}</b>
                {m.fromStaff ? " (One Digital)" : ""}
                {m.internal ? " · staff note" : ""} · {when(m.createdAt)}
              </p>
              <p className="whitespace-pre-line text-sm">{m.body}</p>
            </Card>
          ))}
          <Card title="Reply">
            <ActionForm action={staffReply.bind(null, id)} className="space-y-3">
              <textarea name="body" required rows={5} className="block w-full rounded-xl border border-line bg-white p-3 text-base outline-none focus:border-brand" />
              <div className="flex flex-wrap gap-4 text-sm font-semibold">
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="internal" className="h-4 w-4 accent-brand" /> Staff note only
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="close" className="h-4 w-4 accent-brand" /> Close after sending
                </label>
              </div>
              <SubmitButton pendingText="Sending…">Send</SubmitButton>
            </ActionForm>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Customer">
            <dl className="space-y-1 text-sm">
              <dt className="text-xs text-muted">Company</dt>
              <dd>
                <Link href={`/admin/companies/${b.id}`} className="font-bold underline">
                  {b.name}
                </Link>
              </dd>
              <dt className="text-xs text-muted">From</dt>
              <dd>
                {who ? (
                  <Link href={`/admin/users/${who.id}`} className="underline">
                    {who.name} · {who.email}
                  </Link>
                ) : (
                  "Unknown"
                )}
                {who?.phone && <div className="text-xs">{who.phone}</div>}
              </dd>
              <dt className="text-xs text-muted">Page</dt>
              <dd className="break-all font-mono text-xs">{t.pageUrl ?? "-"}</dd>
              <dt className="text-xs text-muted">Version and device</dt>
              <dd className="break-all text-xs">
                {t.appVersion} · {t.userAgent ?? "-"}
              </dd>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {b.supportAccess ? (
                <form action={openSupportView.bind(null, b.id)}>
                  <button className={buttonClass("dark", "min-h-9 px-3 text-xs")}>Open their account (view only)</button>
                </form>
              ) : (
                <p className="text-xs text-muted">Support viewing is switched off by the owner.</p>
              )}
              {who?.phone && (
                <a href={`https://wa.me/${who.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>
                  WhatsApp them
                </a>
              )}
            </div>
          </Card>
          <Card title="Ticket">
            <div className="flex flex-wrap gap-2">
              <form action={assignToMe.bind(null, id)}>
                <button className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>Assign to me</button>
              </form>
              <form action={setTicketStatus.bind(null, id, t.status === "closed" ? "open" : "closed")}>
                <button className={buttonClass(t.status === "closed" ? "sun" : "ghost", "min-h-9 px-3 text-xs")}>{t.status === "closed" ? "Reopen" : "Close"}</button>
              </form>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
