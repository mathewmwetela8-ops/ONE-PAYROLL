// The management report as printable pages: the cover with headline figures, then every report,
// each starting on a new page. Shared with the test drive.
import type { ManagementPack } from "../reports/management";
import { Mark } from "./illus";
import { ReportSheet } from "./report-sheet";

export function ManagementSheet({ pack, prepared }: { pack: ManagementPack; prepared: string }) {
  return (
    <div className="space-y-6 print:space-y-0">
      <article className="report-sheet mx-auto max-w-5xl overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-line print:rounded-none print:shadow-none print:ring-0">
        <header className="flex items-start justify-between gap-4 bg-forest px-6 py-5 text-white print:[print-color-adjust:exact]">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-widest text-brand">Management report</div>
            <h1 className="mt-1 text-xl font-extrabold">{pack.business}</h1>
            {pack.businessIds.length > 0 && <div className="text-xs text-white/70">{pack.businessIds.join(" · ")}</div>}
          </div>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-[#6ae6a1] to-brand">
            <Mark className="h-10 w-10" />
          </span>
        </header>
        <div className="h-1 bg-sun print:[print-color-adjust:exact]" />
        <div className="p-5 sm:p-6">
          <h2 className="text-2xl font-extrabold">{pack.title}</h2>
          <p className="mb-5 text-sm text-muted">
            {pack.monthLabel} · prepared {prepared}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
            {pack.highlights.map((h, i) => (
              <div
                key={h.label}
                className={`rounded-2xl border-l-4 bg-mist p-4 print:[print-color-adjust:exact] ${i === pack.highlights.length - 1 ? "border-sun" : "border-brand"}`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wide text-muted">{h.label}</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums">{h.value}</div>
                {h.note && <div className="mt-0.5 text-xs text-muted">{h.note}</div>}
              </div>
            ))}
          </div>
          {pack.points.length > 0 && (
            <>
              <h3 className="mt-6 font-extrabold">What to know</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm marker:text-brand">
                {pack.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </>
          )}
          <h3 className="mt-6 font-extrabold">In this report</h3>
          <ol className="mt-2 list-decimal pl-5 text-sm">
            {pack.sections.map((t, i) => (
              <li key={i}>{t.title}</li>
            ))}
          </ol>
        </div>
      </article>
      {pack.sections.map((t, i) => (
        <div key={i} className="print:break-before-page">
          <ReportSheet t={t} />
        </div>
      ))}
    </div>
  );
}
