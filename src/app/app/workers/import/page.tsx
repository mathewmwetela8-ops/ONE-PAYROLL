import { Card, PageHeader } from "@/components/ui";
import { TeamIllustration } from "@/components/illus";
import { requireWriter } from "@/lib/auth";
import { IMPORT_COLUMNS } from "@/lib/import-workers";
import { ImportForm } from "./import-form";

export const metadata = { title: "Import workers" };

export default async function ImportWorkersPage() {
  await requireWriter();
  return (
    <>
      <PageHeader
        art={<TeamIllustration className="h-28 w-auto" />}
        title="Import workers"
        sub="Bring your whole staff list across from Excel in one go."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <ImportForm />
        </Card>
        <Card title="How to prepare the file">
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              {/* A file download from a route handler, not a page. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/app/workers/import/template" className="font-bold text-brand-dark underline">
                Download the template
              </a>{" "}
              or use your own payroll sheet, one worker per row.
            </li>
            <li>In Excel, choose File, Save As, and pick “CSV (Comma delimited)”.</li>
            <li>Choose the file here. You will see every worker before anything is saved.</li>
          </ol>
          <p className="mt-3 text-xs text-muted">
            Columns we read: {IMPORT_COLUMNS.join(", ")}. A single “Name” column works too. Any column with “allowance” in its heading
            becomes a monthly allowance.
          </p>
        </Card>
      </div>
    </>
  );
}
