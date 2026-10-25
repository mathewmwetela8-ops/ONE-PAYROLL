// A report table as a printable page, in the same layout as the PDF. Shared with the test drive.
import type { ReportTable } from "../reports/build";
import { Mark } from "./illus";

export function ReportSheet({ t }: { t: ReportTable }) {
  const align = (i: number) => (t.columns[i]?.money ? "text-right tabular-nums" : "text-left");
  return (
    <article className="report-sheet mx-auto max-w-5xl overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-line print:rounded-none print:shadow-none print:ring-0">
      <header className="flex items-start justify-between gap-4 bg-forest px-6 py-5 text-white print:[print-color-adjust:exact]">
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-widest text-brand">{t.title}</div>
          <h1 className="mt-1 text-xl font-extrabold">{t.business}</h1>
          {t.businessIds.length > 0 && <div className="text-xs text-white/70">{t.businessIds.join(" · ")}</div>}
        </div>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-[#6ae6a1] to-brand">
          <Mark className="h-10 w-10" />
        </span>
      </header>
      <div className="h-1 bg-sun print:[print-color-adjust:exact]" />
      <div className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold">{t.title}</h2>
        <p className="mb-4 text-sm text-muted">{t.subtitle}</p>
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[560px] text-sm print:min-w-0">
            <thead>
              <tr className="bg-mist text-[11px] uppercase tracking-wide text-muted print:[print-color-adjust:exact]">
                {t.columns.map((c, i) => (
                  <th key={c.label} className={`px-2 py-2 font-bold ${align(i)}`}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.length === 0 && (
                <tr>
                  <td colSpan={t.columns.length} className="px-2 py-3 text-muted">
                    Nothing to show for this period yet.
                  </td>
                </tr>
              )}
              {t.rows.map((r, n) => (
                <tr key={n} className="border-b border-line">
                  {r.map((v, i) => (
                    <td key={i} className={`px-2 py-1.5 ${align(i)} ${i === 0 ? "font-bold" : ""}`}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {t.totals && (
              <tfoot>
                <tr className="bg-sun/25 font-extrabold print:[print-color-adjust:exact]">
                  {t.totals.map((v, i) => (
                    <td key={i} className={`px-2 py-2 ${align(i)}`}>
                      {v}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {t.notes?.map((n) => (
          <p key={n} className="mt-2 text-xs text-muted">
            {n}
          </p>
        ))}
        <p className="mt-6 border-t border-line pt-3 text-xs text-muted">
          {t.title} · {t.reference} · Made with OnePayroll by One Digital
        </p>
      </div>
    </article>
  );
}
