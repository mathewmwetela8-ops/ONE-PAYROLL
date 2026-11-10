import "server-only";
import { and, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { businesses, memberships, rateLimits, sessions, userTokens, users, type User } from "@/db/schema";
import { getPlatformSettings } from "./platform";
import { clientIp, userAgent } from "./request";
import { randomToken, sha256 } from "./security/crypto";

const COOKIE = "op_session";

// Company users stay signed in for up to 14 days, but are signed out after 3 days without using
// the app. One Digital staff get 12 hours, and are signed out after 1 idle hour.
const LIMITS = {
  user: { maxMs: 14 * 86400_000, idleMs: 3 * 86400_000 },
  staff: { maxMs: 12 * 3600_000, idleMs: 3600_000 },
};

export { hashSecret, verifySecret } from "./security/hash";

const isStaff = (u: Pick<User, "platformRole">) => u.platformRole !== "none";

export async function startSession(user: Pick<User, "id" | "platformRole">, businessId: string | null, o: { verified?: boolean } = {}) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + LIMITS[isStaff(user) ? "staff" : "user"].maxMs);
  await db.insert(sessions).values({
    tokenHash: sha256(token),
    userId: user.id,
    businessId,
    expiresAt,
    verified: o.verified ?? true,
    ip: await clientIp(),
    userAgent: await userAgent(),
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.delete(COOKIE);
}

/** Sign a user out everywhere (after a password change, when disabled, or on request). */
export async function revokeSessions(userId: string, keepCurrent = false) {
  const token = keepCurrent ? (await cookies()).get(COOKIE)?.value : undefined;
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), token ? ne(sessions.tokenHash, sha256(token)) : undefined));
}

/** The current session, including one still waiting for its two-step code. */
export const getRawSession = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const hash = sha256(token);
  const [row] = await db
    .select({ user: users, businessId: sessions.businessId, verified: sessions.verified, lastSeenAt: sessions.lastSeenAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hash), gt(sessions.expiresAt, new Date())));
  if (!row) return null;
  const idle = Date.now() - row.lastSeenAt.getTime();
  if (row.user.disabled || idle > LIMITS[isStaff(row.user) ? "staff" : "user"].idleMs) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hash));
    return null;
  }
  // Note activity at most once a minute to keep writes down.
  if (idle > 60_000) await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.tokenHash, hash));
  return row;
});

/** The signed-in user, once any second step is done. */
export const getSession = cache(async () => {
  const s = await getRawSession();
  return s?.verified ? s : null;
});

/** Open a customer's company in read-only support view (staff), or leave it. */
export async function setSessionBusiness(businessId: string | null) {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) await db.update(sessions).set({ businessId }).where(eq(sessions.tokenHash, sha256(token)));
}

/** The signed-in user and the business they are working in, or a redirect. */
export const requireBusiness = cache(async () => {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.user.mustChangePassword) redirect("/welcome");
  if (!s.businessId) redirect(isStaff(s.user) ? "/admin" : "/onboarding");
  const [row] = await db
    .select({ business: businesses, membership: memberships })
    .from(memberships)
    .innerJoin(businesses, eq(businesses.id, memberships.businessId))
    .where(and(eq(memberships.userId, s.user.id), eq(memberships.businessId, s.businessId)));
  if (!row) {
    if (isStaff(s.user) && s.user.totpEnabled) return supportView(s.user, s.businessId);
    redirect("/onboarding");
  }
  const settings = await getPlatformSettings();
  if (settings.maintenance.on && !isStaff(s.user)) redirect("/maintenance");
  if (row.business.status === "suspended") redirect("/account-paused");
  if (row.business.plan === "trial" && row.business.trialEndsAt && row.business.trialEndsAt < new Date().toISOString().slice(0, 10))
    redirect("/account-paused");
  return { user: s.user, business: row.business, membership: row.membership, support: false as boolean };
});

/**
 * One Digital support looking at a customer's company to help them. Read-only: they get "view only"
 * rights, and any attempt to save something (a server action) is refused here, whatever the page.
 */
async function supportView(user: User, businessId: string) {
  const [business] = await db.select().from(businesses).where(eq(businesses.id, businessId));
  if (!business) redirect("/admin");
  if (!business.supportAccess) redirect(`/admin/companies/${business.id}?noaccess=1`);
  if ((await headers()).get("next-action")) throw new Error("Support view is read-only. Ask the customer to make the change, or use the admin panel.");
  const membership = { userId: user.id, businessId, role: "viewer" as const, approvalPinHash: null, createdAt: new Date() };
  return { user, business, membership, support: true as boolean };
}

export async function requireWriter() {
  const ctx = await requireBusiness();
  if (ctx.membership.role === "viewer") throw new Error("You have view-only access to this business");
  return ctx;
}

export async function requireOwner() {
  const ctx = await requireBusiness();
  if (ctx.membership.role !== "owner") throw new Error("Only the business owner can do that");
  return ctx;
}

/** One Digital staff with two-step verification on. Superadmin-only pages pass `superadmin`. */
export const requireStaff = cache(async (level: "support" | "superadmin" = "support") => {
  const raw = await getRawSession();
  if (!raw) redirect("/login?next=/admin");
  if (!isStaff(raw.user)) redirect("/app");
  if (!raw.verified) redirect("/login/verify");
  if (!raw.user.totpEnabled) redirect("/setup-2fa");
  if (level === "superadmin" && raw.user.platformRole !== "superadmin") throw new Error("Only a superadmin can do that");
  return { user: raw.user };
});

/** A one-time link token (invite or password reset). Returns the raw token for the link; only its hash is stored. */
export async function createUserToken(userId: string, purpose: "invite" | "reset", createdBy?: string | null) {
  const token = randomToken();
  const hours = purpose === "invite" ? 72 : 2;
  // An older unused link of the same kind stops working when a new one is made.
  await db
    .update(userTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(userTokens.userId, userId), eq(userTokens.purpose, purpose), isNull(userTokens.usedAt)));
  await db.insert(userTokens).values({
    tokenHash: sha256(token),
    userId,
    purpose,
    expiresAt: new Date(Date.now() + hours * 3600_000),
    createdBy: createdBy ?? null,
  });
  return token;
}

/** The user a link token belongs to, if it is unused and in date. */
export async function findUserToken(token: string) {
  const [row] = await db
    .select({ token: userTokens, user: users })
    .from(userTokens)
    .innerJoin(users, eq(users.id, userTokens.userId))
    .where(and(eq(userTokens.tokenHash, sha256(token)), isNull(userTokens.usedAt), gt(userTokens.expiresAt, new Date())));
  return row ?? null;
}

export async function useUserToken(token: string) {
  await db.update(userTokens).set({ usedAt: new Date() }).where(eq(userTokens.tokenHash, sha256(token)));
}

/** Housekeeping: drop expired sessions, links and rate-limit rows. */
export async function pruneExpired() {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.delete(userTokens).where(lt(userTokens.expiresAt, new Date(Date.now() - 30 * 86400_000)));
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(Date.now() - 86400_000)));
}
