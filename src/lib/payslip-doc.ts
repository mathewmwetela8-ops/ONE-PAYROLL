import type { businesses, payRuns, payslips, workers } from "@/db/schema";
import type { PayslipDoc } from "@/pdf/payslip";
import { longDate, monthName, payMethodLabel } from "./format";

type Row = {
  slip: typeof payslips.$inferSelect;
  worker: typeof workers.$inferSelect;
  run: typeof payRuns.$inferSelect;
  business: typeof businesses.$inferSelect;
};

export function payPeriod(run: Row["run"]) {
  return run.kind === "monthly" ? monthName(run.periodStart.slice(0, 7)) : `${longDate(run.periodStart)} to ${longDate(run.periodEnd)}`;
}

/** What goes on a payslip PDF, from the stored payslip and the rows around it. */
export function payslipDoc({ slip, worker, run, business }: Row): PayslipDoc {
  return {
    businessName: business.name,
    businessTpin: business.tpin,
    workerName: `${worker.firstName} ${worker.lastName}`,
    jobTitle: worker.jobTitle,
    nrc: worker.nrc,
    napsaNo: worker.napsaNo,
    period: payPeriod(run),
    payDate: longDate(run.payDate),
    payMethod: payMethodLabel(slip.payMethod),
    reference: run.reference,
    result: slip.result,
  };
}
