import React, { useCallback, useEffect, useState } from "react";
import { SearchBar } from "../../src/components/search";
import { rankWorkers, type SearchHit } from "../../src/lib/search";
import {
  addDays,
  bankBulkFile,
  casualEarnings,
  casualTenureAlert,
  daysBetween,
  detectNetwork,
  formatK,
  formatMsisdn,
  mobileMoneyBulkFile,
  monthEnd,
  NETWORK_NAMES,
  napsaScheduleCsv,
  nhimaScheduleCsv,
  normalizeMsisdn,
  payeReturnCsv,
  rulesFor,
  statutorySummary,
  sum,
  toCsv,
  toNgwee,
  type Network,
  type PayoutLine,
  type ReturnRow,
} from "../../src/engine";
import {
  approveRun,
  calculateRun,
  casualReference,
  load,
  monthlyReference,
  PayrollError,
  prevMonth,
  save,
  seed,
  todayZM,
  uid,
  weekStart,
  type OutboxMessage,
  type Run,
  type State,
  type Worker,
} from "./store";
import { AutomationFields } from "../../src/components/automation-fields";
import { ManagementSheet } from "../../src/components/management-sheet";
import { ReportSheet } from "../../src/components/report-sheet";
import { managementPdf } from "../../src/pdf/management";
import { managementPack, type ManagementPack, type PackRun } from "../../src/reports/management";
import { importTemplateCsv, importedGross, readImport, type ImportResult } from "../../src/lib/import-workers";
import { payslipFileName, payslipsPdf, type PayslipDoc } from "../../src/pdf/payslip";
import { reportPdf } from "../../src/pdf/report";
import {
  napsaReturn,
  nhimaReturn,
  payeReturn,
  paymentList,
  payrollRegister,
  payrollSummary,
  reportCsv,
  reportFileName,
  whatIsDue,
  type ReportBusiness,
  type ReportRun,
  type ReportTable,
} from "../../src/reports/build";
import { Badge, Button, Card, Empty, Field, ICONS, Icon, Input, Money, Notice, PageHeader, Select, Stat, buttonClass, cx } from "./ui";
import {
  CelebrateIllustration,
  HeroIllustration,
  Mark,
  PayIllustration,
  RegisterIllustration,
  ReportsIllustration,
  ReturnsIllustration,
  TeamIllustration,
} from "./illus";

// ---------- helpers ----------

type View =
  | { name: "home" }
  | { name: "workers"; former?: boolean }
  | { name: "worker"; id: string }
  | { name: "workerNew"; type?: Worker["type"] }
  | { name: "workerImport" }
  | { name: "register"; date?: string }
  | { name: "runs" }
  | { name: "runNew"; kind: "monthly" | "casual"; end?: string }
  | { name: "run"; id: string }
  | { name: "payslip"; id: string }
  | { name: "returns"; month?: string }
  | { name: "reports"; month?: string; runId?: string }
  | { name: "print"; spec: ReportSpec; back: View }
  | { name: "settings" };

type Ctx = { s: State; update: (fn: (s: State) => void) => void; go: (v: View) => void; replace: (s: State) => void };

const statusTone = { draft: "warn", approved: "good", paid: "neutral" } as const;
const payMethodLabel = (m: string) => (m in NETWORK_NAMES ? NETWORK_NAMES[m as Network] : m === "bank" ? "Bank" : "Cash");
const name = (w: Pick<Worker, "firstName" | "lastName">) => `${w.firstName} ${w.lastName}`;

function longDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
function monthName(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
const runPeriod = (r: Run) =>
  r.kind === "monthly" ? monthName(r.periodStart.slice(0, 7)) : `${longDate(r.periodStart)} to ${longDate(r.periodEnd)}`;
const kwachaInput = (n?: number | null) => (n ? (n / 100).toFixed(2).replace(/\.00$/, "") : "");

function parseK(v: FormDataEntryValue | null, label: string, required = false): number {
  const s = String(v ?? "").trim();
  if (!s) {
    if (required) throw new PayrollError(`Enter ${label.toLowerCase()}`);
    return 0;
  }
  try {
    const n = toNgwee(s);
    if (n < 0) throw new Error();
    return n;
  } catch {
    throw new PayrollError(`${label} must be an amount in kwacha, like 3500 or 3500.50`);
  }
}

/** Runs a form handler and keeps its error or success message. */
function useForm(handler: (fd: FormData, form: HTMLFormElement) => string | void) {
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const ok = handler(new FormData(e.currentTarget), e.currentTarget);
      setMsg(ok ? { kind: "ok", text: ok } : null);
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof Error ? err.message : "Something went wrong" });
    }
  };
  return { onSubmit, msg: msg && <Notice kind={msg.kind}>{msg.text}</Notice>, setMsg };
}

type Downloads = { save: (o: { filename: string; data: string | Blob }) => Promise<unknown> } | null;
let downloadsPromise: Promise<Downloads> | null = null;
function getDownloads(): Promise<Downloads> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = (window as any).claude;
  if (!c?.use) return Promise.resolve(null);
  downloadsPromise ??= c.use("downloads").catch(() => null);
  return downloadsPromise!;
}

/** Offers a CSV: saves it through the viewer when allowed, otherwise shows it to copy. */
function useFileOffer() {
  const [shown, setShown] = useState<{ filename: string; data: string } | null>(null);
  const offer = async (filename: string, data: string) => {
    const d = await getDownloads();
    if (d) {
      try {
        await d.save({ filename, data: new Blob(["﻿" + data], { type: "text/csv" }) });
        return;
      } catch {
        // Declined or refused: fall through and show the contents instead.
      }
    }
    setShown({ filename, data });
  };
  const panel = shown && (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-forest/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={shown.filename}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-bold">{shown.filename}</h2>
          <Button variant="ghost" className="min-h-9 px-3" onClick={() => setShown(null)}>
            Close
          </Button>
        </div>
        <p className="mb-2 text-xs text-muted">Copy this into Excel or your wallet&apos;s bulk upload.</p>
        <textarea
          readOnly
          value={shown.data}
          className="h-56 w-full rounded-xl border border-line p-2 font-mono text-xs"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          className="mt-2"
          onClick={(e) => {
            const btn = e.currentTarget;
            navigator.clipboard?.writeText(shown.data).then(
              () => (btn.textContent = "Copied"),
              () => (btn.textContent = "Select the text and copy it"),
            );
          }}
        >
          Copy
        </Button>
      </div>
    </div>
  );
  return { offer, panel };
}

