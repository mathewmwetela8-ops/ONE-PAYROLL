import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, payslips, workers } from "@/db/schema";
import { bankBulkFile, formatK, mobileMoneyBulkFile, toCsv, type Network, type PayoutLine } from "@/engine";
import { requireBusiness } from "@/lib/auth";
import { payMethodLabel } from "@/lib/format";
import { payslipDoc } from "@/lib/payslip-doc";
import { payslipsPdf } from "@/pdf/payslip";

const k = (n: number) => formatK(n, { symbol: false }).replace(/,/g, "");

export async function GET(_: Request, ctx: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await ctx.params;
  const { business } = await requireBusiness();
  const [run] = await db
    .select()
    .from(payRuns)
    .where(and(eq(payRuns.id, id), eq(payRuns.businessId, business.id)));
  if (!run) return new Response("Not found", { status: 404 });
  if (run.status === "draft" && kind !== "register") return new Response("Approve the payroll first", { status: 409 });

  const rows = await db
    .select({ slip: payslips, worker: workers })
    .from(payslips)
    .innerJoin(workers, eq(workers.id, payslips.workerId))
    .where(and(eq(payslips.runId, id), eq(payslips.businessId, business.id)))
    .orderBy(asc(workers.firstName));

  if (kind === "payslips") {
    const pdf = await payslipsPdf(rows.map(({ slip, worker }) => payslipDoc({ slip, worker, run, business })));
    return new Response(pdf as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="payslips-${run.reference.toLowerCase()}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  let body: string;
  if (kind === "register") {
    body = toCsv([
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
      ...rows.map(({ slip, worker }) => {
        const r = slip.result;
        return [
          `${worker.firstName} ${worker.lastName}`,
          worker.nrc ?? "",
          worker.type,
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
          payMethodLabel(slip.payMethod),
        ];
      }),
    ]);
  } else {
    if (!["airtel", "mtn", "zamtel", "bank"].includes(kind)) return new Response("Unknown file", { status: 404 });
    const lines: PayoutLine[] = rows.map(({ slip, worker }) => ({
      workerName: `${worker.firstName} ${worker.lastName}`,
      method: slip.payMethod as PayoutLine["method"],
      amount: slip.net,
      reference: `Pay ${run.reference}`,
      msisdn: worker.msisdn,
      bankName: worker.bankName,
      bankBranch: worker.bankBranch,
      accountNumber: worker.accountNumber,
    }));
    try {
      body = kind === "bank" ? bankBulkFile(lines) : mobileMoneyBulkFile(kind as Network, lines);
    } catch (e) {
      return new Response((e as Error).message, { status: 422 });
    }
    await db
      .update(payslips)
      .set({ payoutStatus: "sent" })
      .where(and(eq(payslips.runId, id), eq(payslips.payMethod, kind), inArray(payslips.payoutStatus, ["pending"])));
  }

  return new Response("﻿" + body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${run.reference}-${kind}.csv"`,
    },
  });
}
