import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Field, Input } from "@/components/ui";
import { getRawSession } from "@/lib/auth";
import { decrypt, encrypt } from "@/lib/security/crypto";
import { newTotpSecret, otpauthUri } from "@/lib/security/totp";
import { enableTotp } from "../actions";

export const metadata = { title: "Turn on two-step verification" };

export default async function SetupTotpPage() {
  const s = await getRawSession();
  if (!s) redirect("/login");
  if (s.user.platformRole === "none") redirect("/app");
  if (s.user.totpEnabled) redirect(s.verified ? "/admin" : "/login/verify");
  // Keep the same key across reloads until it is confirmed, so a half-done setup still works.
  let secret = s.user.totpSecret ? decrypt(s.user.totpSecret) : null;
  if (!secret) {
    secret = newTotpSecret();
    await db.update(users).set({ totpSecret: encrypt(secret) }).where(eq(users.id, s.user.id));
  }
  const qr = await QRCode.toDataURL(otpauthUri(secret, s.user.email), { margin: 1, width: 220, color: { dark: "#0E3B2E" } });
  return (
    <>
      <h1 className="text-2xl font-extrabold">Protect the admin panel</h1>
      <p className="mb-4 mt-1 text-sm text-muted">
        One Digital staff sign in with a password and a code from an authenticator app (Google Authenticator, Microsoft Authenticator or
        similar). Set it up once now.
      </p>
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm">
        <li>In the app, add an account and scan this code.</li>
        <li>Type the 6-digit code it shows.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="QR code for your authenticator app" width={220} height={220} className="mx-auto rounded-xl ring-1 ring-line" />
      <p className="mt-2 text-center text-xs text-muted">
        Can&apos;t scan? Enter this key: <code className="select-all break-all font-mono font-bold text-forest">{secret.match(/.{1,4}/g)!.join(" ")}</code>
      </p>
      <ActionForm action={enableTotp} className="mt-5 space-y-4">
        <Field label="Code from the app">
          <Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
        </Field>
        <SubmitButton className="w-full" pendingText="Checking…">
          Turn on and continue
        </SubmitButton>
      </ActionForm>
    </>
  );
}
