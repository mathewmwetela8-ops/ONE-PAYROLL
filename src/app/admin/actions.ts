"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { auditLog, businesses, memberships, releases, users } from "@/db/schema";
import type { ActionState } from "@/components/forms";
import { addPerson, createCompany, describeResults, issueTempPassword, sendAccountEmail, welcomeMessage, type Role } from "@/lib/accounts";
import { opt, safe, str } from "@/lib/action";
import { createUserToken, hashSecret, requireStaff, revokeSessions, setSessionBusiness } from "@/lib/auth";
import { adminLog, setPlatformSetting } from "@/lib/platform";
import { PLANS, type PlanId } from "@/lib/plans";
import { randomToken } from "@/lib/security/crypto";
import { FEATURES } from "@/lib/features";

const email = (fd: FormData, key: string) => {
  const v = str(fd, key).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error("Enter a valid email address");
  return v;
};
const limit = (fd: FormData, key: string) => {
  const v = str(fd, key);
  if (!v) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error("Limits must be whole numbers, or empty for the plan's limit");
  return n;
};
const plan = (fd: FormData) => {
  const p = str(fd, "plan") as PlanId;
  if (!(p in PLANS)) throw new Error("Choose a plan");
  return p;
};
const accessOf = (fd: FormData) => (str(fd, "access") === "link" ? "link" : "temp") as "link" | "temp";
const linkNote = (link: string | null, results: { status: string }[]) =>
  link && !results.some((r) => r.status === "sent") ? ` Nothing could be sent yet, so share this one-time link with them yourself: ${link}` : "";

// ---------- companies ----------

export async function createCompanyAction(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const name = str(fd, "name");
    if (name.length < 2) return { error: "Enter the company name" };
    const ownerName = str(fd, "ownerName");
    if (ownerName.length < 2) return { error: "Enter the owner's name" };
    const r = await createCompany({
      company: {
        name,
        tpin: opt(fd, "tpin"),
        phone: opt(fd, "phone"),
        email: opt(fd, "companyEmail"),
        plan: plan(fd),
        trialDays: Number(str(fd, "trialDays") || 30),
        maxWorkers: limit(fd, "maxWorkers"),
        maxUsers: limit(fd, "maxUsers"),
        adminNotes: opt(fd, "adminNotes"),
      },
      owner: { name: ownerName, email: email(fd, "ownerEmail"), phone: opt(fd, "ownerPhone") },
      by: user,
      sms: fd.get("sms") === "on",
      access: accessOf(fd),
    });
    revalidatePath("/admin/companies");
    if (r.welcome)
      return { ok: `${r.business.name} is ready. Send the owner the login below, then open the company page to check on them.`, welcome: r.welcome, next: { href: `/admin/companies/${r.business.id}`, label: "Open the company page →" } };
    redirect(`/admin/companies/${r.business.id}?created=1&sent=${encodeURIComponent(describeResults(r.results))}${r.link && !r.results.some((x) => x.status === "sent") ? `&link=${encodeURIComponent(r.link)}` : ""}`);
  });
}

export async function updateCompany(id: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const features: Record<string, boolean> = {};
    for (const f of FEATURES) features[f.id] = fd.get(`f:${f.id}`) === "on";
    const values = {
      name: str(fd, "name"),
      plan: plan(fd),
      trialEndsAt: opt(fd, "trialEndsAt"),
      maxWorkers: limit(fd, "maxWorkers"),
      maxUsers: limit(fd, "maxUsers"),
      features,
      adminNotes: opt(fd, "adminNotes"),
    };
    if (values.name.length < 2) return { error: "Enter the company name" };
    await db.update(businesses).set(values).where(eq(businesses.id, id));
    await adminLog("company_updated", { actorId: user.id, businessId: id, detail: { plan: values.plan, maxWorkers: values.maxWorkers, maxUsers: values.maxUsers } });
    revalidatePath(`/admin/companies/${id}`);
    return { ok: "Saved" };
  });
}

export async function setCompanyStatus(id: string, status: "active" | "suspended", _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const reason = opt(fd, "reason");
    if (status === "suspended" && !reason) return { error: "Say why, so the company sees the reason" };
    await db.update(businesses).set({ status, suspendedReason: status === "suspended" ? reason : null }).where(eq(businesses.id, id));
    await adminLog(status === "suspended" ? "company_suspended" : "company_reactivated", { actorId: user.id, businessId: id, detail: { reason } });
    revalidatePath(`/admin/companies/${id}`);
    return { ok: status === "suspended" ? "Paused. Its users see your reason when they log in." : "Switched back on" };
  });
}

