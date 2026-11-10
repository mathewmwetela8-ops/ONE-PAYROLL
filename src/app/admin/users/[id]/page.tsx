import { desc, eq, gt, and } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { adminAudit, businesses, memberships, sessions, users } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, PageHeader, Select } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/accounts";
import { requireStaff } from "@/lib/auth";
import { newTempPassword, resetUserTotp, sendUserLink, setStaffRole, setUserDisabled, signOutUser, unlockUser } from "../../actions";
import { actionLabel, ago, when } from "../../format";
import { UserBadges } from "../badges";

export const metadata = { title: "Person" };

export default async function Person({ params }: { params: Promise<{ id: string }> }) {
  const { user: me } = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) notFound();
  const [companies, devices, log] = await Promise.all([
    db
      .select({ id: businesses.id, name: businesses.name, role: memberships.role })
      .from(memberships)
      .innerJoin(businesses, eq(businesses.id, memberships.businessId))
      .where(eq(memberships.userId, id)),
    db
      .select({ ip: sessions.ip, ua: sessions.userAgent, seen: sessions.lastSeenAt, at: sessions.createdAt })
      .from(sessions)
      .where(and(eq(sessions.userId, id), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.lastSeenAt)),
    db
      .select({ a: adminAudit, actor: users.name })
      .from(adminAudit)
      .leftJoin(users, eq(users.id, adminAudit.actorId))
      .where(eq(adminAudit.targetUserId, id))
      .orderBy(desc(adminAudit.at))
      .limit(10),
  ]);
  const locked = u.lockedUntil && u.lockedUntil > new Date();
  const superadmin = me.platformRole === "superadmin";
  const small = "min-h-10 w-full";

  return (
    <>
      <PageHeader
        title={u.name}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            {u.email}
            {u.phone && ` · ${u.phone}`} <UserBadges u={u} />
          </span>
        }
        action={<Link href="/admin/users" className="text-sm font-bold text-brand-dark">All people</Link>}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card title="Companies">
            {companies.length ? (
              <ul className="divide-y divide-line text-sm">
                {companies.map((c) => (
                  <li key={c.id} className="flex justify-between py-2">
                    <Link href={`/admin/companies/${c.id}`} className="font-bold hover:underline">
                      {c.name}
                    </Link>
                    <span className="text-muted">{ROLE_LABEL[c.role]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Not part of any company.</p>
            )}
          </Card>
          <Card title="Signed in on">
            {devices.length ? (
              <ul className="divide-y divide-line text-sm">
                {devices.map((d, i) => (
                  <li key={i} className="py-2">
                    <div className="truncate font-semibold">{d.ua ?? "Unknown device"}</div>
                    <div className="text-xs text-muted">
                      {d.ip ?? "unknown address"} · since {when(d.at)} · active {ago(d.seen)}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Not signed in anywhere.</p>
            )}
          </Card>
          <Card title="Account">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted">Created</dt>
              <dd>{when(u.createdAt)}</dd>
              <dt className="text-muted">Last login</dt>
              <dd>{u.lastLoginAt ? when(u.lastLoginAt) : "Never"}</dd>
              <dt className="text-muted">Password changed</dt>
              <dd>{u.passwordChangedAt ? when(u.passwordChangedAt) : u.mustSetPassword ? "Not set yet" : "Not recorded"}</dd>
              <dt className="text-muted">Wrong passwords in a row</dt>
              <dd>{u.failedLogins}</dd>
              <dt className="text-muted">Two-step verification</dt>
              <dd>{u.totpEnabled ? "On" : "Off"}</dd>
            </dl>
          </Card>
          <Card title="History">
            {log.length ? (
              <ul className="space-y-2 text-sm">
                {log.map(({ a, actor }) => (
                  <li key={a.id}>
                    <b>{actionLabel(a.action)}</b>
                    <span className="text-xs text-muted">
                      {" "}
                      · {actor ?? "System"} · {when(a.at)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No admin changes yet.</p>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Help them log in">
            <div className="space-y-3">
              <ActionForm action={sendUserLink.bind(null, id)}>
                <SubmitButton className={small} pendingText="Sending…">
                  {u.mustSetPassword ? "Send the invitation again" : "Send a password reset link"}
                </SubmitButton>
              </ActionForm>
              {u.platformRole === "none" && (
                <ActionForm action={newTempPassword.bind(null, id)}>
                  <SubmitButton variant="sun" className={small} pendingText="Making…">
                    Make a new temporary password
                  </SubmitButton>
                </ActionForm>
              )}
              {locked && (
                <ActionForm action={unlockUser.bind(null, id)}>
                  <SubmitButton variant="dark" className={small}>
                    Unlock login
                  </SubmitButton>
                </ActionForm>
              )}
              <ActionForm action={signOutUser.bind(null, id)}>
                <SubmitButton variant="ghost" className={small}>
                  Sign out on every device
                </SubmitButton>
              </ActionForm>
              {superadmin && u.totpEnabled && (
                <ActionForm action={resetUserTotp.bind(null, id)}>
                  <SubmitButton variant="ghost" className={small}>
                    Reset two-step verification
                  </SubmitButton>
                </ActionForm>
              )}
              {u.id !== me.id && (
                <ActionForm action={setUserDisabled.bind(null, id, !u.disabled)}>
                  <SubmitButton variant={u.disabled ? "primary" : "danger"} className={small}>
                    {u.disabled ? "Switch back on" : "Switch off this login"}
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
          </Card>
          {superadmin && (
            <Card title="One Digital access">
              <ActionForm action={setStaffRole.bind(null, id)} className="space-y-3">
                <Field label="Admin panel access">
                  <Select name="platformRole" defaultValue={u.platformRole}>
                    <option value="none">None (customer)</option>
                    <option value="support">Support</option>
                    <option value="superadmin">Superadmin</option>
                  </Select>
                </Field>
                <SubmitButton variant="dark">Save access</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
