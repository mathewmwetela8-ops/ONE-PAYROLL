import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, Input, PageHeader, Select } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { channelSetup } from "@/lib/delivery";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";
import { createCompanyAction } from "../../actions";

export const metadata = { title: "New company" };

export default async function NewCompany() {
  await requireStaff();
  const setup = channelSetup();
  return (
    <>
      <PageHeader title="New company" sub="For a customer who has bought OnePayroll. The owner gets a link to set their own password." />
      <Card className="max-w-3xl">
        <ActionForm action={createCompanyAction} className="space-y-5">
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 font-bold">Company</legend>
            <Field label="Company name" className="sm:col-span-2">
              <Input name="name" required minLength={2} />
            </Field>
            <Field label="ZRA TPIN" hint="Optional. The owner can add it later.">
              <Input name="tpin" inputMode="numeric" />
            </Field>
            <Field label="Company phone">
              <Input name="phone" type="tel" />
            </Field>
            <Field label="Company email" className="sm:col-span-2">
              <Input name="companyEmail" type="email" />
            </Field>
          </fieldset>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 font-bold">Plan</legend>
            <Field label="Plan">
              <Select name="plan" defaultValue="trial">
                {Object.entries(PLANS).map(([id, p]) => (
                  <option key={id} value={id}>
                    {p.name}
                    {p.price ? ` · K${p.price}/month` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Trial length (days)" hint="Only used on the free trial.">
              <Input name="trialDays" type="number" min={1} max={365} defaultValue={TRIAL_DAYS} />
            </Field>
            <Field label="Worker limit" hint="Leave empty to use the plan's limit.">
              <Input name="maxWorkers" type="number" min={1} />
            </Field>
            <Field label="User limit" hint="Leave empty to use the plan's limit.">
              <Input name="maxUsers" type="number" min={1} />
            </Field>
          </fieldset>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 font-bold">Owner&apos;s login</legend>
            <Field label="Owner's full name">
              <Input name="ownerName" required minLength={2} autoComplete="off" />
            </Field>
            <Field label="Owner's email" hint="This is their username.">
              <Input name="ownerEmail" type="email" required autoComplete="off" />
            </Field>
            <Field label="Owner's phone" hint="For the login link by SMS, e.g. 0971234567.">
              <Input name="ownerPhone" type="tel" />
            </Field>
            <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
              <input type="checkbox" name="sms" defaultChecked={setup.sms.ready} className="h-5 w-5 accent-brand" />
              Also send the link by SMS
            </label>
          </fieldset>
          <Field label="Notes for One Digital" hint="Only staff see this: invoice number, sales contact, anything useful.">
            <textarea name="adminNotes" rows={3} className="block w-full rounded-xl border border-line bg-white p-3 text-base outline-none focus:border-brand" />
          </Field>
          {!setup.email.ready && (
            <p className="rounded-xl bg-sun/30 px-3 py-2 text-sm">
              Email isn&apos;t set up on this server yet, so you&apos;ll get the owner&apos;s one-time link to share yourself.
            </p>
          )}
          <SubmitButton pendingText="Creating…">Create company and send login</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
