import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { KIND_LABEL, releasesFor } from "@/lib/releases";
import { APP_VERSION } from "@/lib/version";
import { dismissUpdates } from "./actions";

export const metadata = { title: "What's new" };

export default async function WhatsNew() {
  const { business } = await requireBusiness();
  const list = await releasesFor(business.id);
  return (
    <>
      <PageHeader title="What's new" sub={`Updates to OnePayroll from One Digital. You're on version ${APP_VERSION}.`} />
      {list.length ? (
        <div className="space-y-3">
          {list.map((r) => (
            <Card key={r.id}>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <h2 className="font-bold">{r.title}</h2>
                <Badge tone={r.kind === "security" ? "bad" : r.kind === "feature" ? "good" : "neutral"}>{KIND_LABEL[r.kind]}</Badge>
                {r.version && <Badge>v{r.version}</Badge>}
                <span className="text-xs text-muted">
                  {r.publishedAt!.toLocaleDateString("en-ZM", { day: "numeric", month: "long", year: "numeric" })}
                </span>
              </div>
              {r.body.split(/\n\s*\n/).map((p, i) => (
                <p key={i} className="mt-2 whitespace-pre-line text-sm">
                  {p}
                </p>
              ))}
            </Card>
          ))}
          <form action={dismissUpdates}>
            <button className="text-sm font-bold text-brand-dark underline">Mark all as read</button>
          </form>
        </div>
      ) : (
        <Empty title="Nothing new yet">When One Digital adds something to OnePayroll, you&apos;ll read about it here.</Empty>
      )}
    </>
  );
}
