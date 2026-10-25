import Link from "next/link";
import { BottomNav, TopNav } from "@/components/nav";
import { BrandLockup, buttonClass } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { business, user } = await requireBusiness();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print hero sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/app" aria-label="OnePayroll home">
            <BrandLockup />
          </Link>
          <TopNav />
          <div className="flex items-center gap-2">
            <Link
              href="/app/settings"
              className={buttonClass("ghost", "min-h-9 min-w-0 px-3 text-xs")}
              title={`${business.name} · ${user.name}`}
            >
              <span className="hidden max-w-40 truncate sm:inline">{business.name}</span>
              <span className="sm:hidden">Settings</span>
            </Link>
            <form action={logout}>
              <button className="whitespace-nowrap rounded-lg px-2 py-1 text-sm font-bold text-forest hover:bg-white/30">Log out</button>
            </form>
          </div>
        </div>
        <div className="h-1.5 bg-gradient-to-r from-sun via-[#ffe07a] to-sun" />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 md:pb-10">{children}</main>
      <BottomNav />
    </div>
  );
}
