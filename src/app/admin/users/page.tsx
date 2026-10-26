import { and, asc, desc, eq, gt, ilike, ne, or, sql, type SQL } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { buttonClass, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { addStaff } from "../actions";
import { ago } from "../format";
import { UserBadges } from "./badges";

export const metadata = { title: "People" };

export default async function People({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const { user: me } = await requireStaff();
  const { q = "", show = "" } = await searchParams;
  const where: SQL[] = [];
  if (q.trim()) where.push(or(ilike(users.name, `%${q.trim()}%`), ilike(users.email, `%${q.trim()}%`), ilike(users.phone, `%${q.trim()}%`))!);
  if (show === "staff") where.push(ne(users.platformRole, "none"));
  if (show === "locked") where.push(gt(users.lockedUntil, new Date()));
  if (show === "invited") where.push(eq(users.mustSetPassword, true));
  if (show === "off") where.push(eq(users.disabled, true));
  const rows = await db
    .select({
      u: users,
      companies: sql<string | null>`(select string_agg(b.name, ', ' order by b.name) from memberships m join businesses b on b.id = m.business_id where m.user_id = ${users.id})`,
    })
    .from(users)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(users.platformRole), asc(users.name))
    .limit(300);

  return (
    <>
      <PageHeader title="People" sub="Everyone who can log in: customers' owners and payroll officers, and One Digital staff." />
      <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_200px_auto]">
        <Input name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search" />
        <Select name="show" defaultValue={show} aria-label="Show">
          <option value="">Everyone</option>
          <option value="staff">One Digital staff</option>
          <option value="invited">Yet to set a password</option>
          <option value="locked">Locked out</option>
          <option value="off">Switched off</option>
        </Select>
        <button className={buttonClass("dark")}>Search</button>
      </form>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[600px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3">Person</th>
                <th className="px-4 py-3">Companies</th>
                <th className="px-4 py-3">Last login</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ u, companies }) => (
                <tr key={u.id} className="hover:bg-white/40">
                  <td className="px-4 py-3">
                    <Link href={`/admin/users/${u.id}`} className="font-bold hover:underline">
                      {u.name}
                    </Link>{" "}
                    <UserBadges u={u} />
                    <div className="text-xs text-muted">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-muted">{companies ?? "None"}</td>
                  <td className="px-4 py-3 text-muted">{ago(u.lastLoginAt)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-muted">
                    Nobody matches that.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <Card title="Add One Digital staff">
          {me.platformRole === "superadmin" ? (
            <ActionForm action={addStaff} className="space-y-3">
              <p className="text-sm text-muted">Staff can open this admin panel. They must set up two-step verification at first login.</p>
              <Field label="Name">
                <Input name="name" required />
              </Field>
              <Field label="Email">
                <Input name="email" type="email" required />
              </Field>
              <Field label="Phone">
                <Input name="phone" type="tel" />
              </Field>
              <Field label="Access" hint="Support manages companies and people. Superadmin can also change staff and platform settings.">
                <Select name="platformRole" defaultValue="support">
                  <option value="support">Support</option>
                  <option value="superadmin">Superadmin</option>
                </Select>
              </Field>
              <SubmitButton>Add and send invitation</SubmitButton>
            </ActionForm>
          ) : (
            <p className="text-sm text-muted">Ask a superadmin to add staff.</p>
          )}
        </Card>
      </div>
    </>
  );
}
