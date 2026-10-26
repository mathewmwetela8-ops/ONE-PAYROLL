import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { getRawSession } from "@/lib/auth";
import { logout, verifyLogin } from "../../actions";

export const metadata = { title: "Two-step verification" };

export default async function VerifyPage() {
  const s = await getRawSession();
  if (!s) redirect("/login");
  if (s.verified) redirect("/admin");
  return (
    <>
      <h1 className="text-2xl font-extrabold">Enter your code</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Open your authenticator app and type the 6-digit code for OnePayroll.</p>
      <ActionForm action={verifyLogin} className="space-y-4">
        <Field label="Code">
          <Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
        </Field>
        <SubmitButton className="w-full" pendingText="Checking…">
          Continue
        </SubmitButton>
      </ActionForm>
      <form action={logout} className="mt-4 text-center">
        <button className="text-sm font-bold text-muted underline">Use another account</button>
      </form>
    </>
  );
}
