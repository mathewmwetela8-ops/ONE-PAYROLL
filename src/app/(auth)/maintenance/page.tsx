import { getPlatformSettings } from "@/lib/platform";
import { logout } from "../actions";

export const metadata = { title: "Back soon" };
export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const { maintenance } = await getPlatformSettings();
  return (
    <>
      <h1 className="text-2xl font-extrabold">{maintenance.on ? "We'll be right back" : "All done"}</h1>
      <p className="mt-2 text-sm text-muted">{maintenance.on ? maintenance.message : "OnePayroll is ready again."}</p>
      <p className="mt-2 text-sm text-muted">Your data is safe. Nothing you saved has been lost.</p>
      <div className="mt-5 flex gap-3">
        <a href="/app" className="btn btn-primary">
          Try again
        </a>
        <form action={logout}>
          <button className="btn btn-ghost">Log out</button>
        </form>
      </div>
    </>
  );
}
