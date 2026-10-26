import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ManagementSheet } from "@/components/management-sheet";
import { ReportSheet } from "@/components/report-sheet";
import { buttonClass } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { longDate, todayZM } from "@/lib/format";
import { buildManagementPack, buildTable, parseSpec, specQuery } from "@/lib/reports";
import { AutoPrint } from "./auto-print";

export const metadata = { title: "Print report" };

export default async function PrintReport({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const spec = parseSpec(await searchParams);
  if (!spec) notFound();
  // Payslips print best from their PDF, one page per worker.
  if (spec.kind === "payslips") redirect(`/app/reports/file?${specQuery(spec)}`);
  const { business } = await requireBusiness();
  const pack = spec.kind === "management" ? await buildManagementPack(business, spec.month!) : null;
  const table = pack ? null : await buildTable(business, spec);
  if (!pack && !table) notFound();
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/app/reports${spec.month ? `?month=${spec.month}` : ""}`} className={buttonClass("ghost")}>
          ← Reports
        </Link>
        <AutoPrint />
      </div>
      {pack ? <ManagementSheet pack={pack} prepared={longDate(todayZM())} /> : <ReportSheet t={table!} />}
    </>
  );
}
