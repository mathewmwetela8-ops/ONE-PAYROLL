"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, type ButtonVariant } from "./ui";
import { WelcomeCard, type WelcomePack } from "./welcome-card";

export type ActionState = { error?: string; ok?: string; welcome?: WelcomePack; next?: { href: string; label: string } } | undefined;
type Action = (prev: ActionState, data: FormData) => Promise<ActionState>;

export function SubmitButton({
  children,
  variant,
  className,
  pendingText,
}: {
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant, className)}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

/** A form bound to a server action that shows its error or success message. */
export function ActionForm({ action, children, className }: { action: Action; children: ReactNode; className?: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error && (
        <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="mt-3 rounded-xl bg-brand/15 px-3 py-2 text-sm font-semibold text-brand-dark">
          {state.ok}
        </p>
      )}
      {state?.welcome && <WelcomeCard pack={state.welcome} />}
      {state?.next && (
        <a href={state.next.href} className="mt-3 inline-block text-sm font-bold text-brand-dark underline">
          {state.next.label}
        </a>
      )}
    </form>
  );
}
