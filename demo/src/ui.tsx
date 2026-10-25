import React from "react";
import { formatK } from "../../src/engine";

declare const __LOGO_WHITE__: string;
declare const __MARK__: string;
export const LOGO_WHITE = __LOGO_WHITE__;
export const MARK = __MARK__;

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Money({ n, className }: { n: number; className?: string }) {
  return <span className={cx("tabular-nums whitespace-nowrap", className)}>{formatK(n)}</span>;
}

const btn = {
  primary: "bg-brand text-forest hover:bg-brand-dark hover:text-white",
  dark: "bg-forest text-white hover:bg-black",
  ghost: "border border-line bg-white text-forest hover:bg-mist",
  danger: "border border-danger/30 bg-white text-danger hover:bg-danger/5",
};
export type Variant = keyof typeof btn;
export const buttonClass = (v: Variant = "primary", extra?: string) =>
  cx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
    btn[v],
    extra,
  );

export function Button({ variant, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={buttonClass(variant, className)} />;
}

export function PageHeader({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight [text-wrap:balance]">{title}</h1>
        {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
      </div>
      {action}
    </div>
  );
}

export function Card({
  children,
  className,
  title,
  action,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
  action?: React.ReactNode;
}) {
  return (
    <section className={cx("min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "sun"; children: React.ReactNode }) {
  const tones = {
    neutral: "bg-mist text-muted",
    good: "bg-brand/15 text-brand-dark",
    warn: "bg-sun/30 text-forest",
    bad: "bg-danger/10 text-danger",
    sun: "bg-sun text-forest",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold capitalize", tones[tone])}>{children}</span>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "block w-full min-h-11 rounded-xl border border-line bg-white px-3 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputClass, p.className)} />;
}

export function Select({ children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cx(inputClass, "pr-8", p.className)}>
      {children}
    </select>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "sun" }) {
  return (
    <div className={cx("min-w-0 rounded-2xl p-4", tone === "sun" ? "bg-sun/25" : "bg-white ring-1 ring-line")}>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-xl font-extrabold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={cx(
        "mt-3 rounded-xl px-3 py-2 text-sm font-semibold",
        kind === "error" ? "bg-danger/10 text-danger" : "bg-brand/15 text-brand-dark",
      )}
    >
      {children}
    </p>
  );
}
