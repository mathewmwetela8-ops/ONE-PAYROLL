import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { findUserToken } from "@/lib/auth";
import { PASSWORD_HINT } from "@/lib/security/password";
import { setPassword } from "../../actions";

export const metadata = { title: "Choose your password", robots: { index: false } };

export default async function SetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await findUserToken(token);
  if (!found)
    return (
      <>
        <h1 className="text-2xl font-extrabold">This link has expired</h1>
        <p className="mt-2 text-sm text-muted">Links work once, for a short time. Ask for a new one below, or ask whoever invited you to send it again.</p>
        <Link href="/forgot" className="mt-5 inline-block font-bold text-brand-dark underline">
          Send me a new link
        </Link>
      </>
    );
  const invite = found.token.purpose === "invite";
  return (
    <>
      <h1 className="text-2xl font-extrabold">{invite ? `Welcome, ${found.user.name.split(" ")[0]}` : "Choose a new password"}</h1>
      <p className="mb-5 mt-1 text-sm text-muted">
        {invite ? "Choose a password for your OnePayroll account. " : ""}You will log in with <strong>{found.user.email}</strong>.
      </p>
      <ActionForm action={setPassword.bind(null, token)} className="space-y-4">
        <Field label="Password" hint={PASSWORD_HINT}>
          <Input name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus />
        </Field>
        <Field label="Type it again">
          <Input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
        <SubmitButton className="w-full" pendingText="Saving…">
          {invite ? "Save and open OnePayroll" : "Save new password"}
        </SubmitButton>
      </ActionForm>
    </>
  );
}
