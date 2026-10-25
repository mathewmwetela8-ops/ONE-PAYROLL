import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, payslips } from "@/db/schema";
import { Badge, ButtonLink, Empty, Money, PageHeader } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { longDate, statusTone } from "@/lib/format";
import { PayIllustration } from "@/components/illus";

export const metadata = { title: "Pay runs" };

export default async function RunsPage() {
  const { business } = await requireBusiness();
  const runs = await db
    .select({
      run: payRuns,
      count: sql<number>`count(${payslips.id})::int`,
      net: sql<number>`coalesce(sum(${payslips.net}), 0)::bigint`,
    })
    .from(payRuns)
    .leftJoin(payslips, eq(payslips.runId, payRuns.id))
    .where(eq(payRuns.businessId, business.id))
    .groupBy(payRuns.id)
    .orderBy(desc(payRuns.payDate), desc(payRuns.createdAt));

  return (
    <>
      <PageHeader
        art={<PayIllustration className="h-32 w-auto sm:h-36" />}
        title="Pay runs"
        sub="Monthly payroll for staff, and pay-outs for casual workers."
        action={
          <div className="flex gap-2">
            <ButtonLink href="/app/runs/new?kind=casual" variant="ghost">
              Pay casuals
            </ButtonLink>
            <ButtonLink href="/app/runs/new">Run monthly payroll</ButtonLink>
          </div>
        }
      />
      {runs.length === 0 ? (
        <Empty title="No pay runs yet">Start your first monthly payroll, or pay casual workers from the daily register.</Empty>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {runs.map(({ run, count, net }) => (
            <li key={run.id}>
              <Link href={`/app/runs/${run.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-mist">
                <div>
                  <div className="font-bold">
                    {run.reference}{" "}
                    <span className="font-normal text-muted">· {run.kind === "monthly" ? "Monthly payroll" : "Casual workers"}</span>
                  </div>
                  <div className="text-sm text-muted">
                    Pay date {longDate(run.payDate)} · {count} worker{count === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="text-right">
                  <Badge tone={statusTone[run.status]}>{run.status}</Badge>
                  <div className="mt-1 font-bold">
                    <Money n={Number(net)} />
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
