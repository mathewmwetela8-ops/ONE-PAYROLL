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

export default async function WorkersPage({ searchParams }: { searchParams: Promise<{ show?: string; imported?: string }> }) {
  const { business } = await requireBusiness();
  const { show, imported } = await searchParams;
  const list = await db
    .select()
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.active, show !== "former")))
    .orderBy(asc(workers.type), asc(workers.firstName));
  // With departments set, list each department under its own heading (workers without one go last).
  const groups = new Map<string, typeof list>();
  for (const w of [...list].sort((a, b) => (a.department ?? "\uffff").localeCompare(b.department ?? "\uffff"))) {
    const g = w.department ?? (list.some((x) => x.department) ? "No department" : "");
    groups.set(g, [...(groups.get(g) ?? []), w]);
  }

  return (
    <>
      <PageHeader
        art={<TeamIllustration className="h-32 w-auto sm:h-36" />}
        title="Workers"
        sub={`${list.length} ${show === "former" ? "former" : "active"} worker${list.length === 1 ? "" : "s"}`}
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/app/workers/import" variant="ghost">
              Import
            </ButtonLink>
            <ButtonLink href="/app/workers/new?type=casual" variant="ghost">
              + Casual
            </ButtonLink>
            <ButtonLink href="/app/workers/new">+ Add worker</ButtonLink>
          </div>
        }
      />
      {imported && (
        <p role="status" className="mb-4 rounded-xl bg-brand/15 px-3 py-2 text-sm font-semibold text-brand-dark">
          Imported {imported} workers. Open anyone marked “Needs account” to add their bank details.
        </p>
      )}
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
          {show !== "former" && (
            <>
              Add your staff and casual workers to start running payroll, or{" "}
              <Link href="/app/workers/import" className="font-bold underline">
                import them from a spreadsheet
              </Link>
              .
            </>
          )}
        </Empty>
      ) : (
        [...groups].map(([dept, ws]) => (
          <section key={dept} className="mb-5">
            {dept && (
              <h2 className="mb-2 flex items-baseline justify-between px-1 text-sm font-extrabold uppercase tracking-wide text-muted">
                {dept}
                <span className="font-semibold normal-case tracking-normal">
                  {ws.length} worker{ws.length === 1 ? "" : "s"}
                </span>
              </h2>
            )}
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
              {ws.map((w) => (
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
                      {w.payMethod === "bank" && !w.accountNumber && <Badge tone="warn">Needs account</Badge>}{" "}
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
                            <Money n={w.basicMonthly} /> basic
                          </>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
