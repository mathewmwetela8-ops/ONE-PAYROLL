import { ActionForm, SubmitButton } from "@/components/forms";
import { Badge, Card, Field, Input, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { channelSetup, CHANNEL_LABEL, CHANNELS } from "@/lib/delivery";
import { getPlatformSettings } from "@/lib/platform";
import { APP_VERSION, BUILD_ID } from "@/lib/version";
import { saveMaintenance, saveSignup } from "../actions";

export const metadata = { title: "Platform settings" };

export default async function PlatformSettingsPage() {
  const { user } = await requireStaff();
  const s = await getPlatformSettings();
  const setup = channelSetup();
  const superadmin = user.platformRole === "superadmin";
  const env = (k: string) => !!process.env[k]?.trim();
  const checks = [
    { label: "Secret key (APP_SECRET)", ok: (process.env.APP_SECRET?.length ?? 0) >= 32 },
    { label: "Public web address (APP_URL)", ok: env("APP_URL") },
    ...CHANNELS.map((c) => ({ label: `${CHANNEL_LABEL[c]}${setup[c].provider ? ` via ${setup[c].provider}` : ""}`, ok: setup[c].ready })),
    { label: "Support contacts (SUPPORT_EMAIL, SUPPORT_WHATSAPP)", ok: env("SUPPORT_EMAIL") || env("SUPPORT_WHATSAPP") },
  ];
  return (
    <>
      <PageHeader title="Platform settings" sub={`Version ${APP_VERSION} · build ${BUILD_ID}`} />
      {!superadmin && <p className="mb-4 text-sm text-muted">Only a superadmin can change these.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Maintenance mode">
          <ActionForm action={saveMaintenance} className="space-y-3">
            <p className="text-sm text-muted">
              While it&apos;s on, customers see your message instead of the app and nothing can be changed. Staff can still use everything.
            </p>
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" name="on" defaultChecked={s.maintenance.on} disabled={!superadmin} className="h-5 w-5 accent-brand" />
              Maintenance mode on
            </label>
            <Field label="Message for customers">
              <Input name="message" defaultValue={s.maintenance.message} disabled={!superadmin} />
            </Field>
            {superadmin && <SubmitButton variant="dark">Save</SubmitButton>}
          </ActionForm>
        </Card>
        <Card title="Sign-up from the website">
          <ActionForm action={saveSignup} className="space-y-3">
            <p className="text-sm text-muted">
              On: any business can start a 30-day free trial at /signup. Off: only One Digital creates companies, from this admin panel.
            </p>
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" name="publicSignup" defaultChecked={s.publicSignup} disabled={!superadmin} className="h-5 w-5 accent-brand" />
              Let businesses sign themselves up
            </label>
            {superadmin && <SubmitButton variant="dark">Save</SubmitButton>}
          </ActionForm>
        </Card>
        <Card title="Server set-up" className="lg:col-span-2">
          <p className="mb-3 text-sm text-muted">Read from this server&apos;s environment. Change them where the app is hosted, then redeploy.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center justify-between gap-2 rounded-xl bg-white/60 px-3 py-2 text-sm">
                {c.label}
                <Badge tone={c.ok ? "good" : "warn"}>{c.ok ? "Ready" : "Not set"}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
