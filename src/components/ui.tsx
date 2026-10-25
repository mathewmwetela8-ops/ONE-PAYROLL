import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { formatK } from "@/engine";
import { Mark, TeamIllustration } from "./illus";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Money({ n, className }: { n: number; className?: string }) {
  return <span className={cx("tabular-nums whitespace-nowrap", className)}>{formatK(n)}</span>;
}

export function PageHeader({ title, sub, action, art }: { title: string; sub?: ReactNode; action?: ReactNode; art?: ReactNode }) {
  if (art)
    return (
      <div className="glass rise mb-5 grid items-center gap-3 overflow-hidden rounded-3xl p-5 sm:grid-cols-[1fr_auto] sm:p-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight [text-wrap:balance] sm:text-3xl">{title}</h1>
          {sub && <div className="mt-1 max-w-xl text-sm text-muted">{sub}</div>}
          {action && <div className="mt-4">{action}</div>}
        </div>
        <div className="-mb-2 flex justify-center sm:-my-3">{art}</div>
      </div>
    );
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
    <section className={cx("glass rise min-w-0 rounded-3xl p-4 sm:p-5", className)}>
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

export type ButtonVariant = "primary" | "dark" | "sun" | "ghost" | "danger";
/** Glassy, embossed buttons; the look lives in brand.css. */
export const buttonClass = (v: ButtonVariant = "primary", extra?: string) => cx("btn", `btn-${v}`, extra);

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

export function Stat({
  label,
  value,
  sub,
  tone,
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "sun";
  icon?: ReactNode;
}) {
  return (
    <div className={cx("rise min-w-0 rounded-3xl p-4 transition hover:-translate-y-0.5", tone === "sun" ? "btn-sun" : "glass")}>
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted">
        {icon && <span className={cx("icon-chip h-7 w-7", tone === "sun" && "dark")}>{icon}</span>}
        {label}
      </div>
      <div className="mt-1 text-xl font-extrabold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-line bg-white/50 p-6 text-center">
      <TeamIllustration className="mx-auto mb-2 h-24 w-auto opacity-90" />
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

/** The P mark in a glass tile with the two-tone wordmark, for the green header. */
export function BrandLockup() {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,.8),0_4px_10px_-4px_rgba(14,59,46,.5)] ring-1 ring-white/60">
        <Mark className="h-8 w-8" />
      </span>
      <span className="text-xl font-extrabold tracking-tight text-forest">
        One<span className="text-white [text-shadow:0_1px_0_rgba(14,59,46,.35)]">Payroll</span>
      </span>
    </span>
  );
}

export const ICONS = {
  play: "M8 5v14l11-7z",
  clipboard: "M9 4h6v2H9zM6 5h2v2h8V5h2v16H6zM9 13l2 2 4-4",
  userPlus: "M15 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM3 21c0-4 4-6 8-6 1.5 0 3 .3 4.2.8M19 14v6M16 17h6",
  users: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6",
  calendar: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  coins: "M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5",
  hardhat: "M4 16h16M6 16v-3a6 6 0 0 1 12 0v3M10 7V5h4v2",
  check: "M5 12l5 5 9-10",
  print: "M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z",
  download: "M12 3v12M7 10l5 5 5-5M4 21h16",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
};

export function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cx("h-4 w-4", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}
