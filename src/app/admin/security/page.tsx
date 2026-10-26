import { and, desc, eq, gt, ilike, ne, or, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { adminAudit, businesses, sessions, users } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { buttonClass, Card, Input, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { unlockUser } from "../actions";
import { actionLabel, ago, when } from "../format";

export const metadata = { title: "Security" };

export default async function Security({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaff();
  const { q = "" } = await searchParams;
  const now = new Date();
  const like = `%${q.trim()}%`;
  const [locked, staffNoTotp, live, log] = await Promise.all([
    db.select().from(users).where(gt(users.lockedUntil, now)),
    db.select().from(users).where(and(ne(users.platformRole, "none"), eq(users.totpEnabled, false))),
    db
      .select({
        all: sql<number>`count(*)`.mapWith(Number),
        staff: sql<number>`count(*) filter (where ${users.platformRole} <> 'none')`.mapWith(Number),
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(gt(sessions.expiresAt, now)),
    db
      .select({ a: adminAudit, actor: users.name, company: businesses.name })
      .from(adminAudit)
      .leftJoin(users, eq(users.id, adminAudit.actorId))
      .leftJoin(businesses, eq(businesses.id, adminAudit.businessId))
      .where(q.trim() ? or(ilike(adminAudit.action, like), ilike(users.name, like), ilike(businesses.name, like)) : undefined)
      .orderBy(desc(adminAudit.at))
      .limit(100),
  ]);

  return (
    <>
      <PageHeader title="Security" sub="Who is locked out, who is signed in, and every change made from this admin panel." />
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card title="Signed in now">
          <p className="text-3xl font-extrabold">{live[0].all}</p>
          <p className="text-sm text-muted">sessions, {live[0].staff} of them One Digital staff</p>
        </Card>
        <Card title="Locked out">
          {locked.length ? (
            <ul className="space-y-2 text-sm">
              {locked.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-2">
                  <Link href={`/admin/users/${u.id}`} className="truncate font-semibold hover:underline">
                    {u.email}
                  </Link>
                  <ActionForm action={unlockUser.bind(null, u.id)}>
                    <SubmitButton variant="ghost" className="min-h-8 px-2 text-xs">
                      Unlock
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nobody. Logins lock for 15 minutes after 5 wrong passwords.</p>
          )}
        </Card>
        <Card title="Staff without two-step">
          {staffNoTotp.length ? (
            <ul className="space-y-1 text-sm">
              {staffNoTotp.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/users/${u.id}`} className="font-semibold hover:underline">
                    {u.email}
                  </Link>{" "}
                  <span className="text-muted">can&apos;t open admin until they set it up</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Every staff login uses an authenticator app.</p>
          )}
        </Card>
      </div>
      <Card title="Admin activity">
        <form className="mb-3 flex gap-2">
          <Input name="q" defaultValue={q} placeholder="Filter by action, person or company" aria-label="Filter" />
          <button className={buttonClass("dark")}>Filter</button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="py-2 pr-3">When</th>
                <th className="py-2 pr-3">What</th>
                <th className="py-2 pr-3">By</th>
                <th className="py-2 pr-3">Company</th>
                <th className="py-2">From</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {log.map(({ a, actor, company }) => (
                <tr key={a.id}>
                  <td className="py-2 pr-3 whitespace-nowrap text-muted" title={ago(a.at)}>
                    {when(a.at)}
                  </td>
                  <td className="py-2 pr-3 font-semibold">{actionLabel(a.action)}</td>
                  <td className="py-2 pr-3">{actor ?? "System"}</td>
                  <td className="py-2 pr-3">{company ?? ""}</td>
                  <td className="py-2 font-mono text-xs text-muted">{a.ip ?? ""}</td>
                </tr>
              ))}
              {!log.length && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    Nothing recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
