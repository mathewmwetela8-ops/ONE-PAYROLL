import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, registerEntries, workers } from "@/db/schema";
import { Badge, ButtonLink, Card, Money, Stat } from "@/components/ui";
import { monthEnd } from "@/engine";
import { requireBusiness } from "@/lib/auth";
import { longDate, monthName, statusTone, todayZM } from "@/lib/format";
import { monthSummary } from "@/lib/returns";

export const metadata = { title: "Home" };

export default async function Dashboard() {
  const { business, user } = await requireBusiness();
  const today = todayZM();
  const month = today.slice(0, 7);
  const [staff] = await db
    .select({ n: count() })
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.active, true), eq(workers.type, "permanent")));
  const [contract] = await db
    .select({ n: count() })
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.active, true), eq(workers.type, "contract")));
  const [casuals] = await db
    .select({ n: count() })
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.active, true), eq(workers.type, "casual")));
  const [present] = await db
    .select({ n: count() })
    .from(registerEntries)
    .where(and(eq(registerEntries.businessId, business.id), eq(registerEntries.date, today)));
  const runs = await db.select().from(payRuns).where(eq(payRuns.businessId, business.id)).orderBy(desc(payRuns.payDate)).limit(5);

  const dueMonth =
    Number(today.slice(8)) <= 10
      ? (() => {
          const [y, m] = month.split("-").map(Number);
          return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
        })()
      : month;
  const due = await monthSummary(business.id, dueMonth);
  const payDay = `${month}-${String(Math.min(business.payDay, Number(monthEnd(month).slice(8)))).padStart(2, "0")}`;
  const totalWorkers = staff.n + contract.n + casuals.n;

  const setup = [
    {
      done: !!(business.tpin && business.napsaEmployerNo && business.nhimaEmployerNo),
      label: "Add your TPIN, NAPSA and NHIMA numbers",
      href: "/app/settings",
    },
    { done: totalWorkers > 0, label: "Add your workers", href: "/app/workers/new" },
    { done: runs.length > 0, label: "Run your first payroll", href: "/app/runs/new" },
  ];

  return (
    <>
      <div className="mb-5">
        <p className="text-sm font-semibold text-muted">{longDate(today)}</p>
        <h1 className="text-2xl font-extrabold tracking-tight">Hello, {user.name.split(" ")[0]}</h1>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
        <ButtonLink href="/app/runs/new" className="h-auto flex-col py-4 text-center">
          Run payroll
        </ButtonLink>
        <ButtonLink href="/app/register" variant="dark" className="h-auto flex-col py-4 text-center">
          Today&apos;s register
        </ButtonLink>
        <ButtonLink href="/app/workers/new" variant="ghost" className="h-auto flex-col py-4 text-center">
          Add worker
        </ButtonLink>
      </div>

      {setup.some((s) => !s.done) && (
        <Card title="Get set up" className="mb-4">
          <ol className="space-y-2 text-sm">
            {setup.map((s, i) => (
              <li key={s.label} className="flex items-center gap-3">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${s.done ? "bg-brand text-forest" : "bg-mist text-muted"}`}
                >
                  {s.done ? "✓" : i + 1}
                </span>
                {s.done ? (
                  <span className="text-muted line-through">{s.label}</span>
                ) : (
                  <Link href={s.href} className="font-semibold underline">
                    {s.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Staff" value={staff.n + contract.n} sub={`${contract.n} on contract`} />
        <Stat label="Casual workers" value={casuals.n} sub={`${present.n} on today's register`} />
        <Stat label="Next pay day" value={longDate(payDay).replace(/ \d{4}$/, "")} sub="Monthly staff" />
        <Stat label="Due by the 10th" value={<Money n={due.totalToRemit} />} sub={`For ${monthName(dueMonth)}`} tone="sun" />
      </div>

      <Card
        title="Recent pay runs"
        action={
          <Link href="/app/runs" className="text-sm font-bold text-brand-dark">
            See all
          </Link>
        }
      >
        {runs.length === 0 ? (
          <p className="text-sm text-muted">No pay runs yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {runs.map((r) => (
              <li key={r.id}>
                <Link href={`/app/runs/${r.id}`} className="flex items-center justify-between py-2.5 text-sm hover:underline">
                  <span>
                    <span className="font-bold">{r.reference}</span> <span className="text-muted">· {longDate(r.payDate)}</span>
                  </span>
                  <Badge tone={statusTone[r.status]}>{r.status}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
