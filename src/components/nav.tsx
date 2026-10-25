"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const items = [
  { href: "/app", label: "Home", icon: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/app/workers", label: "Workers", icon: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6" },
  { href: "/app/register", label: "Register", icon: "M9 4h6v2H9zM6 5h2v2h8V5h2v16H6zM9 12l2 2 4-4" },
  { href: "/app/runs", label: "Pay", icon: "M3 7h18v10H3zM7 12h.01M17 12h.01M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5" },
  { href: "/app/returns", label: "Returns", icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
  { href: "/app/reports", label: "Reports", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
];
// The phone bar has room for five: Returns live inside Reports there.
const phoneItems = items.filter((i) => i.href !== "/app/returns");

function active(path: string, href: string) {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}
const activeOnPhone = (path: string, href: string) => active(path, href) || (href === "/app/reports" && path.startsWith("/app/returns"));

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

export function TopNav() {
  const path = usePathname();
  return (
    <nav className="hidden gap-1 rounded-2xl bg-white/25 p-1 ring-1 ring-white/50 md:flex" aria-label="Main">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cx(
            "rounded-xl px-3.5 py-2 text-sm font-extrabold transition",
            i.href === "/app/returns" && "hidden lg:block",
            active(path, i.href) ? "bg-white text-forest shadow-[0_4px_10px_-4px_rgba(14,59,46,.5)]" : "text-forest/80 hover:bg-white/40",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      className="no-print glass fixed inset-x-2 !bg-white/95 bottom-[max(8px,env(safe-area-inset-bottom,0px))] z-20 grid grid-cols-5 gap-1 rounded-3xl p-1.5 md:hidden"
      aria-label="Main"
    >
      {phoneItems.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={cx(
            "flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-extrabold transition active:scale-95",
            activeOnPhone(path, i.href) ? "btn-primary" : "text-muted",
          )}
          aria-current={activeOnPhone(path, i.href) ? "page" : undefined}
        >
          <Icon d={i.icon} />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
