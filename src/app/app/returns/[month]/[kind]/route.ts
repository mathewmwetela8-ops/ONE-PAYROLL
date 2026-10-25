import { napsaScheduleCsv, nhimaScheduleCsv, payeReturnCsv } from "@/engine";
import { requireBusiness } from "@/lib/auth";
import { returnRows } from "@/lib/returns";

const makers = { paye: payeReturnCsv, napsa: napsaScheduleCsv, nhima: nhimaScheduleCsv };

export async function GET(_: Request, ctx: { params: Promise<{ month: string; kind: string }> }) {
  const { month, kind } = await ctx.params;
  if (!/^\d{4}-\d{2}$/.test(month) || !(kind in makers)) return new Response("Not found", { status: 404 });
  const { business } = await requireBusiness();
  const rows = (await returnRows(business.id, month)).map((r) => ({ ...r, nrc: r.nrc?.startsWith("id:") ? null : r.nrc }));
  const body = makers[kind as keyof typeof makers](rows);
  return new Response("﻿" + body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${kind}-${month}.csv"`,
    },
  });
}
