import Link from "next/link";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { registerEntries, workers } from "@/db/schema";
import { addDays, casualEarnings, formatK, parseISO, sum } from "@/engine";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, ButtonLink, Card, Empty, Field, Input, Money, PageHeader, buttonClass } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { shortDate, todayZM } from "@/lib/format";
import { markAllPresent, quickAddCasual, saveRegister } from "./actions";
import { RegisterIllustration } from "@/components/illus";

export const metadata = { title: "Daily register" };

function weekStart(d: string) {
  const wd = (parseISO(d).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(d, -wd);
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { business } = await requireBusiness();
  const q = (await searchParams).date;
  const date = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : todayZM();
  const casuals = await db
    .select()
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.type, "casual"), eq(workers.active, true)))
    .orderBy(asc(workers.firstName));
  const ws = weekStart(date);
  const week = await db
    .select()
    .from(registerEntries)
    .where(and(eq(registerEntries.businessId, business.id), gte(registerEntries.date, ws), lte(registerEntries.date, addDays(ws, 6))));
  const today = new Map(week.filter((e) => e.date === date).map((e) => [e.workerId, e]));

  const weekOwed = sum(
    casuals.map((w) =>
      sum(
        casualEarnings(
          week.filter((e) => e.workerId === w.id && !e.payRunId),
          { dailyRate: w.dailyRate, pieceRates: w.pieceRates, overtimeHourly: w.overtimeHourly },
        ).map((l) => l.amount),
      ),
    ),
  );

  return (
    <>
      <PageHeader
        art={<RegisterIllustration className="h-32 w-auto sm:h-36" />}
        title="Daily register"
        sub="Tick who worked. Pay them today, at the end of the week, or at month end."
        action={<ButtonLink href={`/app/runs/new?kind=casual&end=${date}`}>Pay casuals</ButtonLink>}
      />

      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-white p-2 ring-1 ring-line">
        <Link href={`/app/register?date=${addDays(date, -1)}`} className={buttonClass("ghost", "shrink-0 px-3")} aria-label="Previous day">
          ←
        </Link>
        <form className="flex min-w-0 flex-1 items-center gap-2">
          <span className="hidden font-bold sm:inline">{shortDate(date)}</span>
          <Input type="date" name="date" defaultValue={date} className="min-w-0 flex-1" aria-label="Pick a date" />
          <button className={buttonClass("ghost", "shrink-0 px-3")}>Go</button>
        </form>
        <Link href={`/app/register?date=${addDays(date, 1)}`} className={buttonClass("ghost", "shrink-0 px-3")} aria-label="Next day">
          →
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card
          title={`${today.size} of ${casuals.length} working`}
          action={
            casuals.length > 0 && (
              <form action={markAllPresent.bind(null, date)}>
                <button className="text-sm font-bold text-brand-dark">Mark everyone present</button>
              </form>
            )
          }
        >
          {casuals.length === 0 ? (
            <Empty title="No casual workers yet">Add one on the right. It takes about 30 seconds.</Empty>
          ) : (
            <ActionForm action={saveRegister.bind(null, date)}>
              <ul className="divide-y divide-line">
                {casuals.map((w) => {
                  const e = today.get(w.id);
                  const paid = !!e?.payRunId;
                  return (
                    <li key={w.id} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            name={`p_${w.id}`}
                            defaultChecked={e?.present ?? false}
                            disabled={paid}
                            className="h-7 w-7 shrink-0 accent-brand"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-bold">
                              {w.firstName} {w.lastName}
                            </span>
                            <span className="block text-xs text-muted">
                              {w.dailyRate ? `${formatK(w.dailyRate)} a day` : "Piece rate"} · paid {w.payFrequency}
                            </span>
                          </span>
                        </label>
                        {paid ? (
                          <Badge tone="good">Paid</Badge>
                        ) : (
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                            <input type="checkbox" name={`h_${w.id}`} defaultChecked={e?.days === 0.5} className="h-5 w-5 accent-sun" />{" "}
                            Half day
                          </label>
                        )}
                      </div>
                      {!paid && (Object.keys(w.pieceRates).length > 0 || w.overtimeHourly > 0) && (
                        <div className="mt-2 flex flex-wrap gap-2 pl-10">
                          {Object.entries(w.pieceRates).map(([code, p]) => (
                            <label key={code} className="flex items-center gap-1 text-xs font-semibold">
                              <Input
                                name={`u_${w.id}_${code}`}
                                inputMode="decimal"
                                defaultValue={e?.units?.[code] ?? ""}
                                className="min-h-9 w-20 text-sm"
                              />
                              {p.label}
                            </label>
                          ))}
                          {w.overtimeHourly > 0 && (
                            <label className="flex items-center gap-1 text-xs font-semibold">
                              <Input
                                name={`o_${w.id}`}
                                inputMode="decimal"
                                defaultValue={e?.overtimeHours || ""}
                                className="min-h-9 w-16 text-sm"
                              />
                              OT hours
                            </label>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <SubmitButton className="mt-3 w-full">Save register</SubmitButton>
            </ActionForm>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">Owed for this week, not yet paid</div>
            <div className="mt-1 text-2xl font-extrabold">
              <Money n={weekOwed} />
            </div>
            <div className="text-xs text-muted">Before PAYE, NAPSA and NHIMA. Week from {shortDate(ws)}.</div>
          </Card>
          <Card title="Quick add a casual">
            <ActionForm action={quickAddCasual.bind(null, date)} className="space-y-3">
              <Field label="Full name">
                <Input name="name" required placeholder="Mary Banda" />
              </Field>
              <Field label="Phone (mobile money)">
                <Input name="phone" type="tel" inputMode="tel" placeholder="097 123 4567" />
              </Field>
              <Field label="NRC">
                <Input name="nrc" placeholder="123456/10/1" />
              </Field>
              <Field label="Daily rate (K)">
                <Input name="dailyRate" inputMode="decimal" required placeholder="150" />
              </Field>
              <SubmitButton className="w-full">Add and mark present</SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
