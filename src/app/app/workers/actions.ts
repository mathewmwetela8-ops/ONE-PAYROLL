"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { auditLog, recurringItems, workers, type PieceRates } from "@/db/schema";
import { detectNetwork, normalizeMsisdn, toNgwee } from "@/engine";
import { requireWriter } from "@/lib/auth";
import { opt, safe, str } from "@/lib/action";
import { readImport } from "@/lib/import-workers";
import { assertWorkerRoom } from "@/lib/limits";
import type { ActionState } from "@/components/forms";

function kwacha(fd: FormData, key: string, label: string): number {
  const v = str(fd, key);
  if (!v) return 0;
  try {
    const n = toNgwee(v);
    if (n < 0) throw new Error();
    return n;
  } catch {
    throw new Error(`${label} must be an amount in kwacha, like 3500 or 3500.50`);
  }
}

function readWorker(fd: FormData) {
  const type = str(fd, "type") as "permanent" | "contract" | "casual";
  if (!["permanent", "contract", "casual"].includes(type)) throw new Error("Choose a worker type");
  const firstName = str(fd, "firstName");
  const lastName = str(fd, "lastName");
  if (!firstName || !lastName) throw new Error("Enter the worker's first and last name");

  const phone = opt(fd, "phone");
  const nrc = opt(fd, "nrc");
  if (nrc && !/^\d{6}\/\d{2}\/\d$/.test(nrc)) throw new Error("NRC should look like 123456/10/1");

  let payMethod = str(fd, "payMethod") as "airtel" | "mtn" | "zamtel" | "bank" | "cash";
  let msisdn: string | null = null;
  if (payMethod === ("mobile" as string)) {
    const raw = opt(fd, "msisdn") ?? phone;
    msisdn = raw ? normalizeMsisdn(raw) : null;
    const net = raw ? detectNetwork(raw) : null;
    if (!msisdn || !net) throw new Error("Enter a valid Airtel, MTN or Zamtel number for mobile money");
    payMethod = net;
  }
  if (payMethod === "bank" && !opt(fd, "accountNumber")) throw new Error("Enter the bank account number");

  const payFrequency: "monthly" | "weekly" | "daily" =
    type === "casual" ? ((str(fd, "payFrequency") || "weekly") as "daily" | "weekly") : "monthly";
  const pieceRates: PieceRates = {};
  for (let i = 0; i < 3; i++) {
    const label = str(fd, `pieceLabel${i}`);
    if (!label) continue;
    const code = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    pieceRates[code] = { label, rate: kwacha(fd, `pieceRate${i}`, `Rate for ${label}`) };
  }
  const basicMonthly = type === "casual" ? 0 : kwacha(fd, "basicMonthly", "Basic pay");
  const dailyRate = type === "casual" ? kwacha(fd, "dailyRate", "Daily rate") : 0;
  if (type !== "casual" && !basicMonthly) throw new Error("Enter the monthly basic pay");
  if (type === "casual" && !dailyRate && !Object.keys(pieceRates).length) throw new Error("Enter a daily rate or a piece rate");

  return {
    type,
    firstName,
    lastName,
    phone: phone ? (normalizeMsisdn(phone) ?? phone) : null,
    email: opt(fd, "email"),
    nrc,
    tpin: opt(fd, "tpin"),
    napsaNo: opt(fd, "napsaNo"),
    nhimaNo: opt(fd, "nhimaNo"),
    department: opt(fd, "department"),
    jobTitle: opt(fd, "jobTitle"),
    startDate: opt(fd, "startDate"),
    endDate: opt(fd, "endDate"),
    payFrequency,
    basicMonthly,
    dailyRate,
    overtimeHourly: kwacha(fd, "overtimeHourly", "Overtime rate"),
    pieceRates,
    payMethod,
    msisdn,
    bankName: payMethod === "bank" ? opt(fd, "bankName") : null,
    bankBranch: payMethod === "bank" ? opt(fd, "bankBranch") : null,
    accountNumber: payMethod === "bank" ? opt(fd, "accountNumber") : null,
    exemptPaye: fd.get("exemptPaye") === "on",
    exemptNapsa: fd.get("exemptNapsa") === "on",
    exemptNhima: fd.get("exemptNhima") === "on",
  };
}

