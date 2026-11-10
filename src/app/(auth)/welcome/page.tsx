import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { PASSWORD_HINT } from "@/lib/security/password";
import { chooseOwnPassword } from "../actions";

export const metadata = { title: "Welcome", robots: { index: false } };

export default async function WelcomePage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.mustChangePassword) redirect("/app");
  return (
    <>
      <h1 className="text-2xl font-extrabold">Welcome, {s.user.name.split(" ")[0]}</h1>
      <p className="mb-5 mt-1 text-sm text-muted">
        One last step: replace the temporary password with your own. You will log in with <strong>{s.user.email}</strong>.
      </p>
      <ActionForm action={chooseOwnPassword} className="space-y-4">
        <Field label="Your new password" hint={PASSWORD_HINT}>
          <Input name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus />
        </Field>
        <Field label="Type it again">
          <Input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <SubmitButton className="w-full" pendingText="Saving…">
          Save and open OnePayroll
        </SubmitButton>
      </ActionForm>
    </>
  );
}
