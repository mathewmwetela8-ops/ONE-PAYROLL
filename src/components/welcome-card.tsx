"use client";

import { useState } from "react";
import { buttonClass } from "./ui";

export type WelcomePack = { name: string; email: string; password: string | null; loginUrl: string; phone: string | null; message: string };

/** Shown once after creating a login: the link, email and temporary password, ready to send on WhatsApp. */
export function WelcomeCard({ pack }: { pack: WelcomePack }) {
  const [copied, setCopied] = useState(false);
  const wa = `https://wa.me/${pack.phone ? pack.phone.replace(/\D/g, "") : ""}?text=${encodeURIComponent(pack.message)}`;
  const sms = `sms:${pack.phone ?? ""}?body=${encodeURIComponent(pack.message)}`;
  return (
    <div className="mt-4 rounded-2xl border-2 border-sun bg-sun/15 p-4 text-sm" data-testid="welcome-card">
      <p className="font-extrabold text-forest">Send {pack.name.split(" ")[0]} their login</p>
      {pack.password && <p className="mt-1 text-xs text-muted">The temporary password is shown only now. It works for 7 days and must be changed at first login.</p>}
      <dl className="mt-3 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">Link</dt>
        <dd className="break-all font-mono font-bold">{pack.loginUrl}</dd>
        <dt className="text-muted">Email</dt>
        <dd className="break-all font-mono font-bold">{pack.email}</dd>
        {pack.password && (
          <>
            <dt className="text-muted">Password</dt>
            <dd className="font-mono text-base font-extrabold tracking-wide" data-testid="temp-password">
              {pack.password}
            </dd>
          </>
        )}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={wa} target="_blank" rel="noreferrer" className={buttonClass("primary", "min-h-10 px-4 text-sm")}>
          Send on WhatsApp
        </a>
        <a href={sms} className={buttonClass("ghost", "min-h-10 px-4 text-sm")}>
          Send by SMS
        </a>
        <button
          type="button"
          className={buttonClass("ghost", "min-h-10 px-4 text-sm")}
          onClick={async () => {
            await navigator.clipboard?.writeText(pack.message).catch(() => {});
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy message"}
        </button>
      </div>
    </div>
  );
}