export async function addCompanyUser(businessId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const role = str(fd, "role") as Role;
    if (!["owner", "admin", "viewer"].includes(role)) return { error: "Choose a role" };
    const name = str(fd, "name");
    if (name.length < 2) return { error: "Enter their name" };
    const r = await addPerson({ businessId, name, email: email(fd, "email"), phone: opt(fd, "phone"), role, by: user, sms: fd.get("sms") === "on", access: accessOf(fd) });
    revalidatePath(`/admin/companies/${businessId}`);
    if (r.welcome) return { ok: `${r.user.name} added.`, welcome: r.welcome };
    return { ok: `${r.user.name} added. ${describeResults(r.results)}.${linkNote(r.link, r.results)}` };
  });
}

export async function changeCompanyRole(businessId: string, userId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const role = str(fd, "role") as Role;
    if (!["owner", "admin", "viewer"].includes(role)) return { error: "Choose a role" };
    await db.update(memberships).set({ role }).where(and(eq(memberships.businessId, businessId), eq(memberships.userId, userId)));
    await adminLog("role_changed", { actorId: user.id, businessId, targetUserId: userId, detail: { role } });
    revalidatePath(`/admin/companies/${businessId}`);
    return { ok: "Role changed" };
  });
}

export async function removeCompanyUser(businessId: string, userId: string) {
  const { user } = await requireStaff();
  await db.delete(memberships).where(and(eq(memberships.businessId, businessId), eq(memberships.userId, userId)));
  await revokeSessions(userId);
  await adminLog("person_removed", { actorId: user.id, businessId, targetUserId: userId });
  revalidatePath(`/admin/companies/${businessId}`);
}

/** Open a customer's company read-only to help them. Logged for One Digital and shown in the customer's activity. */
export async function openSupportView(businessId: string) {
  const { user } = await requireStaff();
  const [b] = await db.select().from(businesses).where(eq(businesses.id, businessId));
  if (!b) throw new Error("Company not found");
  if (!b.supportAccess) redirect(`/admin/companies/${businessId}?noaccess=1`);
  await setSessionBusiness(businessId);
  await adminLog("support_view", { actorId: user.id, businessId });
  await db.insert(auditLog).values({ businessId, userId: user.id, action: "support_view", entity: "business", entityId: businessId, detail: { by: `One Digital support (${user.name})` } });
  redirect("/app");
}

export async function exitSupportView() {
  await requireStaff();
  await setSessionBusiness(null);
  redirect("/admin");
}

// ---------- users ----------

async function linkFor(userId: string, kind: "invite" | "reset", by: { id: string }) {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new Error("User not found");
  const token = await createUserToken(u.id, kind, by.id);
  const r = await sendAccountEmail({ user: u, kind, token, invitedBy: "One Digital", sms: true });
  await adminLog(kind === "invite" ? "invite_resent" : "reset_sent", { actorId: by.id, targetUserId: u.id });
  return r;
}

export async function sendUserLink(userId: string, _: ActionState) {
  return safe(async () => {
    const { user } = await requireStaff();
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u) return { error: "User not found" };
    const r = await linkFor(userId, u.mustSetPassword ? "invite" : "reset", user);
    return { ok: `${u.mustSetPassword ? "New invitation" : "Password reset link"}: ${describeResults(r.results)}.${linkNote(r.link, r.results)}` };
  });
}

export async function newTempPassword(userId: string, _: ActionState) {
  return safe(async () => {
    const { user } = await requireStaff();
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u) return { error: "User not found" };
    if (u.platformRole !== "none") return { error: "One Digital staff use reset links, not temporary passwords" };
    const password = await issueTempPassword(u.id);
    await revokeSessions(u.id);
    await adminLog("temp_password_issued", { actorId: user.id, targetUserId: u.id });
    const [m] = await db.select({ name: businesses.name }).from(memberships).innerJoin(businesses, eq(businesses.id, memberships.businessId)).where(eq(memberships.userId, u.id)).limit(1);
    return { ok: "New temporary password made. Their old password no longer works.", welcome: await welcomeMessage({ name: u.name, email: u.email, password, businessName: m?.name ?? "your company", phone: u.phone }) };
  });
}

export async function setUserDisabled(userId: string, disabled: boolean, _: ActionState) {
  return safe(async () => {
    const { user } = await requireStaff();
    if (userId === user.id) return { error: "You can't switch yourself off" };
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (u?.platformRole === "superadmin" && user.platformRole !== "superadmin") return { error: "Only a superadmin can do that" };
    await db.update(users).set({ disabled }).where(eq(users.id, userId));
    if (disabled) await revokeSessions(userId);
    await adminLog(disabled ? "user_disabled" : "user_enabled", { actorId: user.id, targetUserId: userId });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: disabled ? "Switched off and signed out everywhere" : "Switched back on" };
  });
}

export async function unlockUser(userId: string, _: ActionState) {
  return safe(async () => {
    const { user } = await requireStaff();
    await db.update(users).set({ failedLogins: 0, lockedUntil: null }).where(eq(users.id, userId));
    await adminLog("user_unlocked", { actorId: user.id, targetUserId: userId });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: "Unlocked" };
  });
}

