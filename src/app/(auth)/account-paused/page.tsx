import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { businesses, memberships } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { longDate } from "@/lib/format";
import { logout } from "../actions";

export const metadata = { title: "Account paused" };

export default async function AccountPausedPage() {
  const s = await getSession();
  if (!s?.businessId) redirect("/login");
  const [row] = await db
    .select({ b: businesses })
    .from(memberships)
    .innerJoin(businesses, eq(businesses.id, memberships.businessId))
    .where(and(eq(memberships.userId, s.user.id), eq(memberships.businessId, s.businessId)));
  if (!row) redirect("/login");
  const b = row.b;
  const trialOver = b.status === "active" && b.plan === "trial";
  return (
    <>
      <h1 className="text-2xl font-extrabold">{trialOver ? "Your free trial has ended" : `${b.name} is paused`}</h1>
      <p className="mt-2 text-sm text-muted">
        {trialOver
          ? `The trial for ${b.name} ended on ${b.trialEndsAt ? longDate(b.trialEndsAt) : "its end date"}. Choose a plan to keep running payroll.`
          : (b.suspendedReason ?? "One Digital has paused this account.")}
      </p>
      <p className="mt-2 text-sm text-muted">
        Everything you entered is kept safe. Contact One Digital and we will switch it back on straight away.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        {process.env.SUPPORT_WHATSAPP && (
          <a href={`https://wa.me/${process.env.SUPPORT_WHATSAPP}`} className="btn btn-primary">
            WhatsApp One Digital
          </a>
        )}
        {process.env.SUPPORT_EMAIL && (
          <a href={`mailto:${process.env.SUPPORT_EMAIL}?subject=${encodeURIComponent(`OnePayroll: ${b.name}`)}`} className="btn btn-ghost">
            Email us
          </a>
        )}
        <form action={logout}>
          <button className="btn btn-ghost">Log out</button>
        </form>
      </div>
    </>
  );
}
