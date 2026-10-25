import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { formatK } from "@/engine";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Money({ n, className }: { n: number; className?: string }) {
  return <span className={cx("tabular-nums whitespace-nowrap", className)}>{formatK(n)}</span>;
}

export function PageHeader({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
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
  children: ReactNode;
  className?: string;
  title?: string;
  action?: ReactNode;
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

const btn = {
  primary: "bg-brand text-forest hover:bg-brand-dark hover:text-white",
  dark: "bg-forest text-white hover:bg-black",
  ghost: "border border-line bg-white text-forest hover:bg-mist",
  danger: "border border-danger/30 bg-white text-danger hover:bg-danger/5",
};
export type ButtonVariant = keyof typeof btn;
export const buttonClass = (v: ButtonVariant = "primary", extra?: string) =>
  cx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-50",
    btn[v],
    extra,
  );

export function ButtonLink({ variant, className, ...p }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link {...p} className={buttonClass(variant, className)} />;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad" | "sun"; children: ReactNode }) {
  const tones = {
    neutral: "bg-mist text-muted",
    good: "bg-brand/15 text-brand-dark",
    warn: "bg-sun/30 text-forest",
    bad: "bg-danger/10 text-danger",
    sun: "bg-sun text-forest",
  };
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold", tones[tone])}>{children}</span>;
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "block w-full min-h-11 rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand focus:ring-2 focus:ring-brand/30";

export function Input(p: ComponentProps<"input">) {
  return <input {...p} className={cx(inputClass, p.className)} />;
}

export function Select({ children, ...p }: ComponentProps<"select">) {
  return (
    <select {...p} className={cx(inputClass, "pr-8", p.className)}>
      {children}
    </select>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "sun" }) {
  return (
    <div className={cx("rounded-2xl p-4", tone === "sun" ? "bg-sun/25" : "bg-mist")}>
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-xl font-extrabold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Logo({ white, className }: { white?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={white ? "/onepayroll-logo-horizontal-white.svg" : "/onepayroll-logo-horizontal.svg"}
      alt="OnePayroll"
      className={cx("h-8 w-auto", className)}
    />
  );
}
