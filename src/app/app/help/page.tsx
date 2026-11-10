import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { CATEGORY_LABEL, companyTickets, STATUS_LABEL, STATUS_TONE } from "@/lib/support";
import { APP_VERSION } from "@/lib/version";
import { reportIssue } from "./actions";
import { PageUrlField } from "./page-url";

export const metadata = { title: "Help" };

export default async function HelpPage() {
  const { business } = await requireBusiness();
  const tickets = await companyTickets(business.id);
  const wa = process.env.SUPPORT_WHATSAPP?.trim();
  const email = process.env.SUPPORT_EMAIL?.trim();
  return (
    <>
      <PageHeader title="Help and support" sub="Tell One Digital about a problem, ask a question or suggest something. We reply here and by email." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card title="Report a problem or ask a question">
          <ActionForm action={reportIssue} className="space-y-4">
            <PageUrlField />
            <Field label="What is it about?">
              <Select name="category" defaultValue="problem">
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Short title" hint="For example: NAPSA total looks wrong for March">
              <Input name="subject" required minLength={3} maxLength={160} />
            </Field>
            <Field label="What happened?" hint="What you did, what you expected, and what you saw. Worker names or pay run months help.">
              <textarea name="body" required rows={6} className="block w-full rounded-xl border border-line bg-white p-3 text-base outline-none focus:border-brand" />
            </Field>
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="urgent" className="h-5 w-5 accent-brand" />
              Urgent: it stops us paying people today
            </label>
            <SubmitButton className="w-full" pendingText="Sending…">
              Send to One Digital
            </SubmitButton>
          </ActionForm>
        </Card>
        <div className="space-y-4">
          <Card title="Your requests">
            {tickets.length ? (
              <ul className="divide-y divide-line text-sm">
                {tickets.map(({ t, who }) => (
                  <li key={t.id} className="py-2">
                    <Link href={`/app/help/${t.id}`} className="block hover:underline">
                      <span className="font-bold">
                        #{t.number} {t.subject}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                        {who && <span>by {who}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nothing reported yet.</p>
            )}
          </Card>
          <Card title="Talk to a person">
            <div className="space-y-2 text-sm">
              {wa && (
                <a href={`https://wa.me/${wa}`} className="block font-bold text-brand-dark underline">
                  WhatsApp One Digital
                </a>
              )}
              {email && (
                <a href={`mailto:${email}`} className="block font-bold text-brand-dark underline">
                  {email}
                </a>
              )}
              <Link href="/app/updates" className="block font-bold text-brand-dark underline">
                What&apos;s new in OnePayroll
              </Link>
              <p className="text-xs text-muted">You&apos;re on version {APP_VERSION}.</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
