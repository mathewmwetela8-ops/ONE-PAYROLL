import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { AutomationFields } from "@/components/automation-fields";
import { requireBusiness } from "@/lib/auth";
import { channelSetup } from "@/lib/delivery";
import { changePin, saveAutomation, saveBusiness } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { business: b } = await requireBusiness();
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
          <Card title="Approval PIN">
            <ActionForm action={changePin} className="space-y-3">
              <Field label="Current PIN">
                <Input name="current" type="password" inputMode="numeric" required />
              </Field>
              <Field label="New PIN">
                <Input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" required />
              </Field>
              <SubmitButton variant="ghost" className="w-full">
                Change PIN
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
