import Link from "next/link";
import { Logo } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { logout } from "../(auth)/actions";
import { AdminNav } from "./nav";

export const metadata = { title: { default: "Admin", template: "%s · OnePayroll admin" }, robots: { index: false } };

// The One Digital control room. Every page and action here checks for a staff account with
// two-step verification; the dark header keeps it from being mistaken for a customer's app.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireStaff();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 bg-forest text-white shadow-lg">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pt-3">
          <Link href="/admin" className="flex items-center gap-2" aria-label="Admin home">
            <Logo white className="h-8 w-auto" />
            <span className="rounded-full bg-sun px-2 py-0.5 text-xs font-extrabold text-forest">ADMIN</span>
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden text-white/70 sm:inline">
              {user.name} · {user.platformRole === "superadmin" ? "Superadmin" : "Support"}
            </span>
            <Link href="/app" className="rounded-lg px-2 py-1 font-bold hover:bg-white/10">
              Open app
            </Link>
            <form action={logout}>
              <button className="rounded-lg px-2 py-1 font-bold hover:bg-white/10">Log out</button>
            </form>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-2 pt-2">
          <AdminNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6">{children}</main>
    </div>
  );
}
