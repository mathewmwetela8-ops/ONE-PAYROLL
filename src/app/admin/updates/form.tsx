import { asc } from "drizzle-orm";
import { db } from "@/db";
import { businesses, type Release } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Card, Field, Input, Select } from "@/components/ui";
import { KIND_LABEL } from "@/lib/releases";
import { saveRelease } from "../actions";

export async function ReleaseForm({ release: r }: { release?: Release }) {
  const companies = await db.select({ id: businesses.id, name: businesses.name }).from(businesses).orderBy(asc(businesses.name));
  const some = !!r?.businessIds.length;
  return (
    <Card className="max-w-3xl">
      <ActionForm action={saveRelease.bind(null, r?.id ?? null)} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_160px_200px]">
          <Field label="Title">
            <Input name="title" defaultValue={r?.title} required placeholder="e.g. Pay casual workers by the week" />
          </Field>
          <Field label="Version" hint="Optional">
            <Input name="version" defaultValue={r?.version ?? ""} placeholder="1.4.0" />
          </Field>
          <Field label="Kind">
            <Select name="kind" defaultValue={r?.kind ?? "feature"}>
              {Object.entries(KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="What changed" hint="Plain words for business owners. A blank line starts a new paragraph.">
          <textarea
            name="body"
            rows={7}
            defaultValue={r?.body}
            required
            className="block w-full rounded-xl border border-line bg-white p-3 text-base outline-none focus:border-brand"
          />
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Who sees it</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="audience" value="all" defaultChecked={!some} className="h-5 w-5 accent-brand" /> Every company
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="audience" value="some" defaultChecked={some} className="h-5 w-5 accent-brand" /> Only the companies ticked
            below (for early access or a targeted notice)
          </label>
          <div className="grid max-h-56 gap-1 overflow-y-auto rounded-xl bg-white/60 p-3 sm:grid-cols-2">
            {companies.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="businessIds" value={c.id} defaultChecked={r?.businessIds.includes(c.id)} className="h-4 w-4 accent-brand" />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button name="publish" value="now" className="btn btn-primary">
            {r?.publishedAt ? "Save and keep published" : "Publish now"}
          </button>
          {!r?.publishedAt && (
            <SubmitButton variant="ghost" pendingText="Saving…">
              Save as draft
            </SubmitButton>
          )}
        </div>
      </ActionForm>
    </Card>
  );
}
