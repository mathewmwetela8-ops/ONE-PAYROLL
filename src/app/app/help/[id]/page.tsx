import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { supportTickets } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { CATEGORY_LABEL, STATUS_LABEL, STATUS_TONE, ticketThread } from "@/lib/support";
import { closeTicket, replyToTicket } from "../actions";

export const metadata = { title: "Support request" };

export default async function TicketPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { business } = await requireBusiness();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [t] = await db.select().from(supportTickets).where(and(eq(supportTickets.id, id), eq(supportTickets.businessId, business.id)));
  if (!t) notFound();
  const thread = await ticketThread(id, { includeInternal: false });
  return (
    <>
      <PageHeader
        title={`#${t.number} ${t.subject}`}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
            <span>{CATEGORY_LABEL[t.category]}</span>
            {t.urgent && <Badge tone="bad">Urgent</Badge>}
          </span>
        }
        action={
          <Link href="/app/help" className="text-sm font-bold text-brand-dark">
            All requests
          </Link>
        }
      />
      {sp.new && (
        <p role="status" className="mb-4 rounded-2xl bg-brand/15 px-4 py-3 text-sm font-semibold">
          Thank you. One Digital has your request (#{t.number}) and will reply here and by email.
        </p>
      )}
      <div className="max-w-3xl space-y-3">
        {thread.map(({ m, who }) => (
          <Card key={m.id} className={m.fromStaff ? "!bg-forest/5 ring-1 ring-brand/30" : ""}>
            <p className="mb-1 text-xs text-muted">
              <b className="text-forest">{m.fromStaff ? "One Digital support" : (who ?? "You")}</b> ·{" "}
              {m.createdAt.toLocaleString("en-ZM", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
            <p className="whitespace-pre-line text-sm">{m.body}</p>
          </Card>
        ))}
        <Card title={t.status === "closed" ? "Reopen with a reply" : "Reply"}>
          <ActionForm action={replyToTicket.bind(null, id)} className="space-y-3">
            <textarea name="body" required rows={4} className="block w-full rounded-xl border border-line bg-white p-3 text-base outline-none focus:border-brand" />
            <SubmitButton pendingText="Sending…">Send</SubmitButton>
          </ActionForm>
          {t.status !== "closed" && (
            <form action={closeTicket.bind(null, id)} className="mt-3">
              <button className="text-xs font-bold text-muted underline">It&apos;s sorted, close this request</button>
            </form>
          )}
        </Card>
      </div>
    </>
  );
}
