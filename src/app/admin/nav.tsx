"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const items = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/companies", label: "Companies" },
  { href: "/admin/users", label: "People" },
  { href: "/admin/support", label: "Support" },
  { href: "/admin/updates", label: "Updates" },
  { href: "/admin/security", label: "Security" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" aria-label="Admin">
      {items.map((i) => {
        const on = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            className={cx(
              "whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-extrabold transition",
              on ? "bg-brand text-forest" : "text-white/80 hover:bg-white/10",
            )}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