/** Saves a PDF through the viewer when allowed, otherwise as a normal browser download. */
async function savePdf(filename: string, bytes: Uint8Array): Promise<"saved" | "declined"> {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const d = await getDownloads();
  if (d) {
    try {
      await d.save({ filename, data: blob });
      return "saved";
    } catch {
      return "declined";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}

/** Opens the print dialog. Some previews block printing; then nothing fires and we say so. */
function tryPrint(): Promise<boolean> {
  return new Promise((resolve) => {
    let fired = false;
    const on = () => (fired = true);
    window.addEventListener("beforeprint", on, { once: true });
    try {
      window.print();
    } catch {
      // Blocked: reported below.
    }
    setTimeout(() => {
      window.removeEventListener("beforeprint", on);
      resolve(fired);
    }, 600);
  });
}

function slipDoc(s: State, p: State["payslips"][number]): PayslipDoc {
  const run = s.runs.find((r) => r.id === p.runId)!;
  const w = s.workers.find((x) => x.id === p.workerId)!;
  return {
    businessName: s.business.name,
    businessTpin: s.business.tpin,
    workerName: name(w),
    jobTitle: w.jobTitle,
    nrc: w.nrc,
    napsaNo: w.napsaNo,
    period: runPeriod(run),
    payDate: longDate(run.payDate),
    payMethod: payMethodLabel(p.payMethod) + (w.msisdn ? ` ${formatMsisdn(w.msisdn)}` : ""),
    reference: run.reference,
    result: p.result,
  };
}

// ---------- shell ----------

const NAV: { view: View["name"]; label: string; icon: string; match: View["name"][] }[] = [
  { view: "home", label: "Home", icon: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z", match: ["home"] },
  {
    view: "workers",
    label: "Workers",
    icon: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6",
    match: ["workers", "worker", "workerNew", "workerImport"],
  },
  { view: "register", label: "Register", icon: "M9 4h6v2H9zM6 5h2v2h8V5h2v16H6zM9 12l2 2 4-4", match: ["register"] },
  {
    view: "runs",
    label: "Pay",
    icon: "M3 7h18v10H3zM7 12h.01M17 12h.01M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
    match: ["runs", "run", "runNew", "payslip"],
  },
  { view: "returns", label: "Returns", icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6", match: ["returns"] },
  { view: "reports", label: "Reports", icon: ICONS.chart, match: ["reports", "print"] },
];
// The phone bar has room for five: Returns live inside Reports there.
const PHONE_NAV = NAV.filter((n) => n.view !== "returns").map((n) =>
  n.view === "reports" ? { ...n, match: [...n.match, "returns"] as View["name"][] } : n,
);

const HASHES: Record<string, View> = {
  home: { name: "home" },
  workers: { name: "workers" },
  register: { name: "register" },
  pay: { name: "runs" },
  returns: { name: "returns" },
  reports: { name: "reports" },
  setup: { name: "settings" },
};
const hashFor = (v: View) => Object.entries(HASHES).find(([, x]) => x.name === v.name)?.[0];

// Search in the test drive works on the sample data in this browser, with the same ranking as the app.
const DEMO_HIDE = ["/app/help", "/app/updates"];
function viewForHref(href: string): View {
  const [path, query = ""] = href.split("?");
  const parts = path.split("/").filter(Boolean).slice(1);
  const [a, b] = parts;
  if (a === "workers") {
    if (b === "new") return { name: "workerNew", type: query.includes("casual") ? "casual" : undefined };
    if (b === "import") return { name: "workerImport" };
    if (b) return { name: "worker", id: b };
    return { name: "workers", former: query.includes("former") };
  }
  if (a === "runs") return b === "new" ? { name: "runNew", kind: "monthly" } : b ? { name: "run", id: b } : { name: "runs" };
  if (a === "register") return { name: "register" };
  if (a === "returns") return { name: "returns" };
  if (a === "reports") return { name: "reports" };
  if (a === "settings") return { name: "settings" };
  return { name: "home" };
}

export function App() {
  const [s, setS] = useState<State>(() => load());
  const { workers: allWorkers, runs: allRuns } = s;
  const demoFind = useCallback(async (q: string): Promise<SearchHit[]> => {
    const hits = rankWorkers(allWorkers, q, 8);
    const term = q.trim().toLowerCase();
    for (const r of allRuns.filter((r) => r.reference.toLowerCase().includes(term)).slice(0, 3))
      hits.push({ kind: "run", id: r.id, title: r.reference, sub: `Pay run · ${r.payDate} · ${r.status}`, href: `/app/runs/${r.id}`, match: null });
    return hits;
  }, [allWorkers, allRuns]);
  const [view, setView] = useState<View>(() => HASHES[location.hash.slice(1)] ?? { name: "home" });
  const [, force] = useState(0);

  const update = (fn: (s: State) => void) => {
    const next = structuredClone(s) as State;
    fn(next);
    save(next);
    setS(next);
  };
  const replace = (next: State) => {
    save(next);
    setS(next);
  };
  const go = (v: View) => {
    setView(v);
    const h = hashFor(v);
    try {
      if (h) history.replaceState(null, "", `#${h}`);
    } catch {
      // Some frames refuse history changes; navigation still works.
    }
    window.scrollTo(0, 0);
    force((x: number) => x + 1);
  };
  useEffect(() => {
    const onHash = () => {
      const v = HASHES[location.hash.slice(1)];
      if (v) setView(v);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const ctx: Ctx = { s, update, go, replace };
  if (view.name === "payslip") return <PayslipView ctx={ctx} id={view.id} />;

  return (
    <div className="flex min-h-full flex-col">
      <header className="no-print sticky top-[env(safe-area-inset-top,0px)] z-20 hero">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))]">
          <button onClick={() => go({ name: "home" })} className="flex shrink-0 items-center gap-2" aria-label="OnePayroll home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,.8),0_4px_10px_-4px_rgba(14,59,46,.5)] ring-1 ring-white/60">
              <Mark className="h-8 w-8" />
            </span>
            <span className="text-xl font-extrabold tracking-tight text-forest">
              One<span className="text-white [text-shadow:0_1px_0_rgba(14,59,46,.35)]">Payroll</span>
            </span>
          </button>
          <nav className="hidden gap-1 rounded-2xl bg-white/25 p-1 ring-1 ring-white/50 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <button
                key={n.view}
                onClick={() => go({ name: n.view } as View)}
                className={cx(
                  "rounded-xl px-3.5 py-2 text-sm font-extrabold transition",
                  n.view === "returns" && "hidden lg:block",
                  n.match.includes(view.name)
                    ? "bg-white text-forest shadow-[0_4px_10px_-4px_rgba(14,59,46,.5)]"
                    : "text-forest/80 hover:bg-white/40",
                )}
              >
                {n.label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
          <SearchBar find={demoFind} go={(href) => go(viewForHref(href))} hide={DEMO_HIDE} role="owner" />
          <button onClick={() => go({ name: "settings" })} className="btn btn-ghost min-h-9 min-w-0 px-3 text-xs">
            <span className="hidden max-w-40 truncate sm:inline">{s.business.name}</span>
            <span className="sm:hidden">Settings</span>
          </button>
          </div>
        </div>
        <div className="h-1.5 bg-gradient-to-r from-sun via-[#ffe07a] to-sun" />
      </header>
      <div className="no-print pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] pt-3">
        <div className="glass mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border-sun/60 bg-[#fff6d6]/80 px-3 py-2 text-xs">
          <span>
            <strong>Test version.</strong> Sample data. Anything you change stays on this device. Approval PIN is{" "}
            <strong>{s.business.pin}</strong>.
          </span>
          <ResetButton
            onReset={() => {
              replace(seed());
              go({ name: "home" });
            }}
          />
        </div>
      </div>
      <main className="mx-auto w-full max-w-6xl flex-1 pb-32 pt-5 pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] md:pb-10">
        {view.name === "home" && <Home ctx={ctx} />}
        {view.name === "workers" && <Workers ctx={ctx} former={view.former} />}
        {view.name === "worker" && <WorkerDetail ctx={ctx} id={view.id} />}
        {view.name === "workerNew" && <WorkerNew ctx={ctx} type={view.type} />}
        {view.name === "workerImport" && <WorkerImport ctx={ctx} />}
        {view.name === "register" && <Register ctx={ctx} date={view.date} />}
        {view.name === "runs" && <Runs ctx={ctx} />}
        {view.name === "runNew" && <RunNew ctx={ctx} kind={view.kind} end={view.end} />}
        {view.name === "run" && <RunDetail ctx={ctx} id={view.id} />}
        {view.name === "returns" && <Returns ctx={ctx} month={view.month} />}
        {view.name === "reports" && <Reports ctx={ctx} month={view.month} runId={view.runId} />}
        {view.name === "print" && <PrintView ctx={ctx} spec={view.spec} back={view.back} />}
        {view.name === "settings" && <Settings ctx={ctx} />}
      </main>
      <footer className="no-print hidden pb-6 text-center text-xs text-muted md:block">
        OnePayroll Solutions · Designed and hosted by One Digital
      </footer>
      <nav
        className="no-print glass fixed inset-x-2 !bg-white/95 bottom-[max(8px,env(safe-area-inset-bottom,0px))] z-20 grid grid-cols-5 gap-1 rounded-3xl p-1.5 md:hidden"
        aria-label="Main"
      >
        {PHONE_NAV.map((n) => {
          const on = n.match.includes(view.name);
          return (
            <button
              key={n.view}
              onClick={() => go({ name: n.view } as View)}
              className={cx(
                "flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-extrabold transition active:scale-95",
                on ? "btn-primary" : "text-muted",
              )}
              aria-current={on ? "page" : undefined}
            >
              <Icon d={n.icon} className="h-5 w-5" />
              {n.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function ResetButton({ onReset }: { onReset: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <span className="flex items-center gap-2">
      Start again with the sample?
      <button className="font-bold text-danger underline" onClick={onReset}>
        Yes, reset
      </button>
      <button className="font-bold underline" onClick={() => setConfirm(false)}>
        Cancel
      </button>
    </span>
  ) : (
    <button className="font-bold underline" onClick={() => setConfirm(true)}>
      Reset sample data
    </button>
  );
}

// ---------- home ----------

function dueMonthFor(today: string) {
  return Number(today.slice(8)) <= 10 ? prevMonth(today.slice(0, 7)) : today.slice(0, 7);
}

function returnRows(s: State, month: string): ReturnRow[] {
  const approved = new Set(s.runs.filter((r) => r.status !== "draft").map((r) => r.id));
  return s.payslips
    .filter((p) => p.taxMonth === month && approved.has(p.runId))
    .map((p) => {
      const w = s.workers.find((x) => x.id === p.workerId)!;
      return { name: name(w), nrc: w.nrc ?? `id:${w.id}`, tpin: w.tpin, napsaNumber: w.napsaNo, nhimaNumber: w.nhimaNo, result: p.result };
    });
}

function Home({ ctx }: { ctx: Ctx }) {
  const { s, go } = ctx;
  const today = todayZM();
  const month = today.slice(0, 7);
  const active = s.workers.filter((w) => w.active);
  const staff = active.filter((w) => w.type !== "casual");
  const casuals = active.filter((w) => w.type === "casual");
  const present = s.register.filter((e) => e.date === today).length;
  const dueMonth = dueMonthFor(today);
  const due = statutorySummary(dueMonth, returnRows(s, dueMonth));
  const payDay = `${month}-${String(Math.min(s.business.payDay, Number(monthEnd(month).slice(8)))).padStart(2, "0")}`;
  const runs = [...s.runs].sort((a, b) => (a.payDate < b.payDate ? 1 : a.payDate > b.payDate ? -1 : b.createdAt - a.createdAt)).slice(0, 5);
  const thisMonthRun = s.runs.find((r) => r.kind === "monthly" && r.periodStart === `${month}-01`);

  const openPayroll = () => go(thisMonthRun ? { name: "run", id: thisMonthRun.id } : { name: "runNew", kind: "monthly" });
  const owedThisWeek = sum(
    casuals.map((w) =>
      sum(
        casualEarnings(
          s.register.filter((e) => e.workerId === w.id && !e.runId && e.date >= weekStart(today)),
          { dailyRate: w.dailyRate, pieceRates: w.pieceRates, overtimeHourly: w.overtimeHourly },
        ).map((l) => l.amount),
      ),
    ),
  );
  const steps = [
    {
      icon: ICONS.clipboard,
      text: "Tick who worked on today's register, or quick-add a casual.",
      cta: "Open register",
      go: () => go({ name: "register" }),
    },
    {
      icon: ICONS.coins,
      text: `Pay casuals for this week, then approve with PIN ${s.business.pin}.`,
      cta: "Pay casuals",
      go: () => go({ name: "runNew", kind: "casual" }),
    },
    {
      icon: ICONS.play,
      text: `Run ${monthName(month)} payroll, add overtime for Peter, approve, then open a payslip.`,
      cta: "Run payroll",
      go: openPayroll,
    },
    {
      icon: ICONS.calendar,
      text: "See what is due to ZRA, NAPSA and NHIMA by the 10th.",
      cta: "Returns",
      go: () => go({ name: "returns" }),
    },
  ];

  return (
    <>
      <section className="hero rise relative mb-4 overflow-hidden rounded-[28px] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/15" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-sun/25 blur-2xl" />
        <div className="relative grid items-center gap-4 md:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-sm font-bold text-forest/75">{longDate(today)}</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight text-forest [text-wrap:balance] sm:text-4xl">
              Pay everyone in one tap.
            </h1>
            <p className="mt-2 max-w-md text-sm font-semibold text-forest/80">
              {s.business.name}: {staff.length} staff and {casuals.length} casual workers, paid to Airtel, MTN, Zamtel or the bank.
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 sm:max-w-md sm:gap-3">
              <button className="btn btn-sun ring h-auto flex-col gap-1.5 py-3.5 text-[13px]" onClick={openPayroll}>
                <span className="icon-chip dark h-8 w-8">
                  <Icon d={ICONS.play} />
                </span>
                Run payroll
              </button>
              <button className="btn btn-dark h-auto flex-col gap-1.5 py-3.5 text-[13px]" onClick={() => go({ name: "register" })}>
                <span className="icon-chip h-8 w-8">
                  <Icon d={ICONS.clipboard} />
                </span>
                Register
              </button>
              <button className="btn btn-ghost h-auto flex-col gap-1.5 py-3.5 text-[13px]" onClick={() => go({ name: "workerNew" })}>
                <span className="icon-chip sun h-8 w-8">
                  <Icon d={ICONS.userPlus} />
                </span>
                Add worker
              </button>
            </div>
          </div>
          <HeroIllustration className="mx-auto w-full max-w-[420px]" />
        </div>
      </section>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          icon={<Icon d={ICONS.users} />}
          label="Staff"
          value={staff.length}
          sub={`${staff.filter((w) => w.type === "contract").length} on contract`}
        />
        <Stat
          icon={<Icon d={ICONS.hardhat} />}
          label="Casuals"
          value={casuals.length}
          sub={
            <>
              {present} on today&apos;s register · <Money n={owedThisWeek} /> owed
            </>
          }
        />
        <Stat icon={<Icon d={ICONS.calendar} />} label="Next pay day" value={longDate(payDay).replace(/ \d{4}$/, "")} sub="Monthly staff" />
        <Stat
          icon={<Icon d={ICONS.coins} />}
          label="Due by the 10th"
          value={<Money n={due.totalToRemit} />}
          sub={`For ${monthName(dueMonth)}`}
          tone="sun"
        />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card title="Try the test drive">
          <ol className="space-y-2.5">
            {steps.map((st, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/60 p-2.5 ring-1 ring-white sm:flex-nowrap">
                <span className={cx("icon-chip h-9 w-9 shrink-0", i % 2 === 1 && "sun")}>
                  <Icon d={st.icon} />
                </span>
                <span className="min-w-0 flex-1 basis-48 text-sm">
                  <span className="font-extrabold text-brand-dark">Step {i + 1}.</span> {st.text}
                </span>
                <button className="btn btn-ghost min-h-9 w-full shrink-0 px-3 text-xs sm:w-auto" onClick={st.go}>
                  {st.cta}
                </button>
              </li>
            ))}
          </ol>
        </Card>
        <Card
          title="Recent pay runs"
          action={
            <button className="text-sm font-bold text-brand-dark" onClick={() => go({ name: "runs" })}>
              See all
            </button>
          }
        >
          {runs.length === 0 ? (
            <p className="text-sm text-muted">No pay runs yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {runs.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => go({ name: "run", id: r.id })}
                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm hover:underline"
                  >
                    <span>
                      <span className="font-bold">{r.reference}</span> <span className="text-muted">· {longDate(r.payDate)}</span>
                    </span>
                    <Badge tone={statusTone[r.status]}>{r.status}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

// ---------- workers ----------

const departmentsOf = (s: State) => [...new Set(s.workers.map((w) => w.department).filter(Boolean) as string[])].sort();

function Workers({ ctx, former }: { ctx: Ctx; former?: boolean }) {
  const { s, go } = ctx;
  const order = { permanent: 0, contract: 1, casual: 2 };
  const list = s.workers
    .filter((w) => w.active === !former)
    .sort((a, b) => order[a.type] - order[b.type] || a.firstName.localeCompare(b.firstName));
  // With departments set, list each department under its own heading (workers without one go last).
  const groups = new Map<string, Worker[]>();
  for (const w of [...list].sort((a, b) => (a.department ?? "\uffff").localeCompare(b.department ?? "\uffff"))) {
    const g = w.department ?? (list.some((x) => x.department) ? "No department" : "");
    groups.set(g, [...(groups.get(g) ?? []), w]);
  }
  return (
    <>
      <PageHeader
        art={<TeamIllustration className="h-32 w-auto sm:h-36" />}
        title="Workers"
        sub={`${list.length} ${former ? "former" : "active"} worker${list.length === 1 ? "" : "s"}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => go({ name: "workerImport" })}>
              Import
            </Button>
            <Button variant="ghost" onClick={() => go({ name: "workerNew", type: "casual" })}>
              + Casual
            </Button>
            <Button onClick={() => go({ name: "workerNew" })}>+ Add worker</Button>
          </div>
        }
      />
      <div className="mb-4 flex gap-4 text-sm font-bold">
        <button className={!former ? "text-forest underline" : "text-muted"} onClick={() => go({ name: "workers" })}>
          Active
        </button>
        <button className={former ? "text-forest underline" : "text-muted"} onClick={() => go({ name: "workers", former: true })}>
          Former
        </button>
      </div>
      {list.length === 0 ? (
        <Empty title={former ? "No former workers" : "No workers yet"} />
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
            <ul className="glass rise divide-y divide-line overflow-hidden rounded-3xl">
              {ws.map((w) => (
                <li key={w.id}>
                  <button
                    onClick={() => go({ name: "worker", id: w.id })}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-white/70"
                  >
                    <span
                      className={cx(
                        "icon-chip h-11 w-11 shrink-0 rounded-full text-sm font-extrabold",
                        w.type === "casual" ? "sun" : w.type === "contract" ? "dark" : "",
                      )}
                      aria-hidden="true"
                    >
                      {w.firstName[0]}
                      {w.lastName[0] ?? ""}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{name(w)}</div>
                      <div className="truncate text-sm text-muted">
                        {w.jobTitle ?? `Paid ${w.payFrequency}`} · {payMethodLabel(w.payMethod)}
                        {w.msisdn ? ` ${formatMsisdn(w.msisdn)}` : ""}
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
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}

function WorkerImport({ ctx }: { ctx: Ctx }) {
  const [file, setFile] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fresh, setFresh] = useState(true);
  const files = useFileOffer();
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setFile(f.name);
    if (/\.xlsx?$/i.test(f.name))
      return setResult({
        workers: [],
        problems: [{ row: 1, name: "", message: "Save the sheet as CSV first (File, Save As, CSV)", blocking: true }],
      });
    setResult(readImport(await f.text()));
  };
  const blocking = result?.problems.filter((p) => p.blocking) ?? [];
  const warnings = result?.problems.filter((p) => !p.blocking) ?? [];
  const byDept = new Map<string, number>();
  for (const w of result?.workers ?? [])
    byDept.set(w.department ?? "No department", (byDept.get(w.department ?? "No department") ?? 0) + 1);
  const total = (result?.workers ?? []).reduce((a, w) => a + importedGross(w), 0);
  const doImport = () => {
    const rows = result!.workers;
    ctx.update((st) => {
      if (fresh) {
        // Your own staff only: drop the sample workers and everything paid to them.
        Object.assign(st, { workers: [], recurring: [], register: [], runs: [], adjustments: [], payslips: [], outbox: [] });
      }
      for (const { row: _row, allowances, bankBranch: _branch, ...w } of rows) {
        const id = uid();
        st.workers.push({
          ...w,
          id,
          endDate: null,
          overtimeHourly: 0,
          pieceRates: {},
          exemptPaye: false,
          exemptNapsa: false,
          exemptNhima: false,
          active: true,
        });
        for (const a of allowances)
          st.recurring.push({
            id: uid(),
            workerId: id,
            kind: "earning",
            label: a.label,
            amount: a.amount,
            taxable: true,
            balance: null,
            active: true,
          });
      }
      st.audit.unshift({ at: Date.now(), text: `Imported ${rows.length} workers from ${file}` });
    });
    ctx.go({ name: "workers" });
  };

  return (
    <>
      <PageHeader
        art={<TeamIllustration className="h-28 w-auto" />}
        title="Import workers"
        sub="Bring your whole staff list across from Excel in one go."
      />
      {files.panel}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-bold">Staff list (CSV)</span>
              <Input type="file" accept=".csv,text/csv,.xlsx,.xls" onChange={(e) => choose(e.target.files?.[0])} />
            </label>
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
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {result.workers.map((w) => (
                          <tr key={w.row}>
                            <td className="p-2">
                              <div className="font-bold">
                                {w.firstName} {w.lastName}
                              </div>
                              <div className="text-xs text-muted">
                                {w.jobTitle}
                                {w.payMethod === "bank" && !w.accountNumber ? " · no account yet" : ""}
                              </div>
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
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {result.workers.length > 0 && blocking.length === 0 && (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={fresh}
                      onChange={(e) => setFresh(e.target.checked)}
                      className="mt-0.5 h-5 w-5 accent-[#2fcb74]"
                    />
                    <span>
                      <span className="font-bold">Start fresh.</span> Remove the sample workers and pay runs so only your staff are left.
                    </span>
                  </label>
                )}
                {result.workers.length > 0 && blocking.length === 0 && (
                  <Button className="w-full" onClick={doImport}>
                    Import {result.workers.length} worker{result.workers.length === 1 ? "" : "s"}
                  </Button>
                )}
              </>
            )}
          </div>
        </Card>
        <Card title="How to prepare the file">
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              <button
                className="font-bold text-brand-dark underline"
                onClick={() => files.offer("onepayroll-workers-template.csv", importTemplateCsv())}
              >
                Get the template
              </button>{" "}
              or use your own payroll sheet, one worker per row.
            </li>
            <li>In Excel, choose File, Save As, and pick “CSV (Comma delimited)”.</li>
            <li>Choose the file here. You will see every worker before anything is saved.</li>
          </ol>
          <p className="mt-3 text-xs text-muted">
            A single “Name” column works too. Any column with “allowance” in its heading becomes a monthly allowance. In this test drive the
            workers stay in your browser.
          </p>
        </Card>
      </div>
    </>
  );
}

function readWorker(fd: FormData, existing?: Worker): Omit<Worker, "id" | "active"> {
  const str = (k: string) => String(fd.get(k) ?? "").trim();
  const opt = (k: string) => str(k) || null;
  const type = str("type") as Worker["type"];
  const firstName = str("firstName");
  const lastName = str("lastName");
  if (!firstName || !lastName) throw new PayrollError("Enter the worker's first and last name");
  const phoneRaw = opt("phone");
  const nrc = opt("nrc");
  if (nrc && !/^\d{6}\/\d{2}\/\d$/.test(nrc)) throw new PayrollError("NRC should look like 123456/10/1");
  let payMethod = str("payMethod") as Worker["payMethod"] | "mobile";
  let msisdn: string | null = null;
  if (payMethod === "mobile") {
    const raw = opt("msisdn") ?? phoneRaw;
    msisdn = raw ? normalizeMsisdn(raw) : null;
    const net = raw ? detectNetwork(raw) : null;
    if (!msisdn || !net) throw new PayrollError("Enter a valid Airtel, MTN or Zamtel number for mobile money");
    payMethod = net;
  }
  if (payMethod === "bank" && !opt("accountNumber")) throw new PayrollError("Enter the bank account number");
  const pieceRates: Worker["pieceRates"] = {};
  for (let i = 0; i < 3; i++) {
    const label = str(`pieceLabel${i}`);
    if (label)
      pieceRates[label.toLowerCase().replace(/[^a-z0-9]+/g, "-")] = {
        label,
        rate: parseK(fd.get(`pieceRate${i}`), `Rate for ${label}`, true),
      };
  }
  const basicMonthly = type === "casual" ? 0 : parseK(fd.get("basicMonthly"), "Monthly basic pay", true);
  const dailyRate = type === "casual" ? parseK(fd.get("dailyRate"), "Daily rate") : 0;
  if (type === "casual" && !dailyRate && !Object.keys(pieceRates).length) throw new PayrollError("Enter a daily rate or a piece rate");
  return {
    type,
    firstName,
    lastName,
    phone: phoneRaw ? (normalizeMsisdn(phoneRaw) ?? phoneRaw) : null,
    email: opt("email"),
    nrc,
    tpin: opt("tpin"),
    napsaNo: opt("napsaNo"),
    nhimaNo: opt("nhimaNo"),
    department: opt("department"),
    jobTitle: opt("jobTitle"),
    startDate: opt("startDate"),
    endDate: existing ? opt("endDate") : null,
    payFrequency: type === "casual" ? (str("payFrequency") === "daily" ? "daily" : "weekly") : "monthly",
    basicMonthly,
    dailyRate,
    overtimeHourly: parseK(fd.get("overtimeHourly"), "Overtime rate"),
    pieceRates,
    payMethod: payMethod as Worker["payMethod"],
    msisdn,
    bankName: payMethod === "bank" ? opt("bankName") : null,
    accountNumber: payMethod === "bank" ? opt("accountNumber") : null,
    exemptPaye: fd.get("exemptPaye") === "on",
    exemptNapsa: fd.get("exemptNapsa") === "on",
    exemptNhima: fd.get("exemptNhima") === "on",
  };
}

function WorkerForm({
  worker,
  defaultType,
  departments = [],
  onSave,
}: {
  worker?: Worker;
  defaultType?: Worker["type"];
  departments?: string[];
  onSave: (fd: FormData) => string | void;
}) {
  const [type, setType] = useState<Worker["type"]>(worker?.type ?? defaultType ?? "permanent");
  const [method, setMethod] = useState(
    worker ? (["airtel", "mtn", "zamtel"].includes(worker.payMethod) ? "mobile" : worker.payMethod) : "mobile",
  );
  const { onSubmit, msg } = useForm((fd) => onSave(fd));
  const casual = type === "casual";
  const pieces = Object.values(worker?.pieceRates ?? {});
  const local = (m?: string | null) => (m ? "0" + m.slice(3) : "");
  const choice = (on: boolean) =>
    cx(
      "cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-bold capitalize has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest",
      on ? "border-brand bg-brand/15" : "border-line",
    );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold">Who</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["permanent", "contract", "casual"] as const).map((t) => (
            <label key={t} className={choice(type === t)}>
              <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
              {t}
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First name">
            <Input id="w-first" name="firstName" defaultValue={worker?.firstName} required />
          </Field>
          <Field label="Last name">
            <Input id="w-last" name="lastName" defaultValue={worker?.lastName} required />
          </Field>
          <Field label="Phone">
            <Input id="w-phone" name="phone" type="tel" inputMode="tel" placeholder="097 123 4567" defaultValue={local(worker?.phone)} />
          </Field>
          <Field label="NRC" hint="Like 123456/10/1">
            <Input id="w-nrc" name="nrc" placeholder="123456/10/1" defaultValue={worker?.nrc ?? ""} />
          </Field>
          <Field label="Department" hint="Optional. Groups workers on lists and reports">
            <Input
              id="w-dept"
              name="department"
              list="w-depts"
              placeholder="Like Shop or Workshop"
              defaultValue={worker?.department ?? ""}
            />
            <datalist id="w-depts">
              {departments.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </Field>
          {!casual && (
            <>
              <Field label="Job title">
                <Input id="w-job" name="jobTitle" defaultValue={worker?.jobTitle ?? ""} />
              </Field>
              <Field label="Email" hint="For emailed payslips">
                <Input id="w-email" name="email" type="email" defaultValue={worker?.email ?? ""} />
              </Field>
            </>
          )}
          <Field label="Start date">
            <Input id="w-start" name="startDate" type="date" defaultValue={worker?.startDate ?? todayZM()} />
          </Field>
          {worker && (
            <Field label="Last day" hint="Leave empty while they still work here">
              <Input id="w-end" name="endDate" type="date" defaultValue={worker.endDate ?? ""} />
            </Field>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold">Pay</legend>
        {casual ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Paid">
              <Select id="w-freq" name="payFrequency" defaultValue={worker?.payFrequency === "daily" ? "daily" : "weekly"}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </Select>
            </Field>
            <Field label="Daily rate (K)">
              <Input id="w-daily" name="dailyRate" inputMode="decimal" defaultValue={kwachaInput(worker?.dailyRate)} placeholder="150" />
            </Field>
            <Field label="Overtime per hour (K)">
              <Input id="w-ot" name="overtimeHourly" inputMode="decimal" defaultValue={kwachaInput(worker?.overtimeHourly)} />
            </Field>
            <div className="sm:col-span-3">
              <p className="mb-2 text-sm font-semibold">
                Piece rates <span className="font-normal text-muted">(optional: pay per crate, bag, task)</span>
              </p>
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="grid grid-cols-2 gap-2">
                    <Input
                      id={`w-pl${i}`}
                      name={`pieceLabel${i}`}
                      placeholder={i === 0 ? "crates" : "unit"}
                      defaultValue={pieces[i]?.label ?? ""}
                      aria-label={`Piece unit ${i + 1}`}
                    />
                    <Input
                      id={`w-pr${i}`}
                      name={`pieceRate${i}`}
                      inputMode="decimal"
                      placeholder="K per unit"
                      defaultValue={kwachaInput(pieces[i]?.rate)}
                      aria-label={`Rate per unit ${i + 1}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly basic pay (K)">
              <Input
                id="w-basic"
                name="basicMonthly"
                inputMode="decimal"
                required
                defaultValue={kwachaInput(worker?.basicMonthly)}
                placeholder="6500"
              />
            </Field>
            <Field label="Overtime per hour (K)">
              <Input id="w-ot2" name="overtimeHourly" inputMode="decimal" defaultValue={kwachaInput(worker?.overtimeHourly)} />
            </Field>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 font-bold">Paid to</legend>
        <div className="grid grid-cols-3 gap-2">
          {[
            ["mobile", "Mobile money"],
            ["bank", "Bank"],
            ["cash", "Cash"],
          ].map(([v, l]) => (
            <label key={v} className={choice(method === v)}>
              <input type="radio" name="payMethod" value={v} checked={method === v} onChange={() => setMethod(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
        {method === "mobile" && (
          <Field
            label="Mobile money number"
            hint="Airtel, MTN or Zamtel. The network is picked from the number. Leave empty to use their phone."
          >
            <Input id="w-msisdn" name="msisdn" type="tel" inputMode="tel" defaultValue={local(worker?.msisdn)} />
          </Field>
        )}
        {method === "bank" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bank">
              <Input id="w-bank" name="bankName" defaultValue={worker?.bankName ?? ""} placeholder="Zanaco" />
            </Field>
            <Field label="Account number">
              <Input id="w-acct" name="accountNumber" defaultValue={worker?.accountNumber ?? ""} inputMode="numeric" />
            </Field>
          </div>
        )}
      </fieldset>

      <details className="rounded-xl border border-line p-4">
        <summary className="cursor-pointer font-bold">Tax and statutory numbers</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="TPIN">
            <Input id="w-tpin" name="tpin" defaultValue={worker?.tpin ?? ""} />
          </Field>
          <Field label="NAPSA number">
            <Input id="w-napsa" name="napsaNo" defaultValue={worker?.napsaNo ?? ""} />
          </Field>
          <Field label="NHIMA number">
            <Input id="w-nhima" name="nhimaNo" defaultValue={worker?.nhimaNo ?? ""} />
          </Field>
        </div>
        <div className="mt-4 space-y-2 text-sm">
          <p className="font-semibold">Exempt from</p>
          {(
            [
              ["exemptPaye", "PAYE", worker?.exemptPaye],
              ["exemptNapsa", "NAPSA (for example, over retirement age)", worker?.exemptNapsa],
              ["exemptNhima", "NHIMA", worker?.exemptNhima],
            ] as const
          ).map(([n, l, v]) => (
            <label key={n} className="flex items-center gap-2">
              <input id={`w-${n}`} type="checkbox" name={n} defaultChecked={!!v} className="h-5 w-5 accent-brand" /> {l}
            </label>
          ))}
        </div>
      </details>
      <Button type="submit" className="w-full sm:w-auto">
        {worker ? "Save changes" : "Add worker"}
      </Button>
      {msg}
    </form>
  );
}

function WorkerNew({ ctx, type }: { ctx: Ctx; type?: Worker["type"] }) {
  return (
    <>
      <PageHeader
        art={type === "casual" ? <RegisterIllustration className="h-28 w-auto" /> : <TeamIllustration className="h-28 w-auto" />}
        title={type === "casual" ? "Add a casual worker" : "Add a worker"}
        sub="Name, phone and NRC are enough to get started."
      />
      <Card>
        <WorkerForm
          defaultType={type}
          departments={departmentsOf(ctx.s)}
          onSave={(fd) => {
            const w: Worker = { ...readWorker(fd), id: uid(), active: true };
            ctx.update((s) => {
              s.workers.push(w);
              s.audit.unshift({ at: Date.now(), text: `Added ${name(w)}` });
            });
            ctx.go({ name: "worker", id: w.id });
          }}
        />
      </Card>
    </>
  );
}

function WorkerDetail({ ctx, id }: { ctx: Ctx; id: string }) {
  const { s, update, go } = ctx;
  const w = s.workers.find((x) => x.id === id);
  const items = s.recurring.filter((r) => r.workerId === id && r.active);
  const item = useForm((fd, form) => {
    const kind = fd.get("kind") === "deduction" ? "deduction" : "earning";
    const label = String(fd.get("label") ?? "").trim();
    if (!label) throw new PayrollError("Give the item a name, like Transport or Loan");
    const amount = parseK(fd.get("amount"), "Amount", true);
    const balance = kind === "deduction" && String(fd.get("balance") ?? "").trim() ? parseK(fd.get("balance"), "Amount owed") : null;
    update((st) => {
      st.recurring.push({
        id: uid(),
        workerId: id,
        kind,
        label,
        amount,
        balance,
        taxable: kind === "earning" ? fd.get("taxable") === "on" : true,
        active: true,
      });
    });
    form.reset();
    return `${label} added`;
  });
  if (!w) return <Empty title="Worker not found" />;
  const approved = new Set(s.runs.filter((r) => r.status !== "draft").map((r) => r.id));
  const slips = s.payslips
    .filter((p) => p.workerId === id && approved.has(p.runId))
    .map((p) => ({ p, run: s.runs.find((r) => r.id === p.runId)! }))
    .sort((a, b) => (a.run.payDate < b.run.payDate ? 1 : -1));
  let tenure: ReturnType<typeof casualTenureAlert> | null = null;
  const reviewDays = rulesFor(todayZM()).casualReviewAfterDays;
  if (w.type === "casual") {
    const first =
      s.register
        .filter((e) => e.workerId === id)
        .map((e) => e.date)
        .sort()[0] ?? w.startDate;
    if (first) tenure = casualTenureAlert(first, todayZM(), reviewDays);
  }

  return (
    <>
      <PageHeader
        title={name(w)}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={w.type === "casual" ? "sun" : "good"}>{w.type}</Badge>
            {!w.active && <Badge tone="bad">Left</Badge>}
            {w.jobTitle}
          </span>
        }
        action={
          <Button
            variant={w.active ? "danger" : "ghost"}
            onClick={() =>
              update((st) => {
                const x = st.workers.find((y) => y.id === id)!;
                x.active = !x.active;
                x.endDate = x.active ? null : todayZM();
                st.audit.unshift({ at: Date.now(), text: `${x.active ? "Reactivated" : "Marked as left"}: ${name(x)}` });
              })
            }
          >
            {w.active ? "Mark as left" : "Reactivate"}
          </Button>
        }
      />
      {tenure && tenure.level !== "ok" && (
        <div className="mb-4 rounded-2xl border border-sun bg-sun/20 p-4 text-sm">
          <strong>
            {w.firstName} has worked as a casual for {tenure.days} days.
          </strong>{" "}
          Casual work is meant to be temporary. Review whether they should move to a contract. (Review point: {reviewDays} days, to be
          confirmed by the accountant.)
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card title="Details">
          <WorkerForm
            key={id}
            worker={w}
            departments={departmentsOf(ctx.s)}
            onSave={(fd) => {
              const values = readWorker(fd, w);
              update((st) => {
                Object.assign(
                  st.workers.find((y) => y.id === id)!,
                  values,
                );
                st.audit.unshift({ at: Date.now(), text: `Updated ${values.firstName} ${values.lastName}` });
              });
              return "Saved";
            }}
          />
        </Card>
        <div className="space-y-4">
          {w.type !== "casual" && (
            <Card title="Every month">
              {items.length === 0 ? (
                <p className="text-sm text-muted">No regular allowances or deductions.</p>
              ) : (
                <ul className="mb-4 divide-y divide-line text-sm">
                  {items.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                      <div>
                        <div className="font-semibold">{i.label}</div>
                        <div className="text-xs text-muted">
                          {i.kind === "earning" ? (i.taxable ? "Allowance, taxable" : "Allowance, not taxed") : "Deduction"}
                          {i.balance !== null && (
                            <>
                              {" "}
                              · <Money n={i.balance} /> still owed
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Money n={i.kind === "earning" ? i.amount : -i.amount} className="font-bold" />
                        <button
                          className="text-xs font-bold text-danger"
                          onClick={() => update((st) => void (st.recurring.find((r) => r.id === i.id)!.active = false))}
                        >
                          Stop
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <form onSubmit={item.onSubmit} className="space-y-3 border-t border-line pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Type">
                    <Select id="ri-kind" name="kind">
                      <option value="earning">Allowance</option>
                      <option value="deduction">Deduction / loan</option>
                    </Select>
                  </Field>
                  <Field label="Amount (K)">
                    <Input id="ri-amount" name="amount" inputMode="decimal" required />
                  </Field>
                </div>
                <Field label="Name">
                  <Input id="ri-label" name="label" placeholder="Transport, Housing, Loan" required />
                </Field>
                <Field label="Loan: total owed (K)" hint="Optional. Repayments stop when it is paid off.">
                  <Input id="ri-balance" name="balance" inputMode="decimal" />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input id="ri-taxable" type="checkbox" name="taxable" defaultChecked className="h-5 w-5 accent-brand" /> Allowance is
                  taxable
                </label>
                <Button type="submit" variant="ghost" className="w-full">
                  Add
                </Button>
                {item.msg}
              </form>
            </Card>
          )}
          <Card title="Payslips">
            {slips.length === 0 ? (
              <p className="text-sm text-muted">No payslips yet.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {slips.map(({ p, run }) => (
                  <li key={p.id}>
                    <button
                      onClick={() => go({ name: "payslip", id: p.id })}
                      className="flex w-full justify-between gap-2 py-2 text-left hover:underline"
                    >
                      <span>
                        {longDate(run.payDate)} <span className="text-muted">· {run.reference}</span>
                      </span>
                      <Money n={p.result.net} className="font-bold" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

// ---------- register ----------

function Register({ ctx, date: dateParam }: { ctx: Ctx; date?: string }) {
  const { s, update, go } = ctx;
  const date = dateParam ?? todayZM();
  const casuals = s.workers.filter((w) => w.type === "casual" && w.active).sort((a, b) => a.firstName.localeCompare(b.firstName));
  const ws = weekStart(date);
  const week = s.register.filter((e) => e.date >= ws && e.date <= addDays(ws, 6));
  const today = new Map(s.register.filter((e) => e.date === date).map((e) => [e.workerId, e]));
  const owed = sum(
    casuals.map((w) =>
      sum(
        casualEarnings(
          week.filter((e) => e.workerId === w.id && !e.runId),
          { dailyRate: w.dailyRate, pieceRates: w.pieceRates, overtimeHourly: w.overtimeHourly },
        ).map((l) => l.amount),
      ),
    ),
  );
  const reg = useForm((fd) => {
    let present = 0;
    update((st) => {
      for (const w of casuals) {
        const existing = st.register.find((e) => e.workerId === w.id && e.date === date);
        if (existing?.runId) continue;
        const isPresent = fd.get(`p_${w.id}`) === "on";
        const units: Record<string, number> = {};
        for (const code of Object.keys(w.pieceRates)) {
          const q = Number(fd.get(`u_${w.id}_${code}`) || 0);
          if (q > 0) units[code] = q;
        }
        const ot = Number(fd.get(`o_${w.id}`) || 0);
        st.register = st.register.filter((e) => !(e.workerId === w.id && e.date === date));
        if (!isPresent && !Object.keys(units).length) continue;
        present++;
        st.register.push({
          workerId: w.id,
          date,
          present: isPresent,
          days: fd.get(`h_${w.id}`) === "on" ? 0.5 : 1,
          units,
          overtimeHours: ot > 0 ? ot : 0,
          runId: null,
        });
      }
      st.audit.unshift({ at: Date.now(), text: `Register saved for ${shortDate(date)}` });
    });
    return `Saved. ${present} worker${present === 1 ? "" : "s"} on the register for ${shortDate(date)}.`;
  });
  const quick = useForm((fd, form) => {
    const parts = String(fd.get("name") ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length < 2) throw new PayrollError("Enter first and last name");
    const phone = String(fd.get("phone") ?? "").trim();
    const msisdn = phone ? normalizeMsisdn(phone) : null;
    if (phone && !msisdn) throw new PayrollError("That phone number is not an Airtel, MTN or Zamtel number");
    const nrc = String(fd.get("nrc") ?? "").trim() || null;
    if (nrc && !/^\d{6}\/\d{2}\/\d$/.test(nrc)) throw new PayrollError("NRC should look like 123456/10/1");
    const dailyRate = parseK(fd.get("dailyRate"), "Daily rate", true);
    const w: Worker = {
      id: uid(),
      type: "casual",
      firstName: parts[0],
      lastName: parts.slice(1).join(" "),
      phone: msisdn,
      email: null,
      nrc,
      tpin: null,
      napsaNo: null,
      nhimaNo: null,
      jobTitle: null,
      startDate: date,
      endDate: null,
      payFrequency: "weekly",
      basicMonthly: 0,
      dailyRate,
      overtimeHourly: 0,
      pieceRates: {},
      payMethod: msisdn ? detectNetwork(msisdn)! : "cash",
      msisdn,
      bankName: null,
      accountNumber: null,
      exemptPaye: false,
      exemptNapsa: false,
      exemptNhima: false,
      active: true,
    };
    update((st) => {
      st.workers.push(w);
      st.register.push({ workerId: w.id, date, present: true, days: 1, units: {}, overtimeHours: 0, runId: null });
      st.audit.unshift({ at: Date.now(), text: `Quick-added ${name(w)}` });
    });
    form.reset();
    return `${name(w)} added and marked present.`;
  });

  return (
    <>
      <PageHeader
        art={<RegisterIllustration className="h-32 w-auto sm:h-36" />}
        title="Daily register"
        sub="Tick who worked. Pay them today, at the end of the week, or at month end."
        action={<Button onClick={() => go({ name: "runNew", kind: "casual", end: date })}>Pay casuals</Button>}
      />
      <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-white p-2 ring-1 ring-line">
        <Button
          variant="ghost"
          className="shrink-0 px-3"
          aria-label="Previous day"
          onClick={() => go({ name: "register", date: addDays(date, -1) })}
        >
          ←
        </Button>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
          <span className="hidden font-bold sm:inline">{shortDate(date)}</span>
          <Input
            id="reg-date"
            type="date"
            value={date}
            onChange={(e) => e.target.value && go({ name: "register", date: e.target.value })}
            className="min-w-0 max-w-48 flex-1"
            aria-label="Pick a date"
          />
        </div>
        <Button
          variant="ghost"
          className="shrink-0 px-3"
          aria-label="Next day"
          onClick={() => go({ name: "register", date: addDays(date, 1) })}
        >
          →
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card
          title={`${today.size} of ${casuals.length} working`}
          action={
            casuals.length > 0 && (
              <button
                className="text-sm font-bold text-brand-dark"
                onClick={() =>
                  update((st) => {
                    for (const w of casuals)
                      if (!st.register.some((e) => e.workerId === w.id && e.date === date))
                        st.register.push({ workerId: w.id, date, present: true, days: 1, units: {}, overtimeHours: 0, runId: null });
                  })
                }
              >
                Mark everyone present
              </button>
            )
          }
        >
          {casuals.length === 0 ? (
            <Empty title="No casual workers yet">Add one on the right. It takes about 30 seconds.</Empty>
          ) : (
            <form onSubmit={reg.onSubmit} key={`${date}-${s.register.length}`}>
              <ul className="divide-y divide-line">
                {casuals.map((w) => {
                  const e = today.get(w.id);
                  const paid = !!e?.runId;
                  return (
                    <li key={w.id} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            id={`p_${w.id}`}
                            type="checkbox"
                            name={`p_${w.id}`}
                            defaultChecked={e?.present ?? false}
                            disabled={paid}
                            className="h-7 w-7 shrink-0 accent-brand"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-bold">{name(w)}</span>
                            <span className="block text-xs text-muted">
                              {w.dailyRate ? `${formatK(w.dailyRate)} a day` : "Piece rate"} · paid {w.payFrequency}
                            </span>
                          </span>
                        </label>
                        {paid ? (
                          <Badge tone="good">Paid</Badge>
                        ) : (
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                            <input
                              id={`h_${w.id}`}
                              type="checkbox"
                              name={`h_${w.id}`}
                              defaultChecked={e?.days === 0.5}
                              className="h-5 w-5 accent-sun"
                            />{" "}
                            Half day
                          </label>
                        )}
                      </div>
                      {!paid && (Object.keys(w.pieceRates).length > 0 || w.overtimeHourly > 0) && (
                        <div className="mt-2 flex flex-wrap gap-3 pl-10">
                          {Object.entries(w.pieceRates).map(([code, p]) => (
                            <label key={code} className="flex items-center gap-1.5 text-xs font-semibold">
                              <Input
                                id={`u_${w.id}_${code}`}
                                name={`u_${w.id}_${code}`}
                                inputMode="decimal"
                                defaultValue={e?.units?.[code] ?? ""}
                                className="min-h-9 w-20 text-sm"
                              />
                              {p.label} at {formatK(p.rate)}
                            </label>
                          ))}
                          {w.overtimeHourly > 0 && (
                            <label className="flex items-center gap-1.5 text-xs font-semibold">
                              <Input
                                id={`o_${w.id}`}
                                name={`o_${w.id}`}
                                inputMode="decimal"
                                defaultValue={e?.overtimeHours || ""}
                                className="min-h-9 w-16 text-sm"
                              />
                              overtime hours
                            </label>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Button type="submit" className="mt-3 w-full">
                Save register
              </Button>
              {reg.msg}
            </form>
          )}
        </Card>
        <div className="space-y-4">
          <Card>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted">Owed for this week, not yet paid</div>
            <div className="mt-1 text-2xl font-extrabold">
              <Money n={owed} />
            </div>
            <div className="text-xs text-muted">Before PAYE, NAPSA and NHIMA. Week from {shortDate(ws)}.</div>
          </Card>
          <Card title="Quick add a casual">
            <form onSubmit={quick.onSubmit} className="space-y-3">
              <Field label="Full name">
                <Input id="qa-name" name="name" required placeholder="Mutale Chileshe" />
              </Field>
              <Field label="Phone (mobile money)">
                <Input id="qa-phone" name="phone" type="tel" inputMode="tel" placeholder="097 123 4567" />
              </Field>
              <Field label="NRC">
                <Input id="qa-nrc" name="nrc" placeholder="123456/10/1" />
              </Field>
              <Field label="Daily rate (K)">
                <Input id="qa-rate" name="dailyRate" inputMode="decimal" required placeholder="150" />
              </Field>
              <Button type="submit" className="w-full">
                Add and mark present
              </Button>
              {quick.msg}
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}

// ---------- pay runs ----------

function Runs({ ctx }: { ctx: Ctx }) {
  const { s, go } = ctx;
  const runs = [...s.runs].sort((a, b) => (a.payDate < b.payDate ? 1 : a.payDate > b.payDate ? -1 : b.createdAt - a.createdAt));
  return (
    <>
      <PageHeader
        art={<PayIllustration className="h-32 w-auto sm:h-36" />}
        title="Pay runs"
        sub="Monthly payroll for staff, and pay-outs for casual workers."
        action={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => go({ name: "runNew", kind: "casual" })}>
              Pay casuals
            </Button>
            <Button onClick={() => go({ name: "runNew", kind: "monthly" })}>Run monthly payroll</Button>
          </div>
        }
      />
      {runs.length === 0 ? (
        <Empty title="No pay runs yet" />
      ) : (
        <ul className="glass rise divide-y divide-line overflow-hidden rounded-3xl">
          {runs.map((r) => {
            const slips = s.payslips.filter((p) => p.runId === r.id);
            return (
              <li key={r.id}>
                <button
                  onClick={() => go({ name: "run", id: r.id })}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-white/70"
                >
                  <div>
                    <div className="font-bold">
                      {r.reference}{" "}
                      <span className="font-normal text-muted">· {r.kind === "monthly" ? "Monthly payroll" : "Casual workers"}</span>
                    </div>
                    <div className="text-sm text-muted">
                      Pay date {longDate(r.payDate)} · {slips.length} worker{slips.length === 1 ? "" : "s"}
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge tone={statusTone[r.status]}>{r.status}</Badge>
                    <div className="mt-1 font-bold">
                      <Money n={sum(slips.map((p) => p.result.net))} />
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function RunNew({ ctx, kind, end }: { ctx: Ctx; kind: "monthly" | "casual"; end?: string }) {
  const { s, update, go } = ctx;
  const today = todayZM();
  const month = today.slice(0, 7);
  const payDay = Math.min(s.business.payDay, Number(monthEnd(month).slice(8)));
  const casualEnd = end ?? today;
  const { onSubmit, msg } = useForm((fd) => {
    const str = (k: string) => String(fd.get(k) ?? "").trim();
    let run: Run;
    if (kind === "monthly") {
      const m = str("month");
      if (!/^\d{4}-\d{2}$/.test(m)) throw new PayrollError("Choose the month");
      if (s.runs.some((r) => r.kind === "monthly" && r.periodStart === `${m}-01`))
        throw new PayrollError(`There is already a monthly payroll for ${monthlyReference(m)}. Open it from Pay runs.`);
      run = {
        id: uid(),
        kind,
        periodStart: `${m}-01`,
        periodEnd: monthEnd(m),
        payDate: str("payDate"),
        reference: monthlyReference(m),
        status: "draft",
        createdAt: Date.now(),
      };
    } else {
      const a = str("start");
      const b = str("end");
      if (!a || !b || a > b) throw new PayrollError("Choose the days to pay for");
      run = {
        id: uid(),
        kind,
        periodStart: a,
        periodEnd: b,
        payDate: str("payDate") || b,
        reference: casualReference(b),
        status: "draft",
        createdAt: Date.now(),
      };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(run.payDate)) throw new PayrollError("Choose the pay date");
    update((st) => {
      st.runs.push(run);
      calculateRun(st, run.id);
      st.audit.unshift({ at: Date.now(), text: `Started ${run.reference}` });
    });
    go({ name: "run", id: run.id });
  });
  return kind === "casual" ? (
    <>
      <PageHeader
        art={<RegisterIllustration className="h-28 w-auto" />}
        title="Pay casual workers"
        sub="Pays every casual on the register for these days who has not been paid yet."
      />
      <Card className="max-w-lg">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <Input id="rn-start" type="date" name="start" defaultValue={weekStart(casualEnd)} required />
            </Field>
            <Field label="To">
              <Input id="rn-end" type="date" name="end" defaultValue={casualEnd} required />
            </Field>
          </div>
          <Field label="Pay date" hint="PAYE and NAPSA are worked out on everything paid to each worker this month.">
            <Input id="rn-pay" type="date" name="payDate" defaultValue={today} required />
          </Field>
          <Button type="submit" className="w-full">
            Calculate pay
          </Button>
          {msg}
        </form>
      </Card>
    </>
  ) : (
    <>
      <PageHeader
        art={<PayIllustration className="h-28 w-auto" />}
        title="Run monthly payroll"
        sub="Pays permanent and contract staff. Joiners and leavers are paid for the days they worked."
      />
      <Card className="max-w-lg">
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Month">
            <Input id="rn-month" type="month" name="month" defaultValue={month} required />
          </Field>
          <Field label="Pay date">
            <Input id="rn-pay2" type="date" name="payDate" defaultValue={`${month}-${String(payDay).padStart(2, "0")}`} required />
          </Field>
          <Button type="submit" className="w-full">
            Calculate payroll
          </Button>
          {msg}
        </form>
      </Card>
    </>
  );
}

function payslipMessage(w: Worker, business: string, period: string, net: number) {
  return `Hi ${w.firstName}, your payslip from ${business} for ${period} is ready. Net pay: ${formatK(net)}. Open it in the OnePayroll link we sent.`;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="rounded-lg bg-mist px-2.5 py-1.5"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(
          () => setDone(true),
          () => setDone(false),
        )
      }
    >
      {done ? "Copied" : label}
    </button>
  );
}

function SendLinks({ w, message }: { w: Worker; message: string }) {
  const msisdn = w.msisdn ?? w.phone;
  return (
    <div className="flex flex-wrap gap-1.5 text-xs font-bold">
      {msisdn && (
        <a
          href={`https://wa.me/${msisdn}?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-brand/15 px-2.5 py-1.5 text-brand-dark"
        >
          WhatsApp
        </a>
      )}
      <CopyButton text={message} label={msisdn ? "Copy SMS" : "Copy message"} />
    </div>
  );
}

function RunDetail({ ctx, id }: { ctx: Ctx; id: string }) {
  const { s, update, go } = ctx;
  const run = s.runs.find((r) => r.id === id);
  const files = useFileOffer();
  const [deleteAsk, setDeleteAsk] = useState(false);
  const approve = useForm((fd) => {
    if (String(fd.get("pin")) !== s.business.pin) throw new PayrollError("That PIN is not right");
    let sent = "";
    update((st) => {
      approveRun(st, id);
      sent = sendAfterApproval(st, id);
    });
    return sent ? `Approved. ${sent}` : "Approved";
  });
  const adj = useForm((fd, form) => {
    const label = String(fd.get("label") ?? "").trim();
    if (!label) throw new PayrollError("Say what it is for, like Overtime or Salary advance");
    const amount = parseK(fd.get("amount"), "Amount", true);
    const workerId = String(fd.get("workerId"));
    update((st) => {
      st.adjustments.push({
        id: uid(),
        runId: id,
        workerId,
        kind: fd.get("kind") === "deduction" ? "deduction" : "earning",
        label,
        amount,
        taxable: fd.get("taxable") === "on",
      });
      calculateRun(st, id);
    });
    form.reset();
    return `${label} added and payroll recalculated`;
  });
  if (!run) return <Empty title="Pay run not found" />;

  const rows = s.payslips
    .filter((p) => p.runId === id)
    .map((p) => ({ p, w: s.workers.find((x) => x.id === p.workerId)! }))
    .sort((a, b) => a.w.firstName.localeCompare(b.w.firstName));
  const t = (f: (r: (typeof rows)[number]["p"]["result"]) => number) => sum(rows.map((x) => f(x.p.result)));
  const totals = {
    gross: t((r) => r.gross),
    net: t((r) => r.net),
    paye: t((r) => r.paye),
    napsa: t((r) => r.napsaEmployee + r.napsaEmployer),
    nhima: t((r) => r.nhimaEmployee + r.nhimaEmployer),
    sdl: t((r) => r.sdl),
    cost: t((r) => r.employerCost),
  };
  const warnings = rows.flatMap(({ p, w }) => p.result.warnings.map((x) => `${name(w)}: ${x}`));
  const byMethod = new Map<string, { count: number; total: number }>();
  for (const { p } of rows) {
    const m = byMethod.get(p.payMethod) ?? { count: 0, total: 0 };
    byMethod.set(p.payMethod, { count: m.count + 1, total: m.total + p.result.net });
  }
  const period = runPeriod(run);
  const adjustments = s.adjustments.filter((a) => a.runId === id);

  const payoutFile = (method: string) => {
    const lines: PayoutLine[] = rows.map(({ p, w }) => ({
      workerName: name(w),
      method: p.payMethod,
      amount: p.result.net,
      reference: `Pay ${run.reference}`,
      msisdn: w.msisdn,
      bankName: w.bankName,
      accountNumber: w.accountNumber,
    }));
    try {
      files.offer(
        `${run.reference}-${method}.csv`,
        method === "bank" ? bankBulkFile(lines) : mobileMoneyBulkFile(method as Network, lines),
      );
    } catch (e) {
      approve.setMsg({ kind: "error", text: (e as Error).message });
    }
  };
  const registerFile = () => {
    const k = (n: number) => formatK(n, { symbol: false }).replace(/,/g, "");
    files.offer(
      `${run.reference}-register.csv`,
      toCsv([
        [
          "Worker",
          "NRC",
          "Type",
          "Pay",
          "Gross",
          "PAYE",
          "NAPSA (employee)",
          "NHIMA (employee)",
          "Other deductions",
          "Net pay",
          "NAPSA (employer)",
          "NHIMA (employer)",
          "SDL",
          "Paid to",
        ],
        ...rows.map(({ p, w }) => {
          const r = p.result;
          return [
            name(w),
            w.nrc ?? "",
            w.type,
            r.earnings.map((e) => `${e.label} ${k(e.amount)}`).join("; "),
            k(r.gross),
            k(r.paye),
            k(r.napsaEmployee),
            k(r.nhimaEmployee),
            k(r.otherDeductions),
            k(r.net),
            k(r.napsaEmployer),
            k(r.nhimaEmployer),
            k(r.sdl),
            payMethodLabel(p.payMethod),
          ];
        }),
      ]),
    );
  };

  return (
    <>
      {files.panel}
      <PageHeader
        title={run.reference}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[run.status]}>{run.status}</Badge>
            {run.kind === "monthly" ? "Monthly payroll" : "Casual workers"} · {period} · pay date {longDate(run.payDate)}
          </span>
        }
        action={
          run.status === "draft" && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" onClick={() => update((st) => void calculateRun(st, id))}>
                Recalculate
              </Button>
              {deleteAsk ? (
                <>
                  <Button
                    variant="danger"
                    onClick={() => {
                      update((st) => {
                        st.runs = st.runs.filter((r) => r.id !== id);
                        st.payslips = st.payslips.filter((p) => p.runId !== id);
                        st.adjustments = st.adjustments.filter((a) => a.runId !== id);
                      });
                      go({ name: "runs" });
                    }}
                  >
                    Yes, delete
                  </Button>
                  <Button variant="ghost" onClick={() => setDeleteAsk(false)}>
                    Keep
                  </Button>
                </>
              ) : (
                <Button variant="danger" onClick={() => setDeleteAsk(true)}>
                  Delete draft
                </Button>
              )}
            </div>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Take-home pay"
          value={<Money n={totals.net} />}
          sub={`${rows.length} worker${rows.length === 1 ? "" : "s"}`}
          tone="sun"
        />
        <Stat label="Gross pay" value={<Money n={totals.gross} />} />
        <Stat label="PAYE" value={<Money n={totals.paye} />} sub="To ZRA by the 10th" />
        <Stat
          label="Total cost to you"
          value={<Money n={totals.cost} />}
          sub={
            <>
              NAPSA <Money n={totals.napsa} /> · NHIMA <Money n={totals.nhima} /> · SDL <Money n={totals.sdl} />
            </>
          }
        />
      </div>
      {warnings.length > 0 && (
        <div className="mb-4 rounded-2xl border border-sun bg-sun/20 p-4 text-sm">
          <strong>Check before approving:</strong>
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card title="Payslips">
          {rows.length === 0 ? (
            <Empty title="Nobody to pay">
              {run.kind === "casual" ? "No unpaid days on the register for these dates." : "Add permanent or contract staff first."}
            </Empty>
          ) : (
            <>
              <ul className="divide-y divide-line sm:hidden">
                {rows.map(({ p, w }) => {
                  const r = p.result;
                  return (
                    <li key={p.id} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <button onClick={() => go({ name: "payslip", id: p.id })} className="min-w-0 text-left font-bold hover:underline">
                          {name(w)}
                          <span className="block truncate text-xs font-normal text-muted">{r.earnings.map((e) => e.label).join(", ")}</span>
                        </button>
                        <Money n={r.net} className="font-extrabold" />
                      </div>
                      <div className="mt-1 text-xs text-muted">
                        Gross <Money n={r.gross} /> · PAYE <Money n={r.paye} /> · NAPSA <Money n={r.napsaEmployee} /> · NHIMA{" "}
                        <Money n={r.nhimaEmployee} />
                        {r.otherDeductions > 0 && (
                          <>
                            {" "}
                            · Other <Money n={r.otherDeductions} />
                          </>
                        )}
                      </div>
                      {run.status !== "draft" && (
                        <div className="mt-2">
                          <SendLinks w={w} message={payslipMessage(w, s.business.name, period, r.net)} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                      <th className="px-2 py-2">Worker</th>
                      <th className="px-2 py-2 text-right">Gross</th>
                      <th className="px-2 py-2 text-right">PAYE</th>
                      <th className="px-2 py-2 text-right">NAPSA</th>
                      <th className="px-2 py-2 text-right">NHIMA</th>
                      <th className="px-2 py-2 text-right">Other</th>
                      <th className="px-2 py-2 text-right">Net</th>
                      <th className="px-2 py-2">Send</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ p, w }) => {
                      const r = p.result;
                      return (
                        <tr key={p.id} className="border-b border-line/60 align-top">
                          <td className="px-2 py-2.5">
                            <button onClick={() => go({ name: "payslip", id: p.id })} className="text-left font-bold hover:underline">
                              {name(w)}
                            </button>
                            <div className="text-xs text-muted">{r.earnings.map((e) => e.label).join(", ")}</div>
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Money n={r.gross} />
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Money n={r.paye} />
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Money n={r.napsaEmployee} />
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Money n={r.nhimaEmployee} />
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Money n={r.otherDeductions} />
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold">
                            <Money n={r.net} />
                          </td>
                          <td className="px-2 py-2.5">
                            {run.status === "draft" ? (
                              <span className="text-xs text-muted">After approval</span>
                            ) : (
                              <SendLinks w={w} message={payslipMessage(w, s.business.name, period, r.net)} />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
        <div className="space-y-4">
          {run.status === "draft" ? (
            <>
              <Card title="Approve">
                <p className="mb-3 text-sm text-muted">
                  Check the payslips, then enter your PIN ({s.business.pin} in this test). After approval the numbers are locked.
                </p>
                <form onSubmit={approve.onSubmit} className="space-y-3">
                  <Field label="Approval PIN">
                    <Input id="ap-pin" name="pin" type="password" inputMode="numeric" autoComplete="off" required />
                  </Field>
                  <Button type="submit" variant="dark" className="w-full">
                    Approve payroll
                  </Button>
                  {approve.msg}
                </form>
              </Card>
              {rows.length > 0 && (
                <Card title="Add overtime, bonus or advance">
                  <form onSubmit={adj.onSubmit} className="space-y-3">
                    <Field label="Worker">
                      <Select id="adj-worker" name="workerId" required>
                        {rows.map(({ w }) => (
                          <option key={w.id} value={w.id}>
                            {name(w)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Type">
                        <Select id="adj-kind" name="kind">
                          <option value="earning">Extra pay</option>
                          <option value="deduction">Deduction</option>
                        </Select>
                      </Field>
                      <Field label="Amount (K)">
                        <Input id="adj-amount" name="amount" inputMode="decimal" required />
                      </Field>
                    </div>
                    <Field label="What for">
                      <Input id="adj-label" name="label" placeholder="Overtime, Bonus, Salary advance" required />
                    </Field>
                    <label className="flex items-center gap-2 text-sm">
                      <input id="adj-taxable" type="checkbox" name="taxable" defaultChecked className="h-5 w-5 accent-brand" /> Extra pay is
                      taxable
                    </label>
                    <Button type="submit" variant="ghost" className="w-full">
                      Add and recalculate
                    </Button>
                    {adj.msg}
                  </form>
                  {adjustments.length > 0 && (
                    <ul className="mt-4 divide-y divide-line border-t border-line text-sm">
                      {adjustments.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                          <span>
                            {s.workers.find((w) => w.id === a.workerId)?.firstName}: {a.label}
                          </span>
                          <span className="flex items-center gap-2">
                            <Money n={a.kind === "earning" ? a.amount : -a.amount} className="font-semibold" />
                            <button
                              className="text-xs font-bold text-danger"
                              onClick={() =>
                                update((st) => {
                                  st.adjustments = st.adjustments.filter((x) => x.id !== a.id);
                                  calculateRun(st, id);
                                })
                              }
                            >
                              Remove
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}
            </>
          ) : (
            <Card title="Pay your workers">
              <div className="-mt-2 mb-2 flex items-center gap-3 rounded-2xl bg-brand/10 p-2 pr-3">
                <CelebrateIllustration className="h-20 w-auto shrink-0" />
                <p className="text-sm font-bold text-forest">
                  {run.status === "paid" ? "Everyone is paid. Nice work." : "Payroll approved. Now send the money."}
                </p>
              </div>
              <p className="mb-3 text-sm text-muted">
                Get a bulk payment file for each wallet or bank, and upload it in your business account. Live payouts switch on once the
                payment partner is connected.
              </p>
              <ul className="space-y-2">
                {[...byMethod.entries()].map(([method, v]) => (
                  <li key={method} className="flex items-center justify-between gap-2 rounded-xl bg-mist p-3 text-sm">
                    <div>
                      <div className="font-bold">{payMethodLabel(method)}</div>
                      <div className="text-xs text-muted">
                        {v.count} worker{v.count === 1 ? "" : "s"} · <Money n={v.total} />
                      </div>
                    </div>
                    {method in NETWORK_NAMES || method === "bank" ? (
                      <Button variant="ghost" className="min-h-9 px-3 text-xs" onClick={() => payoutFile(method)}>
                        {method === "bank" ? "Bank file" : `${NETWORK_NAMES[method as Network].split(" ")[0]} file`}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted">Pay in cash</span>
                    )}
                  </li>
                ))}
              </ul>
              <Button variant="ghost" className="mt-3 min-h-9 px-3 text-xs" onClick={registerFile}>
                Payroll register (Excel)
              </Button>
              <div className="mt-3 rounded-2xl bg-white/60 p-3 ring-1 ring-white">
                <p className="mb-2 text-xs font-bold text-muted">All {rows.length} payslips in one PDF, one page each, ready to print</p>
                <PayslipActions
                  compact
                  docs={() => rows.map(({ p }) => slipDoc(s, p))}
                  filename={`payslips-${run.reference.toLowerCase()}.pdf`}
                />
              </div>
              {approve.msg}
              {run.status === "approved" ? (
                <Button
                  variant="dark"
                  className="mt-4 w-full"
                  onClick={() =>
                    update((st) => {
                      st.runs.find((r) => r.id === id)!.status = "paid";
                      st.audit.unshift({ at: Date.now(), text: `Marked ${run.reference} as paid` });
                    })
                  }
                >
                  Mark everyone as paid
                </Button>
              ) : (
                <p className="mt-4 rounded-xl bg-brand/15 p-3 text-center text-sm font-bold text-brand-dark">Everyone has been paid</p>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

// ---------- payslip ----------

function Row({ label, value, strong, muted }: { label: string; value: number; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cx("flex justify-between gap-4 py-1.5", strong && "font-extrabold", muted && "text-muted")}>
      <span>{label}</span>
      <span className="tabular-nums">{formatK(value)}</span>
    </div>
  );
}

function PayslipView({ ctx, id }: { ctx: Ctx; id: string }) {
  const { s, go } = ctx;
  const p = s.payslips.find((x) => x.id === id);
  if (!p) return <Empty title="Payslip not found" />;
  const run = s.runs.find((r) => r.id === p.runId)!;
  const w = s.workers.find((x) => x.id === p.workerId)!;
  const r = p.result;
  return (
    <main className="min-h-full pb-8 pt-4 pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))]">
      <div className="no-print mx-auto mb-3 flex max-w-xl items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => go({ name: "run", id: run.id })}>
          ← {run.reference}
        </Button>
        <span className="text-xs text-muted">What {w.firstName} sees on their phone</span>
      </div>
      <article className="glass mx-auto max-w-xl overflow-hidden rounded-3xl bg-white/90 print:rounded-none print:border-0 print:shadow-none">
        <header className="bg-forest px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-brand">Payslip</div>
              <h1 className="mt-1 text-xl font-extrabold">{s.business.name}</h1>
              {s.business.tpin && <div className="text-xs text-white/70">TPIN {s.business.tpin}</div>}
            </div>
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-b from-[#6ae6a1] to-brand shadow-[inset_0_1px_0_rgba(255,255,255,.7)]">
              <Mark className="h-10 w-10" />
            </span>
          </div>
        </header>
        <div className="h-1 bg-sun" />
        <div className="space-y-5 p-6 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs font-semibold uppercase text-muted">Employee</div>
              <div className="font-bold">{name(w)}</div>
              {w.jobTitle && <div className="text-muted">{w.jobTitle}</div>}
              {w.nrc && <div className="text-muted">NRC {w.nrc}</div>}
              {w.napsaNo && <div className="text-muted">NAPSA {w.napsaNo}</div>}
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold uppercase text-muted">Period</div>
              <div className="font-bold">{runPeriod(run)}</div>
              <div className="text-muted">Paid {longDate(run.payDate)}</div>
              <div className="text-muted">
                {payMethodLabel(p.payMethod)}
                {w.msisdn ? ` ${formatMsisdn(w.msisdn)}` : ""}
              </div>
            </div>
          </div>
          <section>
            <h2 className="mb-1 border-b border-line pb-1 font-bold">Earnings</h2>
            {r.earnings.map((e) => (
              <Row key={e.code} label={e.label + (e.taxable === false ? " (not taxed)" : "")} value={e.amount} />
            ))}
            <Row label="Gross pay" value={r.gross} strong />
          </section>
          <section>
            <h2 className="mb-1 border-b border-line pb-1 font-bold">Deductions</h2>
            <Row label="PAYE" value={r.paye} />
            <Row label="NAPSA (5%)" value={r.napsaEmployee} />
            <Row label="NHIMA (1%)" value={r.nhimaEmployee} />
            {r.deductions.map((d) => (
              <Row key={d.code} label={d.label} value={d.amount} />
            ))}
            <Row label="Total deductions" value={r.totalDeductions} strong />
          </section>
          <div className="flex items-center justify-between rounded-2xl bg-sun/30 px-4 py-3">
            <span className="font-bold">Net pay</span>
            <span className="text-2xl font-extrabold tabular-nums">{formatK(r.net)}</span>
          </div>
          {r.payeSlices.length > 1 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-bold text-muted">How PAYE was worked out</summary>
              <div className="mt-2 space-y-1">
                {r.payeSlices.map((sl) => (
                  <div key={sl.from} className="flex justify-between gap-2 text-muted">
                    <span>
                      {formatK(sl.from)} to {formatK(sl.to)} at {sl.rate / 100}%
                    </span>
                    <span className="tabular-nums">{formatK(sl.tax)}</span>
                  </div>
                ))}
                {r.monthToDateAfter.gross !== r.gross && (
                  <p className="text-muted">
                    Worked out on all pay this month ({formatK(r.monthToDateAfter.gross)}), less PAYE already taken.
                  </p>
                )}
              </div>
            </details>
          )}
          <section className="text-xs">
            <h2 className="mb-1 font-bold text-muted">Paid by your employer on top of your pay</h2>
            <Row label="NAPSA employer share" value={r.napsaEmployer} muted />
            <Row label="NHIMA employer share" value={r.nhimaEmployer} muted />
          </section>
          <div className="border-t border-line pt-4">
            <PayslipActions docs={() => [slipDoc(s, p)]} filename={payslipFileName(name(w), run.reference)} />
            <p className="mt-3 text-xs text-muted">Ref {run.reference} · Made with OnePayroll by One Digital</p>
          </div>
        </div>
      </article>
    </main>
  );
}

/** Download as PDF, or print. In this preview printing can be blocked, so the PDF is the fallback. */
function PayslipActions({ docs, filename, compact }: { docs: () => PayslipDoc[]; filename: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const download = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await savePdf(filename, await payslipsPdf(docs()));
      setMsg(r === "saved" ? { kind: "ok", text: `Saved ${filename}` } : { kind: "error", text: "The download was cancelled." });
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const print = async () => {
    setMsg(null);
    if (!(await tryPrint()))
      setMsg({ kind: "error", text: "Printing is blocked in this preview. Download the PDF and print it from your phone or computer." });
  };
  const size = compact ? "min-h-9 px-3 text-xs" : "";
  return (
    <div className="no-print">
      <div className={cx("grid gap-2", compact ? "grid-cols-2 sm:flex" : "grid-cols-2")}>
        <Button className={size} onClick={download} disabled={busy}>
          <Icon d={ICONS.download} />
          {busy ? "Making PDF…" : compact ? "Payslips PDF" : "Save PDF"}
        </Button>
        <Button variant="dark" className={size} onClick={print}>
          <Icon d={ICONS.print} />
          Print
        </Button>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </div>
  );
}

// ---------- returns ----------

function Returns({ ctx, month: m }: { ctx: Ctx; month?: string }) {
  const { s, go } = ctx;
  const files = useFileOffer();
  const today = todayZM();
  const month = m ?? dueMonthFor(today);
  const rows = returnRows(s, month);
  const sm = statutorySummary(month, rows);
  const daysLeft = daysBetween(today, sm.dueDate) - 1;
  const clean = rows.map((r) => ({ ...r, nrc: r.nrc?.startsWith("id:") ? null : r.nrc }));
  const lines = [
    { label: "PAYE", to: "ZRA", value: sm.paye, make: payeReturnCsv, note: `TPIN ${s.business.tpin}` },
    {
      label: "NAPSA",
      to: "NAPSA",
      value: sm.napsaEmployee + sm.napsaEmployer,
      make: napsaScheduleCsv,
      note: "Employee and employer share, 5% each",
    },
    {
      label: "NHIMA",
      to: "NHIMA",
      value: sm.nhimaEmployee + sm.nhimaEmployer,
      make: nhimaScheduleCsv,
      note: "Employee and employer share, 1% each",
    },
    { label: "Skills Development Levy", to: "ZRA", value: sm.sdl, make: null, note: "0.5% of gross pay, paid by you" },
  ];
  return (
    <>
      {files.panel}
      <PageHeader
        art={<ReturnsIllustration className="h-32 w-auto sm:h-36" />}
        title="Returns"
        sub={`What you owe for ${monthName(month)}, from approved payrolls.`}
        action={
          <Input
            id="ret-month"
            type="month"
            value={month}
            onChange={(e) => e.target.value && go({ name: "returns", month: e.target.value })}
            className="w-auto"
            aria-label="Month"
          />
        }
      />
      <div className={cx("mb-4 rounded-2xl p-5", daysLeft < 0 && sm.totalToRemit ? "bg-danger/10" : "bg-sun/25")}>
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">Total to pay by {longDate(sm.dueDate)}</div>
        <div className="mt-1 text-3xl font-extrabold">
          <Money n={sm.totalToRemit} />
        </div>
        <div className="mt-1 text-sm font-semibold">
          {sm.totalToRemit === 0
            ? "Nothing due yet for this month. Approve a payroll to see it here."
            : daysLeft < 0
              ? `Due date has passed (${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago).`
              : daysLeft === 0
                ? "Due today."
                : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`}
        </div>
        <div className="mt-1 text-xs text-muted">
          {sm.workers} worker{sm.workers === 1 ? "" : "s"} · gross pay <Money n={sm.gross} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {lines.map((l) => (
          <Card key={l.label}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-bold">{l.label}</div>
                <div className="text-xs text-muted">
                  Pay to {l.to} · {l.note}
                </div>
              </div>
              <div className="text-xl font-extrabold">
                <Money n={l.value} />
              </div>
            </div>
            {l.make && sm.workers > 0 && (
              <Button
                variant="ghost"
                className="mt-3 min-h-9 px-3 text-xs"
                onClick={() => files.offer(`${l.label.toLowerCase()}-${month}.csv`, l.make!(clean))}
              >
                {l.label} schedule
              </Button>
            )}
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Schedules are spreadsheets to copy into the ZRA, NAPSA and NHIMA portals. Exact upload formats will be matched to each portal before
        launch.
      </p>
    </>
  );
}

// ---------- reports and sending ----------

const MONTH_REPORTS = ["payroll-summary", "whats-due", "paye-return", "napsa-return", "nhima-return"] as const;
const RUN_REPORTS = ["payroll-register", "payment-list", "payslips"] as const;
type ReportKind = (typeof MONTH_REPORTS)[number] | (typeof RUN_REPORTS)[number] | "management";
type ReportSpec = { kind: ReportKind; month?: string; runId?: string };
const REPORT_INFO: Record<ReportKind, { title: string; about: string }> = {
  management: { title: "Management report", about: "Every report for the month in one pack, with the headline figures first" },
  "payroll-summary": { title: "Payroll summary", about: "Every pay run in the month with totals" },
  "whats-due": { title: "What is due", about: "PAYE, NAPSA, NHIMA and SDL to pay by the 10th" },
  "paye-return": { title: "PAYE return", about: "For ZRA, one line per employee" },
  "napsa-return": { title: "NAPSA return", about: "Pension contributions, employee and employer" },
  "nhima-return": { title: "NHIMA return", about: "Health insurance contributions" },
  "payroll-register": { title: "Payroll register", about: "Everyone's pay and deductions in this run" },
  "payment-list": { title: "Payment list", about: "Who gets paid where, for the bank or wallets" },
  payslips: { title: "Payslips", about: "Every worker's payslip, one page each" },
};
const CHANNEL_LABEL = { email: "Email", sms: "SMS", whatsapp: "WhatsApp" } as const;
type Channel = keyof typeof CHANNEL_LABEL;

const reportBusiness = (s: State): ReportBusiness => ({
  name: s.business.name,
  tpin: s.business.tpin,
  napsaNo: s.business.napsaNo,
  nhimaNo: s.business.nhimaNo,
});
const reportRun = (r: Run): ReportRun => ({
  reference: r.reference,
  kindLabel: r.kind === "monthly" ? "Monthly payroll" : "Casual workers",
  period: runPeriod(r),
  payDate: longDate(r.payDate),
  status: r.status,
});

function buildTable(s: State, spec: ReportSpec): ReportTable | null {
  const b = reportBusiness(s);
  if (spec.runId) {
    const run = s.runs.find((r) => r.id === spec.runId);
    if (!run) return null;
    const lines = s.payslips
      .filter((p) => p.runId === run.id)
      .map((p) => {
        const w = s.workers.find((x) => x.id === p.workerId)!;
        return {
          name: name(w),
          nrc: w.nrc,
          department: w.department,
          paidTo: payMethodLabel(p.payMethod),
          account:
            p.payMethod === "bank" ? [w.bankName, w.accountNumber].filter(Boolean).join(" ") : w.msisdn ? formatMsisdn(w.msisdn) : null,
          result: p.result,
        };
      })
      .sort((x, y) => x.name.localeCompare(y.name));
    if (spec.kind === "payroll-register") return payrollRegister(b, reportRun(run), lines);
    if (spec.kind === "payment-list") return paymentList(b, reportRun(run), lines);
    return null;
  }
  const month = spec.month!;
  const label = monthName(month);
  const rows = returnRows(s, month).map((r) => ({ ...r, nrc: r.nrc?.startsWith("id:") ? null : r.nrc }));
  const sm = statutorySummary(month, rows);
  const due = longDate(sm.dueDate);
  if (spec.kind === "payroll-summary") {
    const runs = s.runs
      .filter((r) => s.payslips.some((p) => p.runId === r.id && p.taxMonth === month))
      .sort((a, b2) => (a.payDate < b2.payDate ? -1 : 1));
    return payrollSummary(
      b,
      label,
      month,
      runs.map((r) => ({
        ...reportRun(r),
        results: s.payslips.filter((p) => p.runId === r.id && p.taxMonth === month).map((p) => p.result),
      })),
    );
  }
  if (spec.kind === "whats-due") return whatIsDue(b, label, due, sm);
  if (spec.kind === "paye-return") return payeReturn(b, label, month, due, rows);
  if (spec.kind === "napsa-return") return napsaReturn(b, label, month, due, rows);
  if (spec.kind === "nhima-return") return nhimaReturn(b, label, month, due, rows);
  return null;
}

const prevMonthOf = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
};

/** Every report for a month in one pack: headline figures, departments, runs, returns. */
function buildPack(s: State, month: string): ManagementPack {
  const runs: PackRun[] = s.runs
    .filter((r) => s.payslips.some((p) => p.runId === r.id && p.taxMonth === month))
    .sort((a, b) => (a.payDate < b.payDate ? -1 : a.payDate > b.payDate ? 1 : a.createdAt - b.createdAt))
    .map((r) => ({
      run: reportRun(r),
      lines: s.payslips
        .filter((p) => p.runId === r.id && p.taxMonth === month)
        .map((p) => {
          const w = s.workers.find((x) => x.id === p.workerId)!;
          return {
            name: name(w),
            nrc: w.nrc,
            department: w.department,
            type: w.type,
            paidTo: payMethodLabel(p.payMethod),
            account:
              p.payMethod === "bank" ? [w.bankName, w.accountNumber].filter(Boolean).join(" ") : w.msisdn ? formatMsisdn(w.msisdn) : null,
            result: p.result,
          };
        })
        .sort((x, y) => x.name.localeCompare(y.name)),
    }));
  const before = prevMonthOf(month);
  const prev = s.payslips.filter((p) => p.taxMonth === before);
  const rows = returnRows(s, month).map((r) => ({ ...r, nrc: r.nrc?.startsWith("id:") ? null : r.nrc }));
  return managementPack({
    business: reportBusiness(s),
    month,
    monthLabel: monthName(month),
    due: longDate(statutorySummary(month, rows).dueDate),
    runs,
    returnRows: rows,
    previous: prev.length
      ? {
          monthLabel: monthName(before),
          gross: prev.reduce((a, p) => a + p.result.gross, 0),
          employerCost: prev.reduce((a, p) => a + p.result.employerCost, 0),
          people: new Set(prev.map((p) => p.workerId)).size,
        }
      : undefined,
  });
}

async function buildPdf(s: State, spec: ReportSpec): Promise<{ filename: string; bytes: Uint8Array } | null> {
  if (spec.kind === "management")
    return { filename: `management-report-${spec.month}.pdf`, bytes: await managementPdf(buildPack(s, spec.month!), longDate(todayZM())) };
  if (spec.kind === "payslips") {
    const run = s.runs.find((r) => r.id === spec.runId);
    if (!run || run.status === "draft") return null;
    const docs = s.payslips.filter((p) => p.runId === run.id).map((p) => slipDoc(s, p));
    return { filename: `payslips-${run.reference.toLowerCase()}.pdf`, bytes: await payslipsPdf(docs) };
  }
  const t = buildTable(s, spec);
  return t && { filename: reportFileName(t, "pdf"), bytes: await reportPdf(t) };
}

const specFile = (s: State, spec: ReportSpec) => {
  if (spec.kind === "management") return `management-report-${spec.month}.pdf`;
  if (spec.kind === "payslips") {
    const run = s.runs.find((r) => r.id === spec.runId);
    return `payslips-${run?.reference.toLowerCase() ?? "run"}.pdf`;
  }
  const t = buildTable(s, spec);
  return t ? reportFileName(t, "pdf") : "report.pdf";
};

function outbox(st: State, m: Omit<OutboxMessage, "id" | "at">) {
  st.outbox.unshift({ ...m, id: uid(), at: Date.now() });
  st.outbox.splice(60);
}

/** Everyone in a run gets their payslip on each channel they can be reached on. Returns a summary line. */
function sendPayslipsTo(st: State, runId: string, channels: Channel[], trigger: "manual" | "auto"): string {
  const run = st.runs.find((r) => r.id === runId)!;
  const period = runPeriod(run);
  let n = 0;
  const skipped: string[] = [];
  for (const p of st.payslips.filter((x) => x.runId === runId)) {
    const w = st.workers.find((x) => x.id === p.workerId)!;
    const phone = w.msisdn ?? (w.phone ? normalizeMsisdn(w.phone) : null);
    for (const channel of channels) {
      const to = channel === "email" ? w.email : phone;
      if (!to) {
        skipped.push(`${name(w)} (no ${channel === "email" ? "email" : "phone"})`);
        continue;
      }
      outbox(st, {
        channel,
        to: channel === "email" ? to : formatMsisdn(to),
        toName: name(w),
        subject: channel === "email" ? `Your payslip from ${st.business.name} for ${period}` : null,
        body: payslipMessage(w, st.business.name, period, p.result.net),
        attachments: channel === "email" ? [payslipFileName(name(w), run.reference)] : [],
        trigger,
      });
      n++;
    }
  }
  return `${n} payslip message${n === 1 ? "" : "s"} added to the outbox${skipped.length ? `. Skipped: ${skipped.join(", ")}` : ""}.`;
}

function emailReportsTo(st: State, to: string, specs: ReportSpec[], trigger: "manual" | "auto") {
  const titles = specs.map((sp) => REPORT_INFO[sp.kind].title);
  outbox(st, {
    channel: "email",
    to,
    toName: null,
    subject: `${st.business.name}: ${titles.join(", ")}`,
    body: `Attached from ${st.business.name}: ${titles.join(", ")}.`,
    attachments: specs.map((sp) => specFile(st, sp)),
    trigger,
  });
}

/** What the business has switched on to happen when a pay run is approved. */
function sendAfterApproval(st: State, runId: string): string {
  const b = st.business;
  const channels = (["whatsapp", "sms", "email"] as Channel[]).filter(
    (c) => ({ whatsapp: b.autoPayslipWhatsapp, sms: b.autoPayslipSms, email: b.autoPayslipEmail })[c],
  );
  const parts: string[] = [];
  if (channels.length) {
    sendPayslipsTo(st, runId, channels, "auto");
    parts.push(`Payslips sent by ${channels.map((c) => CHANNEL_LABEL[c]).join(" and ")}`);
  }
  if (b.autoReportsEmail && b.reportsEmail) {
    emailReportsTo(
      st,
      b.reportsEmail,
      RUN_REPORTS.map((kind) => ({ kind, runId })),
      "auto",
    );
    parts.push("reports emailed to your accountant");
  }
  return parts.length ? `${parts.join(", ")} (see the outbox in Reports).` : "";
}

function ReportRow({ ctx, spec, disabled, onPrint }: { ctx: Ctx; spec: ReportSpec; disabled?: string; onPrint: () => void }) {
  const { s, update } = ctx;
  const info = REPORT_INFO[spec.kind];
  const files = useFileOffer();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const small = "min-h-9 px-3 text-xs";
  const pdf = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const f = await buildPdf(s, spec);
      if (!f) return setMsg({ kind: "error", text: "Nothing to show yet." });
      const r = await savePdf(f.filename, f.bytes);
      setMsg(r === "saved" ? { kind: "ok", text: `Saved ${f.filename}` } : { kind: "error", text: "The download was cancelled." });
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const email = useForm((fd) => {
    const to = String(fd.get("to") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new PayrollError("Enter a valid email address");
    update((st) => emailReportsTo(st, to, [spec], "manual"));
    return `Added to the outbox for ${to}. In the test drive nothing is really sent.`;
  });
  return (
    <li className="rounded-2xl bg-white/60 p-3 ring-1 ring-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold">{info.title}</div>
          <div className="text-xs text-muted">{disabled ?? info.about}</div>
        </div>
        {!disabled && (
          <div className="flex flex-wrap gap-1.5">
            <Button className={small} onClick={pdf} disabled={busy}>
              <Icon d={ICONS.download} />
              {busy ? "…" : "PDF"}
            </Button>
            <Button variant="dark" className={small} onClick={onPrint}>
              <Icon d={ICONS.print} />
              Print
            </Button>
            {spec.kind !== "payslips" && (
              <Button
                variant="ghost"
                className={small}
                onClick={() => {
                  const t = buildTable(s, spec);
                  if (t) files.offer(reportFileName(t, "csv"), reportCsv(t).replace(/^﻿/, ""));
                }}
              >
                Excel
              </Button>
            )}
          </div>
        )}
      </div>
      {!disabled && (
        <>
          <button className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand-dark" onClick={() => setEmailOpen((o) => !o)}>
            <Icon d={ICONS.mail} className="h-3.5 w-3.5" /> Email this report
          </button>
          {emailOpen && (
            <form onSubmit={email.onSubmit} className="mt-2">
              <div className="flex gap-2">
                <Input name="to" type="email" required defaultValue={s.business.reportsEmail ?? ""} aria-label="Email address" />
                <Button type="submit" className="shrink-0">
                  Send
                </Button>
              </div>
              {email.msg}
            </form>
          )}
        </>
      )}
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {files.panel}
    </li>
  );
}

function ManagementCard({ ctx, month, onPrint }: { ctx: Ctx; month: string; onPrint: () => void }) {
  const { s, update } = ctx;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const mail = useForm((fd) => {
    const to = String(fd.get("to") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new PayrollError("Enter a valid email address");
    update((st) => emailReportsTo(st, to, [{ kind: "management", month }], "manual"));
    return `Added to the outbox for ${to}. In the test drive nothing is really sent.`;
  });
  const pdf = async () => {
    setBusy(true);
    const f = await buildPdf(s, { kind: "management", month });
    setBusy(false);
    if (f && (await savePdf(f.filename, f.bytes)) === "saved") setMsg(`Saved ${f.filename}.`);
  };
  return (
    <section className="glass rise mb-4 rounded-3xl p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="icon-chip sun h-12 w-12 shrink-0 rounded-2xl" aria-hidden="true">
            <Icon d={ICONS.chart} className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold">Management report · {monthName(month)}</h2>
            <p className="text-sm text-muted">
              Every report for the month in one pack: headline figures, cost by department, payroll, payments, returns and what is due.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button onClick={onPrint}>
            <Icon d={ICONS.print} />
            Print
          </Button>
          <Button variant="dark" onClick={pdf} disabled={busy}>
            <Icon d={ICONS.download} />
            {busy ? "Making PDF…" : "PDF"}
          </Button>
        </div>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer list-none text-xs font-bold text-brand-dark">
          <span className="inline-flex items-center gap-1">
            <Icon d={ICONS.mail} className="h-3.5 w-3.5" /> Email this report
          </span>
        </summary>
        <form onSubmit={mail.onSubmit} className="mt-2 flex max-w-md gap-2">
          <Input
            name="to"
            type="email"
            required
            defaultValue={s.business.reportsEmail ?? ""}
            placeholder="name@example.co.zm"
            aria-label="Email address"
          />
          <Button type="submit" className="shrink-0">
            Send
          </Button>
        </form>
        {mail.msg}
      </details>
      {msg && (
        <div className="mt-2">
          <Notice kind="ok">{msg}</Notice>
        </div>
      )}
    </section>
  );
}

function Reports({ ctx, month: m, runId }: { ctx: Ctx; month?: string; runId?: string }) {
  const { s, go, update } = ctx;
  const month = m ?? dueMonthFor(todayZM());
  const runs = [...s.runs].sort((a, b) => (a.payDate < b.payDate ? 1 : a.payDate > b.payDate ? -1 : b.createdAt - a.createdAt));
  const run = runs.find((r) => r.id === runId) ?? runs[0];
  const back: View = { name: "reports", month, runId: run?.id };
  const [pdfMsg, setPdfMsg] = useState<string | null>(null);
  const print = async (spec: ReportSpec) => {
    if (spec.kind !== "payslips") return go({ name: "print", spec, back });
    // Payslips print best from their PDF, one page per worker.
    const f = await buildPdf(s, spec);
    if (f && (await savePdf(f.filename, f.bytes)) === "saved") setPdfMsg(`Saved ${f.filename}. Open it to print, one page per worker.`);
  };
  const send = useForm((fd) => {
    const channels = (["whatsapp", "sms", "email"] as Channel[]).filter((c) => fd.get(c) === "on");
    if (!channels.length) throw new PayrollError("Tick at least one way to send");
    let out = "";
    update((st) => (out = sendPayslipsTo(st, run!.id, channels, "manual")));
    return `${out} In the test drive nothing is really sent.`;
  });
  const auto = [
    s.business.autoPayslipWhatsapp && "WhatsApp",
    s.business.autoPayslipSms && "SMS",
    s.business.autoPayslipEmail && "email",
  ].filter(Boolean);
  return (
    <>
      <PageHeader
        art={<ReportsIllustration className="h-32 w-auto sm:h-36" />}
        title="Reports"
        sub="Every report in one place. Save it as a PDF, print it, open it in Excel or email it."
      />
      <ManagementCard ctx={ctx} month={month} onPrint={() => go({ name: "print", spec: { kind: "management", month }, back })} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Monthly reports"
          action={
            <Input
              type="month"
              value={month}
              onChange={(e) => e.target.value && go({ name: "reports", month: e.target.value, runId: run?.id })}
              className="min-h-9 w-auto py-1 text-sm"
              aria-label="Month"
            />
          }
        >
          <p className="mb-2 text-xs text-muted">For {monthName(month)}, from approved payrolls.</p>
          <ul className="space-y-2">
            {MONTH_REPORTS.map((kind) => (
              <ReportRow key={kind + month} ctx={ctx} spec={{ kind, month }} onPrint={() => print({ kind, month })} />
            ))}
          </ul>
        </Card>
        <Card
          title="Pay run reports"
          action={
            runs.length > 0 && (
              <select
                value={run?.id}
                onChange={(e) => go({ name: "reports", month, runId: e.target.value })}
                className="min-h-9 rounded-xl border border-line bg-white px-2 text-sm"
                aria-label="Pay run"
              >
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reference} ({r.status})
                  </option>
                ))}
              </select>
            )
          }
        >
          {!run ? (
            <Empty title="No pay runs yet">Run payroll first, then its reports show here.</Empty>
          ) : (
            <>
              <p className="mb-2 text-xs text-muted">
                <button className="font-bold underline" onClick={() => go({ name: "run", id: run.id })}>
                  {run.reference}
                </button>{" "}
                · paid {longDate(run.payDate)}
              </p>
              <ul className="space-y-2">
                {RUN_REPORTS.map((kind) => (
                  <ReportRow
                    key={kind + run.id}
                    ctx={ctx}
                    spec={{ kind, runId: run.id }}
                    onPrint={() => print({ kind, runId: run.id })}
                    disabled={kind === "payslips" && run.status === "draft" ? "Approve the payroll first to get payslips" : undefined}
                  />
                ))}
              </ul>
              {pdfMsg && <Notice kind="ok">{pdfMsg}</Notice>}
            </>
          )}
        </Card>
        {run && (
          <Card title="Send payslips to workers">
            {run.status === "draft" ? (
              <p className="text-sm text-muted">Approve {run.reference} first. Then you can send everyone their payslip here.</p>
            ) : (
              <form onSubmit={send.onSubmit} className="space-y-3">
                <p className="text-sm text-muted">
                  Sends each worker in {run.reference} a message with their net pay and a link to their payslip. Email includes the PDF.
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(["whatsapp", "sms", "email"] as Channel[]).map((c) => (
                    <label key={c} className="flex items-center gap-2 rounded-2xl bg-white/60 p-3 text-sm font-bold ring-1 ring-white">
                      <input type="checkbox" name={c} defaultChecked={c !== "email"} className="h-5 w-5 accent-[#2fcb74]" />
                      {CHANNEL_LABEL[c]}
                    </label>
                  ))}
                </div>
                <Button type="submit" className="w-full">
                  <Icon d={ICONS.send} />
                  Send payslips now
                </Button>
                {send.msg}
              </form>
            )}
            <p className="mt-3 text-xs text-muted">
              {auto.length
                ? `Automatic: payslips go out by ${auto.join(", ")} when you approve a pay run.`
                : "Want this done for you on every approval?"}{" "}
              <button className="font-bold text-brand-dark underline" onClick={() => go({ name: "settings" })}>
                {auto.length ? "Change" : "Turn on automatic sending"}
              </button>
            </p>
          </Card>
        )}
        <Card title="Outbox" className={cx(!run && "lg:col-span-2")}>
          <p className="mb-3 rounded-xl bg-sun/25 p-3 text-xs">
            Test drive: messages wait here instead of going out. In the live app they are sent by WhatsApp, SMS and email.
          </p>
          {s.outbox.length === 0 ? (
            <p className="text-sm text-muted">Nothing sent yet. Approve a pay run or send a report.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {s.outbox.slice(0, 15).map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold">
                      {CHANNEL_LABEL[m.channel]} to {m.toName ?? m.to}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {m.subject ?? m.body}
                      {m.attachments.length > 0 && ` · ${m.attachments.join(", ")}`}
                    </div>
                    <div className="text-[11px] text-muted">
                      {m.trigger === "auto" ? "Automatic · " : ""}
                      {new Date(m.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                  <Badge tone="good">Ready</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/** A report laid out for paper, with the print dialog opened for you where the preview allows it. */
function PrintView({ ctx, spec, back }: { ctx: Ctx; spec: ReportSpec; back: View }) {
  const { s, go } = ctx;
  const pack = spec.kind === "management" ? buildPack(s, spec.month!) : null;
  const t = pack ? null : buildTable(s, spec);
  const [blocked, setBlocked] = useState(false);
  const print = async () => setBlocked(!(await tryPrint()));
  useEffect(() => {
    const id = setTimeout(print, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!t && !pack) return <Empty title="Nothing to print" />;
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => go(back)}>
          ← Reports
        </Button>
        <Button variant="dark" onClick={print}>
          <Icon d={ICONS.print} />
          Print
        </Button>
      </div>
      {blocked && (
        <div className="no-print mb-4">
          <Notice kind="error">
            Printing is blocked in this preview. Go back and save the PDF, then print it from your phone or computer.
          </Notice>
        </div>
      )}
      {pack ? <ManagementSheet pack={pack} prepared={longDate(todayZM())} /> : <ReportSheet t={t!} />}
    </>
  );
}

// ---------- settings ----------

// In the test drive every channel "works": messages go to the outbox.
const READY = { ready: true, provider: "Test drive" };

function Settings({ ctx }: { ctx: Ctx }) {
  const { s, update } = ctx;
  const b = s.business;
  const { onSubmit, msg } = useForm((fd) => {
    const str = (k: string) => String(fd.get(k) ?? "").trim();
    const payDay = Number(str("payDay"));
    if (!(payDay >= 1 && payDay <= 31)) throw new PayrollError("Pay day must be between 1 and 31");
    const pin = str("pin");
    if (!/^\d{4,6}$/.test(pin)) throw new PayrollError("PIN must be 4 to 6 digits");
    const wc = Number(str("workersComp") || 0);
    if (!(wc >= 0 && wc <= 20)) throw new PayrollError("Workers' Compensation rate looks wrong");
    update((st) => {
      st.business = {
        name: str("name") || b.name,
        tpin: str("tpin"),
        napsaNo: str("napsa"),
        nhimaNo: str("nhima"),
        payDay,
        nhimaOn: str("nhimaOn") === "basic" ? "basic" : "gross",
        proRataBasis: str("proRataBasis") === "working" ? "working" : "calendar",
        workersCompBp: Math.round(wc * 100),
        pin,
        autoPayslipEmail: b.autoPayslipEmail,
        autoPayslipSms: b.autoPayslipSms,
        autoPayslipWhatsapp: b.autoPayslipWhatsapp,
        reportsEmail: b.reportsEmail,
        autoReportsEmail: b.autoReportsEmail,
      };
      st.audit.unshift({ at: Date.now(), text: "Settings changed" });
    });
    return "Settings saved";
  });
  const automation = useForm((fd) => {
    const reportsEmail = String(fd.get("reportsEmail") ?? "").trim() || null;
    if (reportsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reportsEmail)) throw new PayrollError("Enter a valid email address for reports");
    const autoReportsEmail = fd.get("autoReportsEmail") === "on";
    if (autoReportsEmail && !reportsEmail) throw new PayrollError("Add the email address that should get the reports");
    update((st) => {
      Object.assign(st.business, {
        autoPayslipEmail: fd.get("autoPayslipEmail") === "on",
        autoPayslipSms: fd.get("autoPayslipSms") === "on",
        autoPayslipWhatsapp: fd.get("autoPayslipWhatsapp") === "on",
        reportsEmail,
        autoReportsEmail,
      });
      st.audit.unshift({ at: Date.now(), text: "Automatic sending changed" });
    });
    return "Automatic sending saved";
  });
  return (
    <>
      <PageHeader title="Settings" sub="Your business details appear on payslips and returns." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card title="Business">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Business name" className="sm:col-span-2">
                <Input id="st-name" name="name" defaultValue={b.name} required />
              </Field>
              <Field label="ZRA TPIN">
                <Input id="st-tpin" name="tpin" defaultValue={b.tpin} />
              </Field>
              <Field label="NAPSA employer number">
                <Input id="st-napsa" name="napsa" defaultValue={b.napsaNo} />
              </Field>
              <Field label="NHIMA employer number">
                <Input id="st-nhima" name="nhima" defaultValue={b.nhimaNo} />
              </Field>
              <Field label="Approval PIN">
                <Input id="st-pin" name="pin" inputMode="numeric" defaultValue={b.pin} />
              </Field>
            </div>
            <h3 className="pt-2 font-bold">Payroll rules</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Monthly pay day">
                <Input id="st-payday" name="payDay" type="number" min={1} max={31} defaultValue={b.payDay} />
              </Field>
              <Field label="NHIMA is worked out on">
                <Select id="st-nhimaon" name="nhimaOn" defaultValue={b.nhimaOn}>
                  <option value="gross">Gross pay</option>
                  <option value="basic">Basic pay</option>
                </Select>
              </Field>
              <Field label="Joiners and leavers paid by">
                <Select id="st-prorata" name="proRataBasis" defaultValue={b.proRataBasis}>
                  <option value="calendar">Calendar days</option>
                  <option value="working">Working days (Mon to Fri)</option>
                </Select>
              </Field>
              <Field label="Workers' Compensation rate (%)" hint="From your assessment. Leave at 0 to skip.">
                <Input id="st-wc" name="workersComp" inputMode="decimal" defaultValue={b.workersCompBp / 100} />
              </Field>
            </div>
            <Button type="submit">Save settings</Button>
            {msg}
          </form>
        </Card>
        <div className="space-y-4">
          <Card title="Send automatically">
            <form onSubmit={automation.onSubmit} className="space-y-3">
              <AutomationFields b={b} setup={{ email: READY, sms: READY, whatsapp: READY }} />
              <Button type="submit" className="w-full">
                Save
              </Button>
              {automation.msg}
            </form>
          </Card>
          <Card title="Activity">
            <ul className="space-y-2 text-xs">
              {s.audit.slice(0, 15).map((a, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span>{a.text}</span>
                  <span className="shrink-0 text-muted">
                    {new Date(a.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
