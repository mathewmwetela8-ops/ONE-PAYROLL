import { payslipFileName, payslipsPdf } from "@/pdf/payslip";
import { payslipDoc } from "@/lib/payslip-doc";
import { loadPayslip } from "../load";

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const row = await loadPayslip((await ctx.params).token);
  if (!row) return new Response("Not found", { status: 404 });
  const pdf = await payslipsPdf([payslipDoc(row)]);
  // ?download asks the browser to save the file; without it the PDF opens in the viewer, ready to print.
  const disposition = new URL(req.url).searchParams.has("download") ? "attachment" : "inline";
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${payslipFileName(row.worker.firstName + " " + row.worker.lastName, row.run.reference)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