export async function signOutUser(userId: string, _: ActionState) {
  return safe(async () => {
    const { user } = await requireStaff();
    await revokeSessions(userId);
    await adminLog("user_signed_out", { actorId: user.id, targetUserId: userId });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: "Signed out on every device" };
  });
}

export async function resetUserTotp(userId: string, _: ActionState) {
  return safe(async () => {
    const { user } = await requireStaff("superadmin");
    await db.update(users).set({ totpEnabled: false, totpSecret: null }).where(eq(users.id, userId));
    await revokeSessions(userId);
    await adminLog("totp_reset", { actorId: user.id, targetUserId: userId });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: "Two-step verification reset. They set it up again at their next login." };
  });
}

export async function setStaffRole(userId: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff("superadmin");
    const role = str(fd, "platformRole") as "none" | "support" | "superadmin";
    if (!["none", "support", "superadmin"].includes(role)) return { error: "Choose a role" };
    if (userId === user.id && role !== "superadmin") return { error: "Ask another superadmin to change your own role" };
    await db.update(users).set({ platformRole: role }).where(eq(users.id, userId));
    await revokeSessions(userId);
    await adminLog("staff_role_changed", { actorId: user.id, targetUserId: userId, detail: { role } });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: "Role changed. They sign in again to pick it up." };
  });
}

export async function addStaff(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff("superadmin");
    const e = email(fd, "email");
    const role = str(fd, "platformRole") as "support" | "superadmin";
    if (!["support", "superadmin"].includes(role)) return { error: "Choose a role" };
    const [existing] = await db.select().from(users).where(eq(users.email, e));
    let u = existing;
    if (u) await db.update(users).set({ platformRole: role }).where(eq(users.id, u.id));
    else
      [u] = await db
        .insert(users)
        .values({ name: str(fd, "name") || e, email: e, phone: opt(fd, "phone"), passwordHash: await hashSecret(randomToken()), mustSetPassword: true, platformRole: role })
        .returning();
    await adminLog("staff_added", { actorId: user.id, targetUserId: u.id, detail: { role } });
    const r = existing ? null : await linkFor(u.id, "invite", user);
    revalidatePath("/admin/users");
    return { ok: existing ? `${u.email} is now ${role}.` : `Invitation: ${describeResults(r!.results)}.${linkNote(r!.link, r!.results)}` };
  });
}

// ---------- updates ----------

export async function saveRelease(id: string | null, _: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff();
    const title = str(fd, "title");
    const body = str(fd, "body");
    if (title.length < 3 || body.length < 3) return { error: "Give the update a title and a few words about it" };
    const kind = str(fd, "kind") as "feature" | "fix" | "security" | "maintenance" | "notice";
    const audience = str(fd, "audience");
    const businessIds = audience === "some" ? fd.getAll("businessIds").map(String).filter(Boolean) : [];
    if (audience === "some" && !businessIds.length) return { error: "Pick at least one company, or send it to everyone" };
    const publish = fd.get("publish") === "now";
    const values = { title, body, kind, version: opt(fd, "version"), businessIds, ...(publish ? { publishedAt: new Date() } : {}) };
    let rid = id;
    if (id) await db.update(releases).set(values).where(eq(releases.id, id));
    else [{ id: rid }] = await db.insert(releases).values({ ...values, createdBy: user.id }).returning({ id: releases.id });
    await adminLog(publish ? "update_published" : "update_saved", { actorId: user.id, detail: { id: rid, title, audience: businessIds.length || "all" } });
    revalidatePath("/admin/updates");
    redirect(`/admin/updates?saved=${publish ? "published" : "draft"}`);
  });
}

export async function unpublishRelease(id: string) {
  const { user } = await requireStaff();
  await db.update(releases).set({ publishedAt: null }).where(eq(releases.id, id));
  await adminLog("update_unpublished", { actorId: user.id, detail: { id } });
  revalidatePath("/admin/updates");
}

// ---------- platform settings ----------

export async function saveMaintenance(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff("superadmin");
    const on = fd.get("on") === "on";
    const message = str(fd, "message") || "OnePayroll is being updated. Please try again in a few minutes.";
    await setPlatformSetting("maintenance", { on, message }, user.id);
    await adminLog(on ? "maintenance_on" : "maintenance_off", { actorId: user.id, detail: { message } });
    revalidatePath("/admin/settings");
    return { ok: on ? "Maintenance mode is on. Only One Digital staff can use the app." : "Maintenance mode is off" };
  });
}

export async function saveSignup(_: ActionState, fd: FormData) {
  return safe(async () => {
    const { user } = await requireStaff("superadmin");
    const on = fd.get("publicSignup") === "on";
    await setPlatformSetting("publicSignup", on, user.id);
    await adminLog("signup_setting", { actorId: user.id, detail: { on } });
    revalidatePath("/admin/settings");
    return { ok: on ? "Anyone can start a free trial from the website" : "Only One Digital can create accounts now" };
  });
}
