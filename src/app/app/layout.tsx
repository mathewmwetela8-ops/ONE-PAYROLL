import Link from "next/link";
import { BottomNav, TopNav } from "@/components/nav";
import { Logo } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { business, user } = await requireBusiness();
  return (
    <div className="flex min-h-screen flex-col bg-mist/60">
      <header className="no-print sticky top-0 z-20 bg-forest">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/app" className="flex items-center gap-3">
            <Logo white className="h-7" />
          </Link>
          <TopNav />
          <div className="flex items-center gap-3 text-sm text-white/80">
            <Link
              href="/app/settings"
              className="hidden max-w-40 truncate font-semibold hover:text-white sm:block"
              title={`${business.name} · ${user.name}`}
            >
              {business.name}
            </Link>
            <Link href="/app/settings" className="font-semibold hover:text-white sm:hidden">
              Settings
            </Link>
            <form action={logout}>
              <button className="whitespace-nowrap rounded-lg px-2 py-1 font-semibold hover:bg-white/10 hover:text-white">Log out</button>
            </form>
          </div>
        </div>
        <div className="h-1 bg-sun" />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 md:pb-10">{children}</main>
      <BottomNav />
    </div>
  );
}
