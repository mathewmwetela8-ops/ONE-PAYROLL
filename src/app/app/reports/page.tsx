import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ReportsIllustration } from "@/components/illus";
import { Badge, Card, Empty, Icon, ICONS, Input, PageHeader, buttonClass, cx } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { CHANNEL_LABEL, CHANNELS, channelSetup } from "@/lib/delivery";
import { longDate, monthName, todayZM } from "@/lib/format";
import { MONTH_REPORTS, REPORT_INFO, RUN_REPORTS, recentRuns, specQuery, type ReportSpec } from "@/lib/reports";
import { emailReport, sendPayslips } from "./actions";

export const metadata = { title: "Reports" };

const STATUS: Record<string, { label: string; tone: "good" | "warn" | "bad" | "neutral" }> = {
  sent: { label: "Sent", tone: "good" },
  test: { label: "Test only", tone: "neutral" },
  not_set_up: { label: "Waiting: not connected", tone: "warn" },
  failed: { label: "Failed", tone: "bad" },
};

function prevMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}

function ReportRow({ spec, defaultTo, disabled }: { spec: ReportSpec; defaultTo: string; disabled?: string }) {
  const info = REPORT_INFO[spec.kind];
  const q = specQuery(spec).toString();
  const small = "min-h-9 px-3 text-xs";
  return (
    <li className="rounded-2xl bg-white/60 p-3 ring-1 ring-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold">{info.title}</div>
          <div className="text-xs text-muted">{disabled ?? info.about}</div>
        </div>
        {!disabled && (
          <div className="flex flex-wrap gap-1.5">
            <a href={`/app/reports/file?${q}&download`} className={buttonClass("primary", small)}>
              <Icon d={ICONS.download} />
              PDF
            </a>
            <a
              href={spec.kind === "payslips" ? `/app/reports/file?${q}` : `/app/reports/print?${q}`}
              target={spec.kind === "payslips" ? "_blank" : undefined}
              rel="noreferrer"
              className={buttonClass("dark", small)}
            >
              <Icon d={ICONS.print} />
              Print
            </a>
            {spec.kind !== "payslips" && (
              <a href={`/app/reports/file?${q}&format=csv`} className={buttonClass("ghost", small)}>
                Excel
              </a>
            )}
          </div>
        )}
      </div>
      {!disabled && (
        <details className="mt-2 group">
          <summary className="cursor-pointer list-none text-xs font-bold text-brand-dark">
            <span className="inline-flex items-center gap-1">
              <Icon d={ICONS.mail} className="h-3.5 w-3.5" /> Email this report
            </span>
          </summary>
          <ActionForm action={emailReport} className="mt-2">
            <input type="hidden" name="kind" value={spec.kind} />
            {spec.month && <input type="hidden" name="month" value={spec.month} />}
            {spec.runId && <input type="hidden" name="run" value={spec.runId} />}
            <div className="flex gap-2">
              <Input name="to" type="email" required defaultValue={defaultTo} placeholder="name@example.co.zm" aria-label="Email address" />
              <SubmitButton className="shrink-0" pendingText="Sending…">
                Send
              </SubmitButton>
            </div>
          </ActionForm>
        </details>
      )}
    </li>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string; run?: string }> }) {
  const { business } = await requireBusiness();
  const q = await searchParams;
  const today = todayZM();
  const month =
    q.month && /^\d{4}-\d{2}$/.test(q.month) ? q.month : Number(today.slice(8)) <= 10 ? prevMonth(today.slice(0, 7)) : today.slice(0, 7);
  const runs = await recentRuns(business.id);
  const run = runs.find((r) => r.id === q.run) ?? runs[0];
  const setup = channelSetup();
  const outbox = await db.select().from(messages).where(eq(messages.businessId, business.id)).orderBy(desc(messages.createdAt)).limit(30);
  const defaultTo = business.reportsEmail ?? business.email ?? "";
  const auto = [business.autoPayslipWhatsapp && "WhatsApp", business.autoPayslipSms && "SMS", business.autoPayslipEmail && "email"].filter(
    Boolean,
  );

  return (
    <>
      <PageHeader
        art={<ReportsIllustration className="h-32 w-auto sm:h-36" />}
        title="Reports"
        sub="Every report in one place. Save it as a PDF, print it, open it in Excel or email it."
      />

      <section className="glass rise mb-4 flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="icon-chip sun h-12 w-12 shrink-0 rounded-2xl" aria-hidden="true">
            <Icon d={ICONS.chart} className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold">Management report · {monthName(month)}</h2>
            <p className="text-sm text-muted">
              Every report for the month in one pack: headline figures, cost by department, payroll, payments, returns and what is due.
            </p>
            <details className="mt-1">
              <summary className="cursor-pointer list-none text-xs font-bold text-brand-dark">
                <span className="inline-flex items-center gap-1">
                  <Icon d={ICONS.mail} className="h-3.5 w-3.5" /> Email this report
                </span>
              </summary>
              <ActionForm action={emailReport} className="mt-2 max-w-md">
                <input type="hidden" name="kind" value="management" />
                <input type="hidden" name="month" value={month} />
                <div className="flex gap-2">
                  <Input
                    name="to"
                    type="email"
                    required
                    defaultValue={defaultTo}
                    placeholder="name@example.co.zm"
                    aria-label="Email address"
                  />
                  <SubmitButton className="shrink-0" pendingText="Sending…">
                    Send
                  </SubmitButton>
                </div>
              </ActionForm>
            </details>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href={`/app/reports/print?kind=management&month=${month}`} className={buttonClass("primary")}>
            <Icon d={ICONS.print} />
            Print
          </Link>
          <a href={`/app/reports/file?kind=management&month=${month}&download`} className={buttonClass("dark")}>
            <Icon d={ICONS.download} />
            PDF
          </a>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Monthly reports"
          action={
            <form className="flex gap-2">
              <Input type="month" name="month" defaultValue={month} className="min-h-9 w-auto py-1 text-sm" aria-label="Month" />
              {run && <input type="hidden" name="run" value={run.id} />}
              <button className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>Show</button>
            </form>
          }
        >
          <p className="mb-2 text-xs text-muted">For {monthName(month)}, from approved payrolls.</p>
          <ul className="space-y-2">
            {MONTH_REPORTS.map((kind) => (
              <ReportRow key={kind} spec={{ kind, month }} defaultTo={defaultTo} />
            ))}
          </ul>
        </Card>

        <Card
          title="Pay run reports"
          action={
            runs.length > 0 && (
              <form className="flex gap-2">
                <input type="hidden" name="month" value={month} />
                <select
                  name="run"
                  defaultValue={run?.id}
                  className="min-h-9 rounded-xl border border-line bg-white px-2 text-sm"
                  aria-label="Pay run"
                >
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.reference} ({r.status})
                    </option>
                  ))}
                </select>
                <button className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>Show</button>
              </form>
            )
          }
        >
          {!run ? (
            <Empty title="No pay runs yet">Run payroll first, then its reports show here.</Empty>
          ) : (
            <>
              <p className="mb-2 text-xs text-muted">
                <Link href={`/app/runs/${run.id}`} className="font-bold underline">
                  {run.reference}
                </Link>{" "}
                · paid {longDate(run.payDate)}
              </p>
              <ul className="space-y-2">
                {RUN_REPORTS.map((kind) => (
                  <ReportRow
                    key={kind}
                    spec={{ kind, runId: run.id }}
                    defaultTo={defaultTo}
                    disabled={kind === "payslips" && run.status === "draft" ? "Approve the payroll first to get payslips" : undefined}
                  />
                ))}
              </ul>
            </>
          )}
        </Card>

        {run && (
          <Card title="Send payslips to workers">
            {run.status === "draft" ? (
              <p className="text-sm text-muted">Approve {run.reference} first. Then you can send everyone their payslip here.</p>
            ) : (
              <ActionForm action={sendPayslips.bind(null, run.id)} className="space-y-3">
                <p className="text-sm text-muted">
                  Sends each worker in {run.reference} a message with their net pay and a link to their payslip. Email includes the PDF.
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(["whatsapp", "sms", "email"] as const).map((c) => (
                    <label key={c} className="flex items-center gap-2 rounded-2xl bg-white/60 p-3 text-sm font-bold ring-1 ring-white">
                      <input type="checkbox" name={c} defaultChecked={c !== "email"} className="h-5 w-5 accent-[#2fcb74]" />
                      {CHANNEL_LABEL[c]}
                      {!setup[c].ready && <span className="ml-auto text-[11px] font-semibold text-muted">not connected</span>}
                    </label>
                  ))}
                </div>
                <SubmitButton className="w-full" pendingText="Sending…">
                  <Icon d={ICONS.send} />
                  Send payslips now
                </SubmitButton>
              </ActionForm>
            )}
            <p className="mt-3 text-xs text-muted">
              {auto.length
                ? `Automatic: payslips go out by ${auto.join(", ")} when you approve a pay run.`
                : "Want this done for you on every approval?"}{" "}
              <Link href="/app/settings" className="font-bold text-brand-dark underline">
                {auto.length ? "Change" : "Turn on automatic sending"}
              </Link>
            </p>
          </Card>
        )}

        <Card title="Outbox" className={cx(!run && "lg:col-span-2")}>
          {CHANNELS.some((c) => !setup[c].ready) && (
            <p className="mb-3 rounded-xl bg-sun/25 p-3 text-xs">
              Not connected yet:{" "}
              {CHANNELS.filter((c) => !setup[c].ready)
                .map((c) => CHANNEL_LABEL[c])
                .join(", ")}
              . Messages on these channels wait here until One Digital connects the sending service.
            </p>
          )}
          {outbox.length === 0 ? (
            <p className="text-sm text-muted">Nothing sent yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {outbox.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold">
                      {CHANNEL_LABEL[m.channel]} to {m.recipientName ?? m.recipient}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {m.subject ?? m.body}
                      {m.attachments.length > 0 && ` · ${m.attachments.length} attachment${m.attachments.length === 1 ? "" : "s"}`}
                      {m.error && ` · ${m.error}`}
                    </div>
                    <div className="text-[11px] text-muted">
                      {m.trigger === "auto" ? "Automatic · " : ""}
                      {m.createdAt.toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Africa/Lusaka",
                      })}
                    </div>
                  </div>
                  <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
