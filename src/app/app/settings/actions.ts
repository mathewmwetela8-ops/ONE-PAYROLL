"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLog, businesses, memberships, sessions, users } from "@/db/schema";
import { addPerson, describeResults, issueTempPassword, ROLE_LABEL, type Role, welcomeMessage } from "@/lib/accounts";
import { hashSecret, requireBusiness, requireOwner, revokeSessions, verifySecret } from "@/lib/auth";
import { adminLog } from "@/lib/platform";
import { passwordProblem } from "@/lib/security/password";
import { hit } from "@/lib/security/rate-limit";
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
    // Someone invited by One Digital or a colleague sets their first PIN without a current one.
    if (membership.approvalPinHash && !(await verifySecret(str(fd, "current"), membership.approvalPinHash)))
      return { error: "Current PIN is not right" };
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

export async function invitePerson(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireOwner();
    const email = str(fd, "email").toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address" };
    const role = str(fd, "role") as Role;
    if (!["owner", "admin", "viewer"].includes(role)) return { error: "Choose what they can do" };
    const access = str(fd, "access") === "link" ? "link" : "temp";
    const r = await addPerson({ businessId: business.id, name: str(fd, "name"), email, phone: opt(fd, "phone"), role, by: user, sms: fd.get("sms") === "on", access });
    await db.insert(auditLog).values({ businessId: business.id, userId: user.id, action: "invite", entity: "membership", entityId: r.user.id, detail: { email, role, access } });
    revalidatePath("/app/settings");
    if (r.welcome) return { ok: `${r.user.name} added as ${ROLE_LABEL[role]}.`, welcome: r.welcome };
    return { ok: `${r.user.name} added. ${describeResults(r.results)}.${r.results.every((x) => x.status !== "sent") && r.link ? ` Share this one-time link with them: ${r.link}` : ""}` };
  });
}

/** A team member forgot their password: the owner makes them a new temporary one to send on WhatsApp. */
export async function resetTeamPassword(userId: string, _: ActionState) {
  return safe(async () => {
    const { business, user } = await requireOwner();
    if (userId === user.id) return { error: "Use Change password for your own" };
    const rows = await db.select({ businessId: memberships.businessId }).from(memberships).where(eq(memberships.userId, userId));
    if (!rows.some((r) => r.businessId === business.id)) return { error: "They are not on your team" };
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u || u.platformRole !== "none" || rows.length > 1)
      return { error: "This person also uses OnePayroll elsewhere. Ask them to use “Forgot password”, or contact One Digital." };
    const password = await issueTempPassword(u.id);
    await revokeSessions(u.id);
    await db.insert(auditLog).values({ businessId: business.id, userId: user.id, action: "temp_password", entity: "user", entityId: u.id });
    return { ok: `New temporary password for ${u.name}.`, welcome: await welcomeMessage({ name: u.name, email: u.email, password, businessName: business.name, phone: u.phone }) };
  });
}

/** The owner decides whether One Digital support may open the company (read-only) to help. */
export async function saveSupportAccess(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { business, user } = await requireOwner();
    const on = fd.get("supportAccess") === "on";
    await db.update(businesses).set({ supportAccess: on }).where(eq(businesses.id, business.id));
    await db.insert(auditLog).values({ businessId: business.id, userId: user.id, action: "update", entity: "support_access", detail: { on } });
    revalidatePath("/app/settings");
    return { ok: on ? "One Digital support can view your account to help you" : "Support viewing is off" };
  });
}

export async function removePerson(userId: string) {
  const { business, user } = await requireOwner();
  if (userId === user.id) throw new Error("You can't remove yourself");
  await db.delete(memberships).where(and(eq(memberships.userId, userId), eq(memberships.businessId, business.id)));
  // Their sessions in this business end now.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), eq(sessions.businessId, business.id)));
  await db.insert(auditLog).values({ businessId: business.id, userId: user.id, action: "remove", entity: "membership", entityId: userId });
  revalidatePath("/app/settings");
}

export async function changePassword(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireBusiness();
    if (!(await hit(`pw:${user.id}`, 5, 900)).ok) return { error: "Too many tries. Wait 15 minutes." };
    if (!(await verifySecret(str(fd, "current"), user.passwordHash))) return { error: "Current password is not right" };
    const pw = str(fd, "password");
    const problem = passwordProblem(pw, user);
    if (problem) return { error: problem };
    await db.update(users).set({ passwordHash: await hashSecret(pw), passwordChangedAt: new Date() }).where(eq(users.id, user.id));
    await revokeSessions(user.id, true);
    await adminLog("password_changed", { actorId: user.id, targetUserId: user.id });
    return { ok: "Password changed. Every other device has been signed out." };
  });
}

export async function signOutOthers(_: ActionState) {
  return safe(async () => {
    const { user } = await requireBusiness();
    await revokeSessions(user.id, true);
    return { ok: "Signed out everywhere else" };
  });
}
