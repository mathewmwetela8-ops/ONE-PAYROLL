import { ButtonLink, Card, Input, Money, PageHeader, buttonClass } from "@/components/ui";
import { daysBetween } from "@/engine";
import { requireBusiness } from "@/lib/auth";
import { longDate, monthName, todayZM } from "@/lib/format";
import { monthSummary } from "@/lib/returns";
import { ReturnsIllustration } from "@/components/illus";

export const metadata = { title: "Returns" };

function prevMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}

export default async function ReturnsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { business } = await requireBusiness();
  const q = (await searchParams).month;
  const today = todayZM();
  // Before the 10th, the month that is due is last month.
  const month = q && /^\d{4}-\d{2}$/.test(q) ? q : Number(today.slice(8)) <= 10 ? prevMonth(today.slice(0, 7)) : today.slice(0, 7);
  const s = await monthSummary(business.id, month);
  const daysLeft = daysBetween(today, s.dueDate) - 1;

  const lines = [
    { label: "PAYE", to: "ZRA", value: s.paye, file: "paye", note: business.tpin ? `TPIN ${business.tpin}` : "Add your TPIN in Settings" },
    { label: "NAPSA", to: "NAPSA", value: s.napsaEmployee + s.napsaEmployer, file: "napsa", note: "Employee and employer share, 5% each" },
    { label: "NHIMA", to: "NHIMA", value: s.nhimaEmployee + s.nhimaEmployer, file: "nhima", note: "Employee and employer share, 1% each" },
    { label: "Skills Development Levy", to: "ZRA", value: s.sdl, file: null, note: "0.5% of gross pay, paid by you" },
  ];

  return (
    <>
      <PageHeader
        art={<ReturnsIllustration className="h-32 w-auto sm:h-36" />}
        title="Returns"
        sub={`What you owe for ${monthName(month)}, from approved payrolls.`}
        action={
          <form className="flex gap-2">
            <Input type="month" name="month" defaultValue={month} className="w-auto" aria-label="Month" />
            <button className={buttonClass("ghost")}>Show</button>
          </form>
        }
      />
      <div className={`mb-4 rounded-2xl p-5 ${daysLeft < 0 ? "bg-danger/10" : daysLeft <= 3 ? "bg-sun/40" : "bg-sun/20"}`}>
        <div className="text-xs font-semibold uppercase tracking-wide text-muted">Total to pay by {longDate(s.dueDate)}</div>
        <div className="mt-1 text-3xl font-extrabold">
          <Money n={s.totalToRemit} />
        </div>
        <div className="mt-1 text-sm font-semibold">
          {s.totalToRemit === 0
            ? "Nothing due yet for this month."
            : daysLeft < 0
              ? `Overdue by ${-daysLeft} day${daysLeft === -1 ? "" : "s"}. Pay now to limit penalties.`
              : daysLeft === 0
                ? "Due today."
                : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`}
        </div>
        <div className="mt-1 text-xs text-muted">
          {s.workers} worker{s.workers === 1 ? "" : "s"} · gross pay <Money n={s.gross} />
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
            {l.file && s.workers > 0 && (
              <a href={`/app/returns/${month}/${l.file}`} className={buttonClass("ghost", "mt-3 min-h-9 px-3 text-xs")}>
                Download {l.label} schedule
              </a>
            )}
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Schedules are spreadsheets to copy into the ZRA, NAPSA and NHIMA portals. Exact upload formats will be matched to each portal before
        launch.
      </p>
      {s.workers === 0 && (
        <div className="mt-4">
          <ButtonLink href="/app/runs/new">Run payroll</ButtonLink>
        </div>
      )}
    </>
  );
}
