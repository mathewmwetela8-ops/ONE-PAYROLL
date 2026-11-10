import { count, desc, eq, gte, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { adminAudit, businesses, payRuns, supportTickets, users, workers } from "@/db/schema";
import { Badge, ButtonLink, Card, PageHeader, Stat } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getPlatformSettings } from "@/lib/platform";
import { PLANS, type PlanId } from "@/lib/plans";
import { actionLabel, ago, fromNow } from "./format";

export const metadata = { title: "Overview" };

export default async function AdminHome() {
  await requireStaff();
  const weekAgo = fromNow(-7);
  const soon = fromNow(7).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const [[c], [u], [w], [r], byPlan, ending, activity, settings, [tk]] = await Promise.all([
    db
      .select({
        all: count(),
        suspended: sql<number>`count(*) filter (where ${businesses.status} = 'suspended')`.mapWith(Number),
        newWeek: sql<number>`count(*) filter (where ${businesses.createdAt} >= ${weekAgo})`.mapWith(Number),
      })
      .from(businesses),
    db
      .select({
        all: count(),
        locked: sql<number>`count(*) filter (where ${users.lockedUntil} > now())`.mapWith(Number),
        waiting: sql<number>`count(*) filter (where ${users.mustSetPassword} or ${users.mustChangePassword})`.mapWith(Number),
      })
      .from(users),
    db.select({ all: count() }).from(workers).where(eq(workers.active, true)),
    db.select({ all: count() }).from(payRuns).where(gte(payRuns.createdAt, fromNow(-30))),
    db.select({ plan: businesses.plan, n: count() }).from(businesses).groupBy(businesses.plan),
    db
      .select({ id: businesses.id, name: businesses.name, trialEndsAt: businesses.trialEndsAt })
      .from(businesses)
      .where(sql`${businesses.plan} = 'trial' and ${businesses.trialEndsAt} <= ${soon}`)
      .orderBy(businesses.trialEndsAt)
      .limit(8),
    db
      .select({ a: adminAudit, actor: users.name, company: businesses.name })
      .from(adminAudit)
      .leftJoin(users, eq(users.id, adminAudit.actorId))
      .leftJoin(businesses, eq(businesses.id, adminAudit.businessId))
      .orderBy(desc(adminAudit.at))
      .limit(12),
    getPlatformSettings(),
    db
      .select({
        open: sql<number>`count(*) filter (where ${supportTickets.status} = 'open')`.mapWith(Number),
        urgent: sql<number>`count(*) filter (where ${supportTickets.status} = 'open' and ${supportTickets.urgent})`.mapWith(Number),
      })
      .from(supportTickets),
  ]);

  return (
    <>
      <PageHeader
        title="OnePayroll admin"
        sub="Companies, people and updates across every customer."
        action={<ButtonLink href="/admin/companies/new">New company</ButtonLink>}
      />
      {settings.maintenance.on && (
        <p className="mb-4 rounded-2xl bg-sun/40 px-4 py-3 text-sm font-bold">
          Maintenance mode is on. Customers see the maintenance page. <Link href="/admin/settings" className="underline">Turn it off</Link>
        </p>
      )}
      {tk.open > 0 && (
        <Link href="/admin/support" className="mb-4 block rounded-2xl bg-sun/40 px-4 py-3 text-sm font-bold">
          {tk.open} support request{tk.open === 1 ? "" : "s"} waiting for a reply{tk.urgent ? `, ${tk.urgent} urgent` : ""} →
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Companies" value={c.all} sub={`${c.newWeek} new this week${c.suspended ? ` · ${c.suspended} paused` : ""}`} />
        <Stat label="People" value={u.all} sub={`${u.waiting} yet to set a password`} />
        <Stat label="Active workers" value={w.all} sub="On every company's payroll" />
        <Stat label="Pay runs" value={r.all} sub="In the last 30 days" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title="Recent admin activity" action={<Link href="/admin/security" className="text-sm font-bold text-brand-dark">All</Link>}>
          {activity.length ? (
            <ul className="divide-y divide-line text-sm">
              {activity.map(({ a, actor, company }) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <span>
                    <b>{actionLabel(a.action)}</b>
                    {company && <span className="text-muted"> · {company}</span>}
                  </span>
                  <span className="text-xs text-muted">
                    {actor ?? "System"} · {ago(a.at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nothing yet.</p>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Plans">
            <ul className="space-y-1 text-sm">
              {byPlan.map((p) => (
                <li key={p.plan} className="flex justify-between">
                  <span>{PLANS[p.plan as PlanId]?.name ?? p.plan}</span>
                  <b>{p.n}</b>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Trials ending soon">
            {ending.length ? (
              <ul className="space-y-1 text-sm">
                {ending.map((b) => (
                  <li key={b.id} className="flex justify-between gap-2">
                    <Link href={`/admin/companies/${b.id}`} className="truncate font-semibold hover:underline">
                      {b.name}
                    </Link>
                    <Badge tone={b.trialEndsAt! < today ? "bad" : "warn"}>{b.trialEndsAt! < today ? "Ended" : b.trialEndsAt}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No trials end in the next week.</p>
            )}
          </Card>
          {u.locked > 0 && (
            <Card title="Locked logins">
              <p className="text-sm">
                {u.locked} {u.locked === 1 ? "person is" : "people are"} locked out after wrong passwords.{" "}
                <Link href="/admin/security" className="font-bold underline">See who</Link>
              </p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
