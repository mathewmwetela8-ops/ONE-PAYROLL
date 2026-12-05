import Link from "next/link";
import { BottomNav, TopNav } from "@/components/nav";
import { BrandLockup, buttonClass } from "@/components/ui";
import { AppSearch } from "@/components/app-search";
import { VersionWatch } from "@/components/version-watch";
import { requireBusiness } from "@/lib/auth";
import { unreadReleases } from "@/lib/releases";
import { logout } from "../(auth)/actions";
import { dismissUpdates } from "./updates/actions";
import { exitSupportView } from "../admin/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { business, user, support, membership } = await requireBusiness();
  const news = support ? [] : await unreadReleases(business.id, user.id);
  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print hero sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/app" aria-label="OnePayroll home">
            <BrandLockup />
          </Link>
          <TopNav />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <AppSearch role={membership.role} />
            <Link
              href="/app/settings"
              className={buttonClass("ghost", "min-h-9 min-w-0 px-3 text-xs")}
              title={`${business.name} · ${user.name}`}
            >
              <span className="hidden max-w-40 truncate sm:inline">{business.name}</span>
              <span className="sm:hidden">Settings</span>
            </Link>
            <Link href="/app/help" className="hidden whitespace-nowrap rounded-lg px-2 py-1 sm:inline text-sm font-bold text-forest hover:bg-white/30" title="Report a problem or ask One Digital">
              Help
            </Link>
            <form action={logout}>
              <button className="whitespace-nowrap rounded-lg px-2 py-1 text-sm font-bold text-forest hover:bg-white/30">Log out</button>
            </form>
          </div>
        </div>
        <div className="h-1.5 bg-gradient-to-r from-sun via-[#ffe07a] to-sun" />
      </header>
      {support && (
        <div className="no-print sticky top-16 z-20 flex flex-wrap items-center justify-center gap-3 bg-forest px-4 py-2 text-sm text-white">
          <span>
            <b>Support view</b> · {business.name} · read-only, and logged in their activity
          </span>
          <form action={exitSupportView}>
            <button className="rounded-lg bg-sun px-3 py-1 text-xs font-extrabold text-forest">Back to admin</button>
          </form>
        </div>
      )}
      {news.length > 0 && (
        <div className="no-print mx-auto mt-4 w-full max-w-6xl px-4">
          <div className="glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm">
            <span className="rounded-full bg-sun px-2 py-0.5 text-xs font-extrabold">NEW</span>
            <span className="min-w-0 flex-1">
              <b>{news[0].title}</b>
              {news.length > 1 && <span className="text-muted"> and {news.length - 1} more</span>}
            </span>
            <Link href="/app/updates" className="font-bold text-brand-dark underline">
              Read
            </Link>
            <form action={dismissUpdates}>
              <button className="font-bold text-muted hover:text-forest" aria-label="Dismiss">
                Dismiss
              </button>
            </form>
          </div>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 md:pb-10">{children}</main>
      <VersionWatch />
      <BottomNav />
    </div>
  );
}
