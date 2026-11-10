import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { getPlatformSettings } from "@/lib/platform";
import { TRIAL_DAYS } from "@/lib/plans";
import { PASSWORD_HINT } from "@/lib/security/password";
import { signup } from "../actions";

export const metadata = { title: "Create your account" };

export default async function SignupPage() {
  if (!(await getPlatformSettings()).publicSignup)
    return (
      <>
        <h1 className="text-2xl font-extrabold">Get OnePayroll</h1>
        <p className="mt-2 text-sm text-muted">
          Accounts are set up by One Digital. Call or WhatsApp us and we will have your business running the same day. You will get your
          login details by email.
        </p>
        <Link href="/login" className="mt-5 inline-block font-bold text-brand-dark underline">
          Already have an account? Log in
        </Link>
      </>
    );
  return (
    <>
      <h1 className="text-2xl font-extrabold">Start your free trial</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Free for {TRIAL_DAYS} days. No card needed.</p>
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
        <Field label="Password" hint={PASSWORD_HINT}>
          <Input name="password" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <SubmitButton className="w-full" pendingText="Creating…">
          Create account
        </SubmitButton>
        <p className="text-xs text-muted">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="underline">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>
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

// Reads platform settings from the database on every visit (and lets the image build without one).
export const dynamic = "force-dynamic";
