import { desc, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { releases } from "@/db/schema";
import { Badge, ButtonLink, Card, Empty, PageHeader, buttonClass } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { KIND_LABEL } from "@/lib/releases";
import { APP_VERSION } from "@/lib/version";
import { unpublishRelease } from "../actions";
import { ago } from "../format";

export const metadata = { title: "Updates" };

export default async function Updates({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireStaff();
  const { saved } = await searchParams;
  const rows = await db
    .select({ r: releases, reads: sql<number>`(select count(*) from release_reads rr where rr.release_id = ${releases.id})`.mapWith(Number) })
    .from(releases)
    .orderBy(sql`${releases.publishedAt} desc nulls first`, desc(releases.createdAt));
  return (
    <>
      <PageHeader
        title="Updates"
        sub={
          <>
            Tell customers what&apos;s new. The app itself updates for everyone when you deploy; people with it open get a prompt to refresh.
            Running version <b>{APP_VERSION}</b>.
          </>
        }
        action={<ButtonLink href="/admin/updates/new">New update</ButtonLink>}
      />
      {saved && (
        <p role="status" className="mb-4 rounded-2xl bg-brand/15 px-4 py-3 text-sm font-bold">
          {saved === "published" ? "Published. Customers see it the next time they open the app." : "Saved as a draft."}
        </p>
      )}
      {rows.length ? (
        <div className="space-y-3">
          {rows.map(({ r, reads }) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold">{r.title}</h2>
                    {r.version && <Badge>v{r.version}</Badge>}
                    <Badge tone={r.kind === "security" ? "bad" : r.kind === "feature" ? "good" : "neutral"}>{KIND_LABEL[r.kind]}</Badge>
                    {r.publishedAt ? <Badge tone="good">Published {ago(r.publishedAt)}</Badge> : <Badge tone="warn">Draft</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{r.body}</p>
                  <p className="mt-1 text-xs text-muted">
                    {r.businessIds.length ? `${r.businessIds.length} compan${r.businessIds.length === 1 ? "y" : "ies"}` : "Every company"}
                    {r.publishedAt && ` · read by ${reads}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/admin/updates/${r.id}`} className={buttonClass("ghost", "min-h-9 px-3 text-xs")}>
                    Edit
                  </Link>
                  {r.publishedAt && (
                    <form action={unpublishRelease.bind(null, r.id)}>
                      <button className={buttonClass("danger", "min-h-9 px-3 text-xs")}>Take down</button>
                    </form>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty title="No updates yet">Write the first one to welcome customers or announce a feature.</Empty>
      )}
    </>
  );
}