export async function saveWorker(workerId: string | null, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const values = readWorker(fd);
    let id = workerId;
    if (id) {
      const [w] = await db
        .update(workers)
        .set(values)
        .where(and(eq(workers.id, id), eq(workers.businessId, business.id)))
        .returning({ id: workers.id });
      if (!w) return { error: "Worker not found" };
    } else {
      await assertWorkerRoom(business, 1);
      const [w] = await db
        .insert(workers)
        .values({ ...values, businessId: business.id })
        .returning({ id: workers.id });
      id = w.id;
    }
    await db.insert(auditLog).values({
      businessId: business.id,
      userId: user.id,
      action: workerId ? "update" : "create",
      entity: "worker",
      entityId: id,
      detail: { name: `${values.firstName} ${values.lastName}` },
    });
    revalidatePath("/app/workers");
    const back = str(fd, "returnTo");
    redirect(back.startsWith("/app") ? back : `/app/workers/${id}`);
  });
}

export async function setWorkerActive(workerId: string, active: boolean) {
  const { business, user } = await requireWriter();
  if (active) await assertWorkerRoom(business, 1);
  await db
    .update(workers)
    .set({ active, endDate: active ? null : new Date().toISOString().slice(0, 10) })
    .where(and(eq(workers.id, workerId), eq(workers.businessId, business.id)));
  await db.insert(auditLog).values({
    businessId: business.id,
    userId: user.id,
    action: active ? "reactivate" : "deactivate",
    entity: "worker",
    entityId: workerId,
  });
  revalidatePath(`/app/workers/${workerId}`);
}

export async function addRecurring(workerId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const [w] = await db
      .select({ id: workers.id })
      .from(workers)
      .where(and(eq(workers.id, workerId), eq(workers.businessId, business.id)));
    if (!w) return { error: "Worker not found" };
    const kind = str(fd, "kind") as "earning" | "deduction";
    const label = str(fd, "label");
    if (!label) return { error: "Give the item a name, like Transport or Salary advance" };
    const amount = kwacha(fd, "amount", "Amount");
    if (!amount) return { error: "Enter an amount" };
    const balance = kind === "deduction" && str(fd, "balance") ? kwacha(fd, "balance", "Amount owed") : null;
    await db.insert(recurringItems).values({
      businessId: business.id,
      workerId,
      kind,
      label,
      amount,
      balance,
      taxable: kind === "earning" ? fd.get("taxable") === "on" : true,
      pensionable: kind === "earning" ? fd.get("taxable") === "on" : true,
    });
    await db.insert(auditLog).values({
      businessId: business.id,
      userId: user.id,
      action: "add_item",
      entity: "worker",
      entityId: workerId,
      detail: { kind, label, amount },
    });
    revalidatePath(`/app/workers/${workerId}`);
    return { ok: `${label} added` };
  });
}

export async function stopRecurring(workerId: string, itemId: string) {
  const { business, user } = await requireWriter();
  await db
    .update(recurringItems)
    .set({ active: false })
    .where(and(eq(recurringItems.id, itemId), eq(recurringItems.businessId, business.id), eq(recurringItems.workerId, workerId)));
  await db
    .insert(auditLog)
    .values({ businessId: business.id, userId: user.id, action: "stop_item", entity: "worker", entityId: workerId, detail: { itemId } });
  revalidatePath(`/app/workers/${workerId}`);
}

/** Adds every worker in a CSV staff list, with their allowances. All or nothing. */
export async function importWorkers(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireWriter();
    const { workers: rows, problems } = readImport(str(fd, "csv"));
    const blocking = problems.filter((p) => p.blocking);
    if (blocking.length)
      return {
        error: `Fix ${blocking.length} row${blocking.length === 1 ? "" : "s"} first: ${blocking[0].message} (row ${blocking[0].row})`,
      };
    if (!rows.length) return { error: "No workers to import" };
    await assertWorkerRoom(business, rows.length);
    await db.transaction(async (tx) => {
      for (const { row: _row, allowances, ...w } of rows) {
        const [saved] = await tx
          .insert(workers)
          .values({ ...w, businessId: business.id })
          .returning({ id: workers.id });
        if (allowances.length)
          await tx
            .insert(recurringItems)
            .values(
              allowances.map((a) => ({
                businessId: business.id,
                workerId: saved.id,
                kind: "earning" as const,
                label: a.label,
                amount: a.amount,
              })),
            );
      }
      await tx.insert(auditLog).values({
        businessId: business.id,
        userId: user.id,
        action: "import",
        entity: "worker",
        detail: { count: rows.length },
      });
    });
    revalidatePath("/app/workers");
    redirect(`/app/workers?imported=${rows.length}`);
  });
}
