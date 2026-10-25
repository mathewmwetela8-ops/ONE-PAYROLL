import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { workers } from "@/db/schema";
import { formatMsisdn } from "@/engine";
import { payMethodLabel } from "@/lib/format";
import { Badge, ButtonLink, Empty, Money, PageHeader } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { TeamIllustration } from "@/components/illus";

export const metadata = { title: "Workers" };

export default async function WorkersPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { business } = await requireBusiness();
  const { show } = await searchParams;
  const list = await db
    .select()
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.active, show !== "former")))
    .orderBy(asc(workers.type), asc(workers.firstName));

  return (
    <>
      <PageHeader
        art={<TeamIllustration className="h-32 w-auto sm:h-36" />}
        title="Workers"
        sub={`${list.length} ${show === "former" ? "former" : "active"} worker${list.length === 1 ? "" : "s"}`}
        action={
          <div className="flex gap-2">
            <ButtonLink href="/app/workers/new?type=casual" variant="ghost">
              + Casual
            </ButtonLink>
            <ButtonLink href="/app/workers/new">+ Add worker</ButtonLink>
          </div>
        }
      />
      <div className="mb-4 flex gap-2 text-sm font-bold">
        <Link href="/app/workers" className={show !== "former" ? "text-forest underline" : "text-muted"}>
          Active
        </Link>
        <Link href="/app/workers?show=former" className={show === "former" ? "text-forest underline" : "text-muted"}>
          Former
        </Link>
      </div>
      {list.length === 0 ? (
        <Empty title={show === "former" ? "No former workers" : "No workers yet"}>
          {show !== "former" && "Add your staff and casual workers to start running payroll."}
        </Empty>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {list.map((w) => (
            <li key={w.id}>
              <Link href={`/app/workers/${w.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-mist">
                <div className="min-w-0">
                  <div className="truncate font-bold">
                    {w.firstName} {w.lastName}
                  </div>
                  <div className="truncate text-sm text-muted">
                    {w.jobTitle ?? (w.type === "casual" ? `Paid ${w.payFrequency}` : "")}
                    {w.msisdn ? ` · ${payMethodLabel(w.payMethod)} ${formatMsisdn(w.msisdn)}` : ` · ${payMethodLabel(w.payMethod)}`}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <Badge tone={w.type === "casual" ? "sun" : "good"}>{w.type}</Badge>
                  <div className="mt-1 text-sm font-semibold">
                    {w.type === "casual" ? (
                      w.dailyRate ? (
                        <>
                          <Money n={w.dailyRate} />
                          /day
                        </>
                      ) : (
                        "Piece rate"
                      )
                    ) : (
                      <>
                        <Money n={w.basicMonthly} />
                        /month
                      </>
                    )}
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
