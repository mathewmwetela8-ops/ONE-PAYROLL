"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/forms";
import { Badge, Money, inputClass } from "@/components/ui";
import { importedGross, readImport, type ImportResult } from "@/lib/import-workers";
import { payMethodLabel } from "@/lib/format";
import { importWorkers } from "../actions";

/** Reads the CSV in the browser to show a preview; the server reads it again when importing. */
export function ImportForm() {
  const [csv, setCsv] = useState("");
  const [file, setFile] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [state, action] = useActionState(importWorkers, undefined);

  const choose = async (f: File | undefined) => {
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) {
      setFile(f.name);
      setCsv("");
      setResult({
        workers: [],
        problems: [{ row: 1, name: "", message: "Save the sheet as CSV first (File, Save As, CSV)", blocking: true }],
      });
      return;
    }
    const text = await f.text();
    setFile(f.name);
    setCsv(text);
    setResult(readImport(text));
  };

  const blocking = result?.problems.filter((p) => p.blocking) ?? [];
  const warnings = result?.problems.filter((p) => !p.blocking) ?? [];
  const byDept = new Map<string, number>();
  for (const w of result?.workers ?? [])
    byDept.set(w.department ?? "No department", (byDept.get(w.department ?? "No department") ?? 0) + 1);
  const total = (result?.workers ?? []).reduce((a, w) => a + importedGross(w), 0);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-bold">Staff list (CSV)</span>
        <input type="file" accept=".csv,text/csv,.xlsx,.xls" className={inputClass} onChange={(e) => choose(e.target.files?.[0])} />
      </label>
      <input type="hidden" name="csv" value={csv} />

      {result && (
        <>
          <div className="rounded-2xl bg-brand/10 p-4 text-sm">
            <div className="font-bold">
              {file}: {result.workers.length} worker{result.workers.length === 1 ? "" : "s"} ready
              {total > 0 && (
                <>
                  {" "}
                  · <Money n={total} /> a month before tax
                </>
              )}
            </div>
            {byDept.size > 1 && <div className="mt-1 text-muted">{[...byDept].map(([d, n]) => `${d} ${n}`).join(" · ")}</div>}
          </div>

          {blocking.length > 0 && (
            <div role="alert" className="rounded-2xl bg-danger/10 p-4 text-sm">
              <div className="font-bold text-danger">
                {blocking.length} row{blocking.length === 1 ? "" : "s"} must be fixed before importing
              </div>
              <ul className="mt-1 list-disc pl-5">
                {blocking.map((p, i) => (
                  <li key={i}>
                    Row {p.row}
                    {p.name && ` (${p.name})`}: {p.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {warnings.length > 0 && (
            <details className="rounded-2xl bg-sun/25 p-4 text-sm" open={warnings.length <= 8}>
              <summary className="cursor-pointer font-bold">
                {warnings.length} thing{warnings.length === 1 ? "" : "s"} to fill in later (import still works)
              </summary>
              <ul className="mt-1 list-disc pl-5">
                {warnings.map((p, i) => (
                  <li key={i}>
                    {p.name}: {p.message}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {result.workers.length > 0 && (
            <div className="max-h-[420px] overflow-auto rounded-2xl border border-line bg-white">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-mist text-xs uppercase text-muted">
                  <tr>
                    <th className="p-2">Worker</th>
                    <th className="p-2">Department</th>
                    <th className="p-2 text-right">Pay a month</th>
                    <th className="p-2">Paid by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {result.workers.map((w) => (
                    <tr key={w.row}>
                      <td className="p-2">
                        <div className="font-bold">
                          {w.firstName} {w.lastName}
                        </div>
                        <div className="text-xs text-muted">{w.jobTitle}</div>
                      </td>
                      <td className="p-2">{w.department}</td>
                      <td className="p-2 text-right">
                        {w.type === "casual" ? (
                          <>
                            <Money n={w.dailyRate} />
                            /day
                          </>
                        ) : (
                          <Money n={importedGross(w)} />
                        )}
                      </td>
                      <td className="p-2">
                        {payMethodLabel(w.payMethod)} {w.accountNumber ?? w.msisdn ?? ""}
                        {w.payMethod === "bank" && !w.accountNumber && (
                          <>
                            {" "}
                            <Badge tone="warn">no account</Badge>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.workers.length > 0 && blocking.length === 0 && (
            <SubmitButton className="w-full" pendingText="Importing…">
              Import {result.workers.length} worker{result.workers.length === 1 ? "" : "s"}
            </SubmitButton>
          )}
        </>
      )}
      {state?.error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
