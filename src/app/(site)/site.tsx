import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink, Logo } from "@/components/ui";

export const SUPPORT = {
  email: process.env.SUPPORT_EMAIL || "hello@onedigital.co.zm",
  whatsapp: process.env.SUPPORT_WHATSAPP || "",
};

export function SiteHeader({ signedIn }: { signedIn?: boolean }) {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-5">
      <Link href="/" aria-label="OnePayroll home">
        <Logo className="h-9" />
      </Link>
      <nav className="flex items-center gap-1 text-sm font-bold sm:gap-3">
        <Link href="/#pricing" className="hidden rounded-lg px-2 py-1 hover:bg-mist sm:block">
          Pricing
        </Link>
        <Link href="/#faq" className="hidden rounded-lg px-2 py-1 hover:bg-mist sm:block">
          Questions
        </Link>
        {signedIn ? (
          <ButtonLink href="/app">Open OnePayroll</ButtonLink>
        ) : (
          <>
            <Link href="/login" className="rounded-lg px-2 py-1 hover:bg-mist">
              Log in
            </Link>
            <ButtonLink href="/signup" className="px-4">
              Try free
            </ButtonLink>
          </>
        )}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted">
        <span>OnePayroll Solutions · Designed and hosted by One Digital · Made for Zambia</span>
        <nav className="flex flex-wrap gap-4 font-semibold">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href={`mailto:${SUPPORT.email}`}>Contact</a>
          {SUPPORT.whatsapp && <a href={`https://wa.me/${SUPPORT.whatsapp.replace(/\D/g, "")}`}>WhatsApp</a>}
        </nav>
      </div>
    </footer>
  );
}

/** A plain reading page for the policies. */
export function Legal({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-white">
      <SiteHeader />
      <article className="legal mx-auto w-full max-w-3xl px-4 pb-16 pt-6 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-extrabold [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="text-sm text-muted">Last updated {updated}</p>
        {children}
      </article>
      <SiteFooter />
    </main>
  );
}
