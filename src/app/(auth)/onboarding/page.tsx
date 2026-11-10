import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { createBusiness } from "../actions";

export const metadata = { title: "Set up your business" };

export default async function OnboardingPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.user.mustChangePassword) redirect("/welcome");
  return (
    <>
      <h1 className="text-2xl font-extrabold">Set up your business</h1>
      <p className="mb-5 mt-1 text-sm text-muted">
        You can add the ZRA, NAPSA and NHIMA numbers later if you don&apos;t have them to hand.
      </p>
      <ActionForm action={createBusiness} className="space-y-4">
        <Field label="Business name">
          <Input name="name" required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="ZRA TPIN">
            <Input name="tpin" inputMode="numeric" />
          </Field>
          <Field label="Business phone">
            <Input name="phone" type="tel" />
          </Field>
          <Field label="NAPSA employer no.">
            <Input name="napsa" />
          </Field>
          <Field label="NHIMA employer no.">
            <Input name="nhima" />
          </Field>
        </div>
        <Field label="Monthly pay day" hint="Day of the month you pay salaried staff.">
          <Input name="payDay" type="number" min={1} max={31} defaultValue={25} required />
        </Field>
        <Field label="Approval PIN" hint="4 to 6 digits. You'll enter it to approve each payroll.">
          <Input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" required />
        </Field>
        <SubmitButton className="w-full">Continue</SubmitButton>
      </ActionForm>
    </>
  );
}
