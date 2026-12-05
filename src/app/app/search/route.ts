import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { payRuns, workers } from "@/db/schema";
import { requireBusiness } from "@/lib/auth";
import { longDate } from "@/lib/format";
import { normalize, rankPages, rankWorkers, type SearchHit } from "@/lib/search";

// Type-ahead search for the top bar: workers first, then pay runs and pages. Only this business's data.
export async function GET(req: Request) {
  const { business, membership } = await requireBusiness();
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  const n = normalize(q);
  if (!n) return Response.json({ q, hits: [] });
  const like = `%${n.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const d = n.replace(/\D/g, "");
  const candidates = await db
    .select({
      id: workers.id,
      firstName: workers.firstName,
      lastName: workers.lastName,
      type: workers.type,
      department: workers.department,
      jobTitle: workers.jobTitle,
      phone: workers.phone,
      nrc: workers.nrc,
      active: workers.active,
    })
    .from(workers)
    .where(
      and(
        eq(workers.businessId, business.id),
        or(
          ilike(sql`${workers.firstName} || ' ' || ${workers.lastName}`, like),
          ilike(sql`${workers.lastName} || ' ' || ${workers.firstName}`, like),
          ilike(workers.department, like),
          ilike(workers.jobTitle, like),
          // "jo ba" finds John Banda: every typed word starts some word of the name.
          n.includes(" ") ? sql`true` : undefined,
          d.length >= 3 ? ilike(sql`regexp_replace(coalesce(${workers.phone},'') || ' ' || coalesce(${workers.nrc},''), '\\D', '', 'g')`, `%${d}%`) : undefined,
        ),
      ),
    )
    .limit(n.includes(" ") ? 2000 : 300);
  const hits: SearchHit[] = rankWorkers(candidates, q, 8);
  const runs = await db
    .select({ id: payRuns.id, reference: payRuns.reference, payDate: payRuns.payDate, status: payRuns.status })
    .from(payRuns)
    .where(and(eq(payRuns.businessId, business.id), ilike(payRuns.reference, like)))
    .orderBy(desc(payRuns.payDate))
    .limit(3);
  for (const r of runs)
    hits.push({ kind: "run", id: r.id, title: r.reference, sub: `Pay run · ${longDate(r.payDate)} · ${r.status}`, href: `/app/runs/${r.id}`, match: null });
  hits.push(...rankPages(q, { role: membership.role }));
  return Response.json({ q, hits }, { headers: { "Cache-Control": "no-store" } });
}
