import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, memberships, users } from "@/db/schema";
import { AccessChoice } from "@/components/access-choice";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/accounts";
import { longDate } from "@/lib/format";
import { limitsFor, PLANS, type PlanId } from "@/lib/plans";
import { PASSWORD_HINT } from "@/lib/security/password";
import { AutomationFields } from "@/components/automation-fields";
import { requireBusiness } from "@/lib/auth";
import { channelSetup } from "@/lib/delivery";
import { changePassword, changePin, invitePerson, removePerson, resetTeamPassword, saveAutomation, saveBusiness, saveSupportAccess, signOutOthers } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { business: b, membership, user } = await requireBusiness();
  const team = await db
    .select({ user: users, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.businessId, b.id))
    .orderBy(asc(memberships.createdAt));
  const limits = limitsFor(b);
  const plan = PLANS[b.plan as PlanId] ?? PLANS.trial;
  const log = await db
    .select({ a: auditLog, who: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .where(eq(auditLog.businessId, b.id))
    .orderBy(desc(auditLog.at))
    .limit(15);

  return (
    <>
      <PageHeader title="Settings" sub="Your business details appear on payslips and returns." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card title="Business">
          <ActionForm action={saveBusiness} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Business name" className="sm:col-span-2">
                <Input name="name" defaultValue={b.name} required />
              </Field>
              <Field label="ZRA TPIN">
                <Input name="tpin" defaultValue={b.tpin ?? ""} />
              </Field>
              <Field label="NAPSA employer number">
                <Input name="napsa" defaultValue={b.napsaEmployerNo ?? ""} />
              </Field>
              <Field label="NHIMA employer number">
                <Input name="nhima" defaultValue={b.nhimaEmployerNo ?? ""} />
              </Field>
              <Field label="Phone">
                <Input name="phone" defaultValue={b.phone ?? ""} type="tel" />
              </Field>
              <Field label="Email">
                <Input name="email" defaultValue={b.email ?? ""} type="email" />
              </Field>
              <Field label="Address">
                <Input name="address" defaultValue={b.address ?? ""} />
              </Field>
            </div>
            <h3 className="pt-2 font-bold">Payroll rules</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Monthly pay day">
                <Input name="payDay" type="number" min={1} max={31} defaultValue={b.payDay} />
              </Field>
              <Field label="NHIMA is worked out on">
                <Select name="nhimaOn" defaultValue={b.nhimaOn}>
                  <option value="gross">Gross pay</option>
                  <option value="basic">Basic pay</option>
                </Select>
              </Field>
              <Field label="Joiners and leavers paid by">
                <Select name="proRataBasis" defaultValue={b.proRataBasis}>
                  <option value="calendar">Calendar days</option>
                  <option value="working">Working days (Mon to Fri)</option>
                </Select>
              </Field>
              <Field label="Workers' Compensation rate (%)" hint="From your assessment. Leave at 0 to skip.">
                <Input name="workersComp" inputMode="decimal" defaultValue={b.workersCompBp / 100} />
              </Field>
            </div>
            <h3 className="pt-2 font-bold">Where wages are paid from</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Funding account">
                <Select name="fundingMethod" defaultValue={b.fundingMethod ?? ""}>
                  <option value="">Not set</option>
                  <option value="airtel">Airtel Money business wallet</option>
                  <option value="mtn">MTN MoMo business wallet</option>
                  <option value="zamtel">Zamtel Money business wallet</option>
                  <option value="bank">Bank account</option>
                </Select>
              </Field>
              <Field label="Wallet or account number">
                <Input name="fundingAccount" defaultValue={b.fundingAccount ?? ""} />
              </Field>
            </div>
            <SubmitButton>Save settings</SubmitButton>
          </ActionForm>
        </Card>
        <div className="space-y-4">
          <Card title="Send automatically">
            <ActionForm action={saveAutomation} className="space-y-3">
              <AutomationFields b={b} setup={channelSetup()} />
              <SubmitButton className="w-full">Save</SubmitButton>
            </ActionForm>
          </Card>
          <Card title="Your plan">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-extrabold">{plan.name}</div>
                <div className="text-xs text-muted">
                  {limits.maxWorkers === null ? "No worker limit" : `Up to ${limits.maxWorkers} workers`} ·{" "}
                  {limits.maxUsers === null ? "any number of users" : `${limits.maxUsers} user${limits.maxUsers === 1 ? "" : "s"}`}
                </div>
              </div>
              {b.plan === "trial" && b.trialEndsAt && <Badge tone="sun">Trial ends {longDate(b.trialEndsAt)}</Badge>}
            </div>
            <p className="mt-2 text-xs text-muted">To change your plan, contact One Digital.</p>
          </Card>
          <Card title="Team">
            <ul className="divide-y divide-line text-sm">
              {team.map((t) => (
                <li key={t.user.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold">
                      {t.user.name}
                      {t.user.id === user.id && " (you)"}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {t.user.email}
                      {(t.user.mustSetPassword || t.user.mustChangePassword) && " · invited, not signed in yet"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={t.role === "owner" ? "good" : "neutral"}>{ROLE_LABEL[t.role]}</Badge>
                    {membership.role === "owner" && t.user.id !== user.id && (
                      <form action={removePerson.bind(null, t.user.id)}>
                        <button className="text-xs font-bold text-danger underline">Remove</button>
                      </form>
                    )}
                  </div>
                  {membership.role === "owner" && t.user.id !== user.id && (
                    <ActionForm action={resetTeamPassword.bind(null, t.user.id)} className="w-full">
                      <button className="text-xs font-bold text-brand-dark underline">Forgot their password? Make a new temporary one</button>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
            {membership.role === "owner" && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-bold text-brand-dark">+ Add someone</summary>
                <ActionForm action={invitePerson} className="mt-3 space-y-3">
                  <Field label="Name">
                    <Input name="name" required />
                  </Field>
                  <Field label="Email" hint="This is their login name.">
                    <Input name="email" type="email" required />
                  </Field>
                  <Field label="Phone" hint="For sending their login on WhatsApp or SMS.">
                    <Input name="phone" type="tel" placeholder="097 123 4567" />
                  </Field>
                  <Field label="What they can do">
                    <Select name="role" defaultValue="admin">
                      <option value="admin">Payroll officer: run and approve payroll</option>
                      <option value="viewer">View only: see reports and payslips</option>
                      <option value="owner">Owner: everything, including the team</option>
                    </Select>
                  </Field>
                  <AccessChoice />
                  <SubmitButton className="w-full" pendingText="Adding…">
                    Add and make their login
                  </SubmitButton>
                </ActionForm>
              </details>
            )}
          </Card>
          {membership.role === "owner" && (
            <Card title="Help from One Digital">
              <ActionForm action={saveSupportAccess} className="space-y-3">
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" name="supportAccess" defaultChecked={b.supportAccess} className="mt-0.5 h-5 w-5 accent-brand" />
                  <span>
                    Let One Digital support view my account to help me
                    <span className="block text-xs text-muted">They can look but not change anything. Every visit shows in your activity log.</span>
                  </span>
                </label>
                <SubmitButton variant="ghost" className="w-full">
                  Save
                </SubmitButton>
              </ActionForm>
              <Link href="/app/help" className="mt-3 block text-sm font-bold text-brand-dark underline">
                Report a problem or ask a question →
              </Link>
            </Card>
          )}
          <Card title="Approval PIN">
            <ActionForm action={changePin} className="space-y-3">
              {membership.approvalPinHash ? (
                <Field label="Current PIN">
                  <Input name="current" type="password" inputMode="numeric" required />
                </Field>
              ) : (
                <p className="rounded-xl bg-sun/25 p-3 text-xs">Choose a PIN. You need it to approve payroll.</p>
              )}
              <Field label="New PIN">
                <Input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" required />
              </Field>
              <SubmitButton variant="ghost" className="w-full">
                {membership.approvalPinHash ? "Change PIN" : "Set PIN"}
              </SubmitButton>
            </ActionForm>
          </Card>
          <Card title="Password and devices">
            <ActionForm action={changePassword} className="space-y-3">
              <Field label="Current password">
                <Input name="current" type="password" autoComplete="current-password" required />
              </Field>
              <Field label="New password" hint={PASSWORD_HINT}>
                <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
              </Field>
              <SubmitButton variant="ghost" className="w-full">
                Change password
              </SubmitButton>
            </ActionForm>
            <ActionForm action={signOutOthers} className="mt-3">
              <SubmitButton variant="ghost" className="w-full" pendingText="Signing out…">
                Sign out on every other device
              </SubmitButton>
            </ActionForm>
          </Card>
          <Card title="Activity">
            <ul className="space-y-2 text-xs">
              {log.map(({ a, who }) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>
                    <strong>{who ?? "System"}</strong> {a.action.replace(/_/g, " ")} {a.entity.replace(/_/g, " ")}
                  </span>
                  <span className="shrink-0 text-muted">{a.at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
