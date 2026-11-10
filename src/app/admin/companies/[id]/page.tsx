import { and, asc, count, desc, eq, max } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { adminAudit, businesses, memberships, payRuns, users, workers } from "@/db/schema";
import { AccessChoice } from "@/components/access-choice";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, buttonClass, Card, Field, Input, PageHeader, Select, Stat } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/accounts";
import { requireStaff } from "@/lib/auth";
import { FEATURES, hasFeature } from "@/lib/features";
import { limitsFor, PLANS } from "@/lib/plans";
import { addCompanyUser, openSupportView, changeCompanyRole, removeCompanyUser, setCompanyStatus, updateCompany } from "../../actions";
import { actionLabel, ago, STATUS_TONE } from "../../format";

export const metadata = { title: "Company" };

const textarea = "block w-full rounded-xl border border-line bg-white p-3 text-base outline-none focus:border-brand";

export default async function Company({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; sent?: string; link?: string; noaccess?: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [b] = await db.select().from(businesses).where(eq(businesses.id, id));
  if (!b) notFound();
  const [people, [w], [runs], log] = await Promise.all([
    db
      .select({ u: users, role: memberships.role })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.businessId, id))
      .orderBy(asc(memberships.createdAt)),
    db.select({ n: count() }).from(workers).where(and(eq(workers.businessId, id), eq(workers.active, true))),
    db.select({ n: count(), last: max(payRuns.payDate) }).from(payRuns).where(eq(payRuns.businessId, id)),
    db
      .select({ a: adminAudit, actor: users.name })
      .from(adminAudit)
      .leftJoin(users, eq(users.id, adminAudit.actorId))
      .where(eq(adminAudit.businessId, id))
      .orderBy(desc(adminAudit.at))
      .limit(10),
  ]);
  const l = limitsFor(b);

  return (
    <>
      <PageHeader
        title={b.name}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[b.status]}>{b.status === "active" ? "Active" : "Paused"}</Badge>
            <span>{PLANS[b.plan].name}</span>
            <span>· joined {ago(b.createdAt)}</span>
          </span>
        }
        action={
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/admin/support?company=${id}`} className="text-sm font-bold text-brand-dark">
              Support tickets
            </Link>
            {b.supportAccess ? (
              <form action={openSupportView.bind(null, id)}>
                <button className={buttonClass("dark", "min-h-9 px-3 text-xs")}>Open their account (view only)</button>
              </form>
            ) : (
              <span className="text-xs text-muted">The owner has switched support viewing off</span>
            )}
          </div>
        }
      />
      {sp.noaccess && (
        <p className="mb-4 rounded-2xl bg-sun/30 px-4 py-3 text-sm font-semibold">
          The owner has switched off support viewing in their settings. Ask them to switch it on, or to share their screen.
        </p>
      )}
      {sp.created && (
        <div role="status" className="mb-4 rounded-2xl bg-brand/15 px-4 py-3 text-sm">
          <p className="font-bold">Company created. {sp.sent}.</p>
          {sp.link && (
            <div className="mt-2">
              <p>Nothing could be sent yet, so give the owner this one-time link. It works once and lasts 72 hours.</p>
              <Input readOnly value={sp.link} className="mt-2 font-mono text-sm" aria-label="One-time login link" />
            </div>
          )}
        </div>
      )}
      {b.status === "suspended" && (
        <p className="mb-4 rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">
          Paused: {b.suspendedReason}. Its people can&apos;t open payroll until you switch it back on.
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Workers" value={w.n} sub={l.maxWorkers === null ? "No limit" : `Limit ${l.maxWorkers}`} />
        <Stat label="People" value={people.length} sub={l.maxUsers === null ? "No limit" : `Limit ${l.maxUsers}`} />
        <Stat label="Pay runs" value={runs.n} sub={runs.last ? `Last paid ${runs.last}` : "None yet"} />
        <Stat label="TPIN" value={b.tpin ?? "Not set"} sub={b.email ?? b.phone ?? undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card title="Plan and limits">
            <ActionForm action={updateCompany.bind(null, id)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Company name" className="sm:col-span-2">
                  <Input name="name" defaultValue={b.name} required />
                </Field>
                <Field label="Plan">
                  <Select name="plan" defaultValue={b.plan}>
                    {Object.entries(PLANS).map(([pid, p]) => (
                      <option key={pid} value={pid}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Trial ends" hint="Only applies on the free trial.">
                  <Input name="trialEndsAt" type="date" defaultValue={b.trialEndsAt ?? ""} />
                </Field>
                <Field label="Worker limit" hint={`Empty uses the plan's (${PLANS[b.plan].maxWorkers ?? "none"}).`}>
                  <Input name="maxWorkers" type="number" min={1} defaultValue={b.maxWorkers ?? ""} />
                </Field>
                <Field label="User limit" hint={`Empty uses the plan's (${PLANS[b.plan].maxUsers ?? "none"}).`}>
                  <Input name="maxUsers" type="number" min={1} defaultValue={b.maxUsers ?? ""} />
                </Field>
              </div>
              <div>
                <h3 className="mb-2 font-bold">Features</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {FEATURES.map((f) => (
                    <label key={f.id} className="flex gap-2 rounded-xl bg-white/60 p-3 text-sm">
                      <input type="checkbox" name={`f:${f.id}`} defaultChecked={hasFeature(b, f.id)} className="mt-0.5 h-5 w-5 shrink-0 accent-brand" />
                      <span>
                        <b>{f.label}</b>
                        <span className="block text-xs text-muted">{f.about}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <Field label="Notes for One Digital">
                <textarea name="adminNotes" rows={3} defaultValue={b.adminNotes ?? ""} className={textarea} />
              </Field>
              <SubmitButton>Save</SubmitButton>
            </ActionForm>
          </Card>
          <Card title="People">
            <ul className="divide-y divide-line">
              {people.map(({ u, role }) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <Link href={`/admin/users/${u.id}`} className="font-bold hover:underline">
                      {u.name}
                    </Link>
                    <div className="text-xs text-muted">
                      {u.email} · {u.mustSetPassword ? "hasn't set a password yet" : `last in ${ago(u.lastLoginAt)}`}
                      {u.disabled && " · switched off"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ActionForm action={changeCompanyRole.bind(null, id, u.id)} className="flex items-center gap-2">
                      <Select name="role" defaultValue={role} aria-label={`Role for ${u.name}`} className="min-h-9 text-sm">
                        {Object.entries(ROLE_LABEL).map(([r, label]) => (
                          <option key={r} value={r}>
                            {label}
                          </option>
                        ))}
                      </Select>
                      <SubmitButton variant="ghost" className="min-h-9 px-3 text-xs">
                        Change
                      </SubmitButton>
                    </ActionForm>
                    <form action={removeCompanyUser.bind(null, id, u.id)}>
                      <button className={buttonClass("danger", "min-h-9 px-3 text-xs")}>Remove</button>
                    </form>
                  </div>
                </li>
              ))}
              {!people.length && <li className="py-3 text-sm text-muted">Nobody yet. Add the owner below.</li>}
            </ul>
            <details className="mt-3 rounded-2xl bg-white/50 p-3">
              <summary className="cursor-pointer font-bold">Add a person</summary>
              <ActionForm action={addCompanyUser.bind(null, id)} className="mt-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Full name">
                    <Input name="name" required autoComplete="off" />
                  </Field>
                  <Field label="Email">
                    <Input name="email" type="email" required autoComplete="off" />
                  </Field>
                  <Field label="Phone">
                    <Input name="phone" type="tel" />
                  </Field>
                  <Field label="Role">
                    <Select name="role" defaultValue={people.length ? "admin" : "owner"}>
                      {Object.entries(ROLE_LABEL).map(([r, label]) => (
                        <option key={r} value={r}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <AccessChoice />
                <SubmitButton pendingText="Adding…">Add and make login</SubmitButton>
              </ActionForm>
            </details>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title={b.status === "active" ? "Pause this company" : "Switch back on"}>
            {b.status === "active" ? (
              <ActionForm action={setCompanyStatus.bind(null, id, "suspended")} className="space-y-3">
                <p className="text-sm text-muted">Use for unpaid subscriptions or a security worry. Data is kept; people see your reason.</p>
                <Field label="Reason">
                  <Input name="reason" placeholder="e.g. Subscription unpaid since 1 March" />
                </Field>
                <SubmitButton variant="danger">Pause company</SubmitButton>
              </ActionForm>
            ) : (
              <ActionForm action={setCompanyStatus.bind(null, id, "active")}>
                <SubmitButton>Switch back on</SubmitButton>
              </ActionForm>
            )}
          </Card>
          <Card title="Activity">
            {log.length ? (
              <ul className="space-y-2 text-sm">
                {log.map(({ a, actor }) => (
                  <li key={a.id}>
                    <b>{actionLabel(a.action)}</b>
                    <div className="text-xs text-muted">
                      {actor ?? "System"} · {ago(a.at)}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No admin changes yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
