"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { auditLog, businesses, memberships, sessions, users } from "@/db/schema";
import {
  createUserToken,
  endSession,
  findUserToken,
  getRawSession,
  getSession,
  hashSecret,
  revokeSessions,
  startSession,
  useUserToken,
  verifySecret,
} from "@/lib/auth";
import { safe, str, opt } from "@/lib/action";
import { sendAccountEmail } from "@/lib/accounts";
import { adminLog, getPlatformSettings } from "@/lib/platform";
import { TRIAL_DAYS } from "@/lib/plans";
import { clientIp } from "@/lib/request";
import { decrypt } from "@/lib/security/crypto";
import { passwordProblem } from "@/lib/security/password";
import { clearHits, hit } from "@/lib/security/rate-limit";
import { verifyTotp } from "@/lib/security/totp";
import type { ActionState } from "@/components/forms";

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") ? n : "");

const signupSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  email: z.email("Enter a valid email").transform((s) => s.toLowerCase()),
  phone: z.string().optional(),
  password: z.string(),
});

export async function signup(_: ActionState, fd: FormData) {
  return safe(async () => {
    if (!(await getPlatformSettings()).publicSignup) return { error: "Sign-up is closed. Contact One Digital to get an account." };
    if (!(await hit(`signup:${await clientIp()}`, 5, 3600)).ok) return { error: "Too many sign-ups from here. Try again in an hour." };
    const v = signupSchema.parse({
      name: str(fd, "name"),
      email: str(fd, "email"),
      phone: str(fd, "phone"),
      password: str(fd, "password"),
    });
    const problem = passwordProblem(v.password, v);
    if (problem) return { error: problem };
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.email));
    if (exists) return { error: "An account with this email already exists. Log in instead." };
    const [u] = await db
      .insert(users)
      .values({ name: v.name, email: v.email, phone: v.phone || null, passwordHash: await hashSecret(v.password), passwordChangedAt: new Date() })
      .returning();
    await adminLog("signup", { targetUserId: u.id });
    await startSession(u, null);
    redirect("/onboarding");
  });
}

export async function login(_: ActionState, fd: FormData) {
  return safe(async () => {
    const email = str(fd, "email").toLowerCase();
    const wrong = { error: "Email or password is wrong" };
    const ip = await clientIp();
    const byIp = await hit(`login-ip:${ip}`, 30, 900);
    if (!byIp.ok) return { error: `Too many attempts. Try again in ${Math.ceil(byIp.retryAfter / 60)} minutes.` };

    const [u] = await db.select().from(users).where(eq(users.email, email));
    if (!u) {
      await verifySecret(str(fd, "password"), "scrypt$AAAA$AAAA").catch(() => false); // same work either way
      return wrong;
    }
    if (u.lockedUntil && u.lockedUntil > new Date()) {
      const mins = Math.ceil((u.lockedUntil.getTime() - Date.now()) / 60_000);
      return { error: `This account is locked after too many wrong passwords. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or reset your password.` };
    }
    if (!(await verifySecret(str(fd, "password"), u.passwordHash))) {
      const failed = u.failedLogins + 1;
      const lock = failed >= LOCK_AFTER;
      await db
        .update(users)
        .set({ failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : u.lockedUntil })
        .where(eq(users.id, u.id));
      if (lock) {
        await adminLog("account_locked", { targetUserId: u.id });
        return { error: `Too many wrong passwords. The account is locked for ${LOCK_MINUTES} minutes. You can reset your password instead.` };
      }
      return wrong;
    }
    if (u.disabled) return { error: "This account has been switched off. Contact your administrator." };
    if (u.mustSetPassword) return { error: "Finish setting up your account with the link we sent you first, or reset your password." };
    if (u.mustChangePassword && u.tempPasswordExpiresAt && u.tempPasswordExpiresAt < new Date())
      return { error: "This temporary password has expired. Ask One Digital, or your company owner, for a new one." };

    await db.update(users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, u.id));
    const staff = u.platformRole !== "none";
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, u.id)).limit(1);
    // One Digital staff always confirm a code from their authenticator app before anything opens.
    await startSession(u, m?.businessId ?? null, { verified: !staff });
    if (staff) {
      await adminLog("staff_login", { actorId: u.id });
      redirect(u.totpEnabled ? "/login/verify" : "/setup-2fa");
    }
    if (u.mustChangePassword) {
      await adminLog("temp_password_used", { targetUserId: u.id });
      redirect("/welcome");
    }
    const next = safeNext(str(fd, "next"));
    redirect(next || (m ? "/app" : "/onboarding"));
  });
}

