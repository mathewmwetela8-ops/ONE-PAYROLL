import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { login } from "../actions";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold">Welcome back</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Log in to run your payroll.</p>
      <ActionForm action={login} className="space-y-4">
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="w-full" pendingText="Logging in…">
          Log in
        </SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-sm">
        New to OnePayroll?{" "}
        <Link href="/signup" className="font-bold text-brand-dark underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
