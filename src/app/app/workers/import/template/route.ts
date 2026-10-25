import { requireBusiness } from "@/lib/auth";
import { importTemplateCsv } from "@/lib/import-workers";

export async function GET() {
  await requireBusiness();
  return new Response("﻿" + importTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="onepayroll-workers-template.csv"',
    },
  });
}
