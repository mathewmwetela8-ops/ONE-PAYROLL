import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { signup } from "../actions";

export const metadata = { title: "Create your account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold">Start for free</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Payroll for your business in minutes. No card needed.</p>
      <ActionForm action={signup} className="space-y-4">
        <Field label="Your name">
          <Input name="name" autoComplete="name" required />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Phone" hint="Optional. For payroll reminders.">
          <Input name="phone" type="tel" inputMode="tel" placeholder="097 123 4567" />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        <SubmitButton className="w-full" pendingText="Creating…">
          Create account
        </SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-brand-dark underline">
          Log in
        </Link>
      </p>
    </>
  );
}
