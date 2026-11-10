import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, payRuns, registerEntries, workers } from "@/db/schema";
import { InstallCard } from "@/components/pwa";
import { HeroIllustration } from "@/components/illus";
import { Badge, ButtonLink, Card, ICONS, Icon, Money, Stat } from "@/components/ui";
import { monthEnd } from "@/engine";
import { requireBusiness } from "@/lib/auth";
import { longDate, monthName, statusTone, todayZM } from "@/lib/format";
import { monthSummary } from "@/lib/returns";

export const metadata = { title: "Home" };

export default async function Dashboard() {
  const { business, user, membership, support } = await requireBusiness();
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
  const [team] = await db.select({ n: count() }).from(memberships).where(eq(memberships.businessId, business.id));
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
    { done: !!membership.approvalPinHash || membership.role === "viewer", label: "Choose your approval PIN", href: "/app/settings" },
    { done: totalWorkers > 0, label: "Add your workers (one by one, or import a spreadsheet)", href: "/app/workers" },
    ...(membership.role === "owner" ? [{ done: team.n > 1, label: "Add your team: payroll officer, accountant (optional)", href: "/app/settings" }] : []),
    { done: runs.length > 0, label: "Run your first payroll", href: "/app/runs/new" },
  ];

  return (
    <>
      <section className="hero rise relative mb-4 overflow-hidden rounded-[28px] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/15" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-sun/25 blur-2xl" />
        <div className="relative grid items-center gap-4 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-sm font-bold text-forest/75">{longDate(today)}</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight text-forest [text-wrap:balance] sm:text-4xl">
              Hello, {user.name.split(" ")[0]}. Pay everyone in one tap.
            </h1>
            <p className="mt-2 max-w-md text-sm font-semibold text-forest/80">
              {business.name}: {staff.n + contract.n} staff and {casuals.n} casual workers, paid to Airtel, MTN, Zamtel or the bank.
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 sm:max-w-md sm:gap-3">
              <ButtonLink href="/app/runs/new" variant="sun" className="ring h-auto flex-col gap-1.5 py-3.5 text-[13px]">
                <span className="icon-chip dark h-8 w-8">
                  <Icon d={ICONS.play} />
                </span>
                Run payroll
              </ButtonLink>
              <ButtonLink href="/app/register" variant="dark" className="h-auto flex-col gap-1.5 py-3.5 text-[13px]">
                <span className="icon-chip h-8 w-8">
                  <Icon d={ICONS.clipboard} />
                </span>
                Register
              </ButtonLink>
              <ButtonLink href="/app/workers/new" variant="ghost" className="h-auto flex-col gap-1.5 py-3.5 text-[13px]">
                <span className="icon-chip sun h-8 w-8">
                  <Icon d={ICONS.userPlus} />
                </span>
                Add worker
              </ButtonLink>
            </div>
          </div>
          <HeroIllustration className="mx-auto w-full max-w-[420px]" />
        </div>
      </section>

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

      {!support && <InstallCard className="mb-4" />}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon={<Icon d={ICONS.users} />} label="Staff" value={staff.n + contract.n} sub={`${contract.n} on contract`} />
        <Stat icon={<Icon d={ICONS.hardhat} />} label="Casuals" value={casuals.n} sub={`${present.n} on today's register`} />
        <Stat icon={<Icon d={ICONS.calendar} />} label="Next pay day" value={longDate(payDay).replace(/ \d{4}$/, "")} sub="Monthly staff" />
        <Stat
          icon={<Icon d={ICONS.coins} />}
          label="Due by the 10th"
          value={<Money n={due.totalToRemit} />}
          sub={`For ${monthName(dueMonth)}`}
          tone="sun"
        />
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