export async function verifyLogin(_: ActionState, fd: FormData) {
  return safe(async () => {
    const s = await getRawSession();
    if (!s) redirect("/login");
    if (!(await hit(`totp:${s.user.id}`, 6, 600)).ok) return { error: "Too many wrong codes. Wait 10 minutes and try again." };
    if (!s.user.totpSecret || !verifyTotp(decrypt(s.user.totpSecret), str(fd, "code"))) {
      await adminLog("totp_failed", { targetUserId: s.user.id });
      return { error: "That code is not right. Check the time on your phone and try the newest code." };
    }
    await clearHits(`totp:${s.user.id}`);
    await endSession();
    await startSession(s.user, s.businessId, { verified: true });
    redirect("/admin");
  });
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/** Always answers the same way, so nobody can use it to find out who has an account. */
export async function requestReset(_: ActionState, fd: FormData) {
  return safe(async () => {
    const email = str(fd, "email").toLowerCase();
    const ok = { ok: "If that email has an account, a link to reset the password is on its way. It works for 2 hours." };
    if (!(await hit(`reset-ip:${await clientIp()}`, 10, 3600)).ok || !(await hit(`reset:${email}`, 3, 3600)).ok) return ok;
    const [u] = await db.select().from(users).where(eq(users.email, email));
    if (!u || u.disabled) return ok;
    const token = await createUserToken(u.id, "reset");
    await sendAccountEmail({ user: u, kind: "reset", token });
    await adminLog("reset_requested", { targetUserId: u.id });
    return ok;
  });
}

/** Choosing a password from an invitation or reset link. Signs out every other device. */
export async function setPassword(token: string, _: ActionState, fd: FormData) {
  return safe(async () => {
    const found = await findUserToken(token);
    if (!found) return { error: "This link has expired or was already used. Ask for a new one." };
    const pw = str(fd, "password");
    if (pw !== str(fd, "confirm")) return { error: "The two passwords are different" };
    const problem = passwordProblem(pw, found.user);
    if (problem) return { error: problem };
    const u = found.user;
    await db
      .update(users)
      .set({ passwordHash: await hashSecret(pw), mustSetPassword: false, mustChangePassword: false, tempPasswordExpiresAt: null, failedLogins: 0, lockedUntil: null, passwordChangedAt: new Date() })
      .where(eq(users.id, u.id));
    await useUserToken(token);
    await revokeSessions(u.id);
    await adminLog(found.token.purpose === "invite" ? "invite_accepted" : "password_reset", { targetUserId: u.id });
    if (u.disabled) redirect("/login");
    if (u.platformRole !== "none") redirect("/login?set=1");
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, u.id)).limit(1);
    await startSession(u, m?.businessId ?? null);
    redirect(m ? "/app" : "/onboarding");
  });
}

/** First login with a temporary password: the person chooses their own before anything opens. */
export async function chooseOwnPassword(_: ActionState, fd: FormData) {
  return safe(async () => {
    const s = await getSession();
    if (!s) redirect("/login");
    const u = s.user;
    if (!u.mustChangePassword) redirect("/app");
    const pw = str(fd, "password");
    if (pw !== str(fd, "confirm")) return { error: "The two passwords are different" };
    if (await verifySecret(pw, u.passwordHash)) return { error: "Choose a new password, not the temporary one" };
    const problem = passwordProblem(pw, u);
    if (problem) return { error: problem };
    await db
      .update(users)
      .set({ passwordHash: await hashSecret(pw), mustChangePassword: false, tempPasswordExpiresAt: null, passwordChangedAt: new Date() })
      .where(eq(users.id, u.id));
    await revokeSessions(u.id, true);
    await adminLog("invite_accepted", { targetUserId: u.id, detail: { via: "temp_password" } });
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, u.id)).limit(1);
    redirect(m ? "/app?welcome=1" : "/onboarding");
  });
}

export async function createBusiness(_: ActionState, fd: FormData) {
  return safe(async () => {
    const s = await getSession();
    if (!s) redirect("/login");
    const name = str(fd, "name");
    if (name.length < 2) return { error: "Enter your business name" };
    const payDay = Number(str(fd, "payDay") || 25);
    if (!(payDay >= 1 && payDay <= 31)) return { error: "Pay day must be between 1 and 31" };
    const pin = str(fd, "pin");
    if (!/^\d{4,6}$/.test(pin)) return { error: "Choose a 4 to 6 digit approval PIN" };

    const biz = await db.transaction(async (tx) => {
      const [b] = await tx
        .insert(businesses)
        .values({
          name,
          tpin: opt(fd, "tpin"),
          napsaEmployerNo: opt(fd, "napsa"),
          nhimaEmployerNo: opt(fd, "nhima"),
          phone: opt(fd, "phone"),
          payDay,
          plan: "trial",
          trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86400_000).toISOString().slice(0, 10),
        })
        .returning();
      await tx.insert(memberships).values({ userId: s.user.id, businessId: b.id, role: "owner", approvalPinHash: await hashSecret(pin) });
      await tx.insert(auditLog).values({ businessId: b.id, userId: s.user.id, action: "create", entity: "business", entityId: b.id });
      return b;
    });
    // Point every open session for this user at the new business.
    await db.update(sessions).set({ businessId: biz.id }).where(eq(sessions.userId, s.user.id));
    redirect("/app");
  });
}

/** One Digital staff turn on two-step verification by confirming a first code from their app. */
export async function enableTotp(_: ActionState, fd: FormData) {
  return safe(async () => {
    const s = await getRawSession();
    if (!s || s.user.platformRole === "none") redirect("/login");
    if (!s.user.totpSecret) return { error: "Reload the page to get a new code" };
    if (!(await hit(`totp:${s.user.id}`, 6, 600)).ok) return { error: "Too many wrong codes. Wait 10 minutes and try again." };
    if (!verifyTotp(decrypt(s.user.totpSecret), str(fd, "code")))
      return { error: "That code is not right. Check the time on your phone is set automatically, then try the newest code." };
    await db.update(users).set({ totpEnabled: true }).where(eq(users.id, s.user.id));
    await adminLog("totp_enabled", { actorId: s.user.id, targetUserId: s.user.id });
    await endSession();
    await startSession(s.user, s.businessId, { verified: true });
    redirect("/admin");
  });
}
