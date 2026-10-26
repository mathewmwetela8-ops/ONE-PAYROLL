import { and, asc, count, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { businesses, memberships, users, workers } from "@/db/schema";
import { Badge, ButtonLink, Card, Empty, Input, PageHeader, Select } from "@/components/ui";
import { buttonClass } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { limitsFor, PLANS, type PlanId } from "@/lib/plans";
import { ago, STATUS_TONE } from "../format";

export const metadata = { title: "Companies" };

export default async function Companies({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; plan?: string }> }) {
  await requireStaff();
  const { q = "", status = "", plan = "" } = await searchParams;
  const where: SQL[] = [];
  if (q.trim()) {
    const like = `%${q.trim()}%`;
    where.push(
      or(
        ilike(businesses.name, like),
        ilike(businesses.tpin, like),
        ilike(businesses.email, like),
        sql`exists (select 1 from ${memberships} m join ${users} u on u.id = m.user_id where m.business_id = ${businesses.id} and u.email ilike ${like})`,
      )!,
    );
  }
  if (status === "active" || status === "suspended") where.push(eq(businesses.status, status));
  if (plan in PLANS) where.push(eq(businesses.plan, plan as PlanId));

  const rows = await db
    .select({
      b: businesses,
      workers: sql<number>`(select count(*) from ${workers} w where w.business_id = ${businesses.id} and w.active)`.mapWith(Number),
      people: sql<number>`(select count(*) from ${memberships} m where m.business_id = ${businesses.id})`.mapWith(Number),
      owner: sql<string | null>`(select u.email from ${memberships} m join ${users} u on u.id = m.user_id where m.business_id = ${businesses.id} and m.role = 'owner' order by m.created_at limit 1)`,
    })
    .from(businesses)
    .where(where.length ? and(...where) : undefined)
    .orderBy(asc(businesses.name))
    .limit(200);
  const [{ total }] = await db.select({ total: count() }).from(businesses);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        title="Companies"
        sub={`${total} compan${total === 1 ? "y" : "ies"} use OnePayroll.`}
        action={<ButtonLink href="/admin/companies/new">New company</ButtonLink>}
      />
      <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_160px_160px_auto]">
        <Input name="q" defaultValue={q} placeholder="Search name, TPIN or email" aria-label="Search" />
        <Select name="status" defaultValue={status} aria-label="Status">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Paused</option>
        </Select>
        <Select name="plan" defaultValue={plan} aria-label="Plan">
          <option value="">Any plan</option>
          {Object.entries(PLANS).map(([id, p]) => (
            <option key={id} value={id}>
              {p.name}
            </option>
          ))}
        </Select>
        <button className={buttonClass("dark")}>Search</button>
      </form>
      {rows.length ? (
        <Card className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Workers</th>
                <th className="px-4 py-3">People</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ b, workers: n, people, owner }) => {
                const l = limitsFor(b);
                const trialOver = b.plan === "trial" && b.trialEndsAt && b.trialEndsAt < today;
                return (
                  <tr key={b.id} className="hover:bg-white/40">
                    <td className="px-4 py-3">
                      <Link href={`/admin/companies/${b.id}`} className="font-bold hover:underline">
                        {b.name}
                      </Link>
                      <div className="text-xs text-muted">{owner ?? "No owner yet"}</div>
                    </td>
                    <td className="px-4 py-3">
                      {PLANS[b.plan as PlanId]?.name ?? b.plan}
                      {b.plan === "trial" && b.trialEndsAt && <div className="text-xs text-muted">to {b.trialEndsAt}</div>}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {n}
                      {l.maxWorkers !== null && <span className="text-muted"> / {l.maxWorkers}</span>}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{people}</td>
                    <td className="px-4 py-3">
                      {trialOver ? (
                        <Badge tone="warn">Trial ended</Badge>
                      ) : (
                        <Badge tone={STATUS_TONE[b.status]}>{b.status === "active" ? "Active" : "Paused"}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{ago(b.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <Empty title={q || status || plan ? "No company matches that" : "No companies yet"}>
          {!q && <Link href="/admin/companies/new" className="font-bold underline">Create the first one</Link>}
        </Empty>
      )}
    </>
  );
}
