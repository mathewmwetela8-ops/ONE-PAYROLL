import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, Input, PageHeader } from "@/components/ui";
import { addDays, monthEnd, parseISO } from "@/engine";
import { requireBusiness } from "@/lib/auth";
import { todayZM } from "@/lib/format";
import { createRun } from "../actions";
import { PayIllustration, RegisterIllustration } from "@/components/illus";

export const metadata = { title: "New pay run" };

export default async function NewRunPage({ searchParams }: { searchParams: Promise<{ kind?: string; end?: string }> }) {
  const { business } = await requireBusiness();
  const { kind, end } = await searchParams;
  const today = todayZM();
  const month = today.slice(0, 7);
  const payDay = Math.min(business.payDay, Number(monthEnd(month).slice(8)));
  const casualEnd = end && /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : today;
  const wd = (parseISO(casualEnd).getUTCDay() + 6) % 7;

  if (kind === "casual") {
    return (
      <>
        <PageHeader
          art={<RegisterIllustration className="h-32 w-auto sm:h-36" />}
          title="Pay casual workers"
          sub="Pays every casual on the register for these days who has not been paid yet."
        />
        <Card className="max-w-lg">
          <ActionForm action={createRun} className="space-y-4">
            <input type="hidden" name="kind" value="casual" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="From">
                <Input type="date" name="start" defaultValue={addDays(casualEnd, -wd)} required />
              </Field>
              <Field label="To">
                <Input type="date" name="end" defaultValue={casualEnd} required />
              </Field>
            </div>
            <Field label="Pay date" hint="PAYE and NAPSA are worked out on everything paid to each worker this month.">
              <Input type="date" name="payDate" defaultValue={today} required />
            </Field>
            <SubmitButton className="w-full" pendingText="Calculating…">
              Calculate pay
            </SubmitButton>
          </ActionForm>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        art={<PayIllustration className="h-32 w-auto sm:h-36" />}
        title="Run monthly payroll"
        sub="Pays permanent and contract staff. Joiners and leavers are paid for the days they worked."
      />
      <Card className="max-w-lg">
        <ActionForm action={createRun} className="space-y-4">
          <input type="hidden" name="kind" value="monthly" />
          <Field label="Month">
            <Input type="month" name="month" defaultValue={month} required />
          </Field>
          <Field label="Pay date">
            <Input type="date" name="payDate" defaultValue={`${month}-${String(payDay).padStart(2, "0")}`} required />
          </Field>
          <SubmitButton className="w-full" pendingText="Calculating…">
            Calculate payroll
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
