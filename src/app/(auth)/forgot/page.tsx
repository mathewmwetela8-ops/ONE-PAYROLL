import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { requestReset } from "../actions";

export const metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold">Reset your password</h1>
      <p className="mb-5 mt-1 text-sm text-muted">We will email you a link to choose a new one.</p>
      <ActionForm action={requestReset} className="space-y-4">
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <SubmitButton className="w-full" pendingText="Sending…">
          Send reset link
        </SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-sm">
        <Link href="/login" className="font-bold text-brand-dark underline">
          Back to log in
        </Link>
      </p>
    </>
  );
}
