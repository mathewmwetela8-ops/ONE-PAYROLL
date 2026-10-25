"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLog, businesses, memberships } from "@/db/schema";
import { hashSecret, requireBusiness, verifySecret } from "@/lib/auth";
import { opt, safe, str } from "@/lib/action";
import type { ActionState } from "@/components/forms";

export async function saveBusiness(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user, membership } = await requireBusiness();
    if (membership.role !== "owner" && membership.role !== "admin") return { error: "Only the owner can change settings" };
    const name = str(fd, "name");
    if (name.length < 2) return { error: "Enter the business name" };
    const payDay = Number(str(fd, "payDay"));
    if (!(payDay >= 1 && payDay <= 31)) return { error: "Pay day must be between 1 and 31" };
    const wc = Number(str(fd, "workersComp") || 0);
    if (!(wc >= 0 && wc <= 20)) return { error: "Workers' Compensation rate looks wrong" };
    const funding = str(fd, "fundingMethod");
    await db
      .update(businesses)
      .set({
        name,
        tpin: opt(fd, "tpin"),
        napsaEmployerNo: opt(fd, "napsa"),
        nhimaEmployerNo: opt(fd, "nhima"),
        phone: opt(fd, "phone"),
        email: opt(fd, "email"),
        address: opt(fd, "address"),
        payDay,
        nhimaOn: str(fd, "nhimaOn") === "basic" ? "basic" : "gross",
        proRataBasis: str(fd, "proRataBasis") === "working" ? "working" : "calendar",
        workersCompBp: Math.round(wc * 100),
        fundingMethod: ["airtel", "mtn", "zamtel", "bank"].includes(funding) ? (funding as "airtel") : null,
        fundingAccount: opt(fd, "fundingAccount"),
      })
      .where(eq(businesses.id, business.id));
    await db
      .insert(auditLog)
      .values({ businessId: business.id, userId: user.id, action: "update", entity: "business", entityId: business.id });
    revalidatePath("/app", "layout");
    return { ok: "Settings saved" };
  });
}

export async function changePin(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user, membership } = await requireBusiness();
    if (!(await verifySecret(str(fd, "current"), membership.approvalPinHash))) return { error: "Current PIN is not right" };
    const pin = str(fd, "pin");
    if (!/^\d{4,6}$/.test(pin)) return { error: "New PIN must be 4 to 6 digits" };
    await db
      .update(memberships)
      .set({ approvalPinHash: await hashSecret(pin) })
      .where(and(eq(memberships.userId, user.id), eq(memberships.businessId, business.id)));
    await db
      .insert(auditLog)
      .values({ businessId: business.id, userId: user.id, action: "change_pin", entity: "membership", entityId: user.id });
    return { ok: "PIN changed" };
  });
}

export async function saveAutomation(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user, membership } = await requireBusiness();
    if (membership.role !== "owner" && membership.role !== "admin") return { error: "Only the owner can change settings" };
    const reportsEmail = opt(fd, "reportsEmail");
    if (reportsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reportsEmail)) return { error: "Enter a valid email address for reports" };
    const autoReportsEmail = fd.get("autoReportsEmail") === "on";
    if (autoReportsEmail && !reportsEmail) return { error: "Add the email address that should get the reports" };
    await db
      .update(businesses)
      .set({
        autoPayslipEmail: fd.get("autoPayslipEmail") === "on",
        autoPayslipSms: fd.get("autoPayslipSms") === "on",
        autoPayslipWhatsapp: fd.get("autoPayslipWhatsapp") === "on",
        reportsEmail,
        autoReportsEmail,
      })
      .where(eq(businesses.id, business.id));
    await db
      .insert(auditLog)
      .values({ businessId: business.id, userId: user.id, action: "update", entity: "automation", entityId: business.id });
    revalidatePath("/app", "layout");
    return { ok: "Automatic sending saved" };
  });
}
