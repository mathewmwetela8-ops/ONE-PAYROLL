"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLog, registerEntries, workers } from "@/db/schema";
import { normalizeMsisdn, detectNetwork, toNgwee } from "@/engine";
import { assertWorkerRoom } from "@/lib/limits";
import { requireWriter } from "@/lib/auth";
import { safe, str, opt } from "@/lib/action";
import type { ActionState } from "@/components/forms";

const num = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").trim() || 0);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export async function saveRegister(date: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Bad date" };
    const casuals = await db
      .select()
      .from(workers)
      .where(and(eq(workers.businessId, business.id), eq(workers.type, "casual"), eq(workers.active, true)));
    const locked = new Set(
      (
        await db
          .select({ w: registerEntries.workerId })
          .from(registerEntries)
          .where(and(eq(registerEntries.businessId, business.id), eq(registerEntries.date, date)))
      ).map((x) => x.w),
    );
    const unlocked = await db
      .select({ w: registerEntries.workerId })
      .from(registerEntries)
      .where(and(eq(registerEntries.businessId, business.id), eq(registerEntries.date, date), isNull(registerEntries.payRunId)));
    const editable = new Set(unlocked.map((x) => x.w));

    let present = 0;
    await db.transaction(async (tx) => {
      for (const w of casuals) {
        if (locked.has(w.id) && !editable.has(w.id)) continue; // already paid
        const isPresent = fd.get(`p_${w.id}`) === "on";
        const units: Record<string, number> = {};
        for (const code of Object.keys(w.pieceRates)) {
          const q = num(fd.get(`u_${w.id}_${code}`));
          if (q > 0) units[code] = q;
        }
        const overtimeHours = num(fd.get(`o_${w.id}`));
        if (!isPresent && !Object.keys(units).length) {
          await tx
            .delete(registerEntries)
            .where(and(eq(registerEntries.workerId, w.id), eq(registerEntries.date, date), isNull(registerEntries.payRunId)));
          continue;
        }
        present++;
        const values = { present: isPresent, days: fd.get(`h_${w.id}`) === "on" ? 0.5 : 1, units, overtimeHours };
        await tx
          .insert(registerEntries)
          .values({ businessId: business.id, workerId: w.id, date, ...values })
          .onConflictDoUpdate({ target: [registerEntries.workerId, registerEntries.date], set: values });
      }
      await tx
        .insert(auditLog)
        .values({ businessId: business.id, userId: user.id, action: "save", entity: "register", entityId: date, detail: { present } });
    });
    revalidatePath("/app/register");
    return { ok: `Saved. ${present} worker${present === 1 ? "" : "s"} on the register for this day.` };
  });
}

/** Add a casual in seconds and tick them present for the day. */
export async function quickAddCasual(date: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const name = str(fd, "name").split(/\s+/).filter(Boolean);
    if (name.length < 2) return { error: "Enter first and last name" };
    const phoneRaw = str(fd, "phone");
    const msisdn = phoneRaw ? normalizeMsisdn(phoneRaw) : null;
    if (phoneRaw && !msisdn) return { error: "That phone number is not an Airtel, MTN or Zamtel number" };
    const nrc = opt(fd, "nrc");
    if (nrc && !/^\d{6}\/\d{2}\/\d$/.test(nrc)) return { error: "NRC should look like 123456/10/1" };
    let dailyRate: number;
    try {
      dailyRate = toNgwee(str(fd, "dailyRate"));
    } catch {
      return { error: "Enter the daily rate in kwacha" };
    }
    const network = msisdn ? detectNetwork(msisdn) : null;
    await assertWorkerRoom(business, 1);
    const [w] = await db
      .insert(workers)
      .values({
        businessId: business.id,
        type: "casual",
        firstName: name[0],
        lastName: name.slice(1).join(" "),
        phone: msisdn,
        msisdn,
        nrc,
        payFrequency: "weekly",
        dailyRate,
        payMethod: network ?? "cash",
        startDate: date,
      })
      .returning();
    await db.insert(registerEntries).values({ businessId: business.id, workerId: w.id, date, present: true });
    await db
      .insert(auditLog)
      .values({ businessId: business.id, userId: user.id, action: "create", entity: "worker", entityId: w.id, detail: { quickAdd: true } });
    revalidatePath("/app/register");
    return { ok: `${name.join(" ")} added and marked present.` };
  });
}

export async function markAllPresent(date: string) {
  const { business } = await requireWriter();
  const casuals = await db
    .select({ id: workers.id })
    .from(workers)
    .where(and(eq(workers.businessId, business.id), eq(workers.type, "casual"), eq(workers.active, true)));
  if (!casuals.length) return;
  const existing = new Set(
    (
      await db
        .select({ w: registerEntries.workerId })
        .from(registerEntries)
        .where(
          and(
            eq(registerEntries.date, date),
            inArray(
              registerEntries.workerId,
              casuals.map((c) => c.id),
            ),
          ),
        )
    ).map((x) => x.w),
  );
  const missing = casuals.filter((c) => !existing.has(c.id));
  if (missing.length)
    await db.insert(registerEntries).values(missing.map((c) => ({ businessId: business.id, workerId: c.id, date, present: true })));
  revalidatePath("/app/register");
}
