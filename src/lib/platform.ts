import "server-only";
import { cache } from "react";
import { db } from "@/db";
import { adminAudit, platformSettings } from "@/db/schema";
import { clientIp } from "./request";

export type PlatformSettings = {
  /** While on, only One Digital staff can use the app; everyone else sees the message. */
  maintenance: { on: boolean; message: string };
  /** Let businesses sign themselves up for a free trial from the website. */
  publicSignup: boolean;
};

const DEFAULTS: PlatformSettings = {
  maintenance: { on: false, message: "OnePayroll is being updated. Please try again in a few minutes." },
  publicSignup: true,
};

export const getPlatformSettings = cache(async (): Promise<PlatformSettings> => {
  const rows = await db.select().from(platformSettings);
  const s = { ...DEFAULTS } as Record<string, unknown>;
  for (const r of rows) s[r.key] = r.value;
  return s as PlatformSettings;
});

export async function setPlatformSetting<K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K], by: string) {
  await db
    .insert(platformSettings)
    .values({ key, value, updatedBy: by })
    .onConflictDoUpdate({ target: platformSettings.key, set: { value, updatedBy: by, updatedAt: new Date() } });
}

/** Record something One Digital staff did, or a security event, in the admin audit trail. */
export async function adminLog(
  action: string,
  o: { actorId?: string | null; businessId?: string | null; targetUserId?: string | null; detail?: Record<string, unknown> } = {},
) {
  await db.insert(adminAudit).values({
    action,
    actorId: o.actorId ?? null,
    businessId: o.businessId ?? null,
    targetUserId: o.targetUserId ?? null,
    detail: o.detail ?? null,
    ip: await clientIp().catch(() => null),
  });
}
