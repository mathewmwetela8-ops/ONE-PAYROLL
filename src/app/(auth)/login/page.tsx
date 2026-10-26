import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { login } from "../actions";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; set?: string }> }) {
  const q = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-extrabold">Welcome back</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Log in to run your payroll.</p>
      {q.set && <p className="mb-4 rounded-xl bg-brand/15 px-3 py-2 text-sm font-semibold text-brand-dark">Password saved. Log in with it now.</p>}
      <ActionForm action={login} className="space-y-4">
        {q.next && <input type="hidden" name="next" value={q.next} />}
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field
          label="Password"
          hint={
            <Link href="/forgot" className="font-bold text-brand-dark underline">
              Forgot your password?
            </Link>
          }
        >
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="w-full" pendingText="Logging in…">
          Log in
        </SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-sm">
        New to OnePayroll?{" "}
        <Link href="/signup" className="font-bold text-brand-dark underline">
          Start a free trial
        </Link>
      </p>
    </>
  );
}
