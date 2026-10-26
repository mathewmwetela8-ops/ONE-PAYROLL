// Creating the first One Digital superadmin on a fresh server. Runs from start-up (instrumentation.ts)
// when ADMIN_EMAIL is set, and from `npm run admin:create`. No Next.js imports, so both can use it.
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import { adminAudit, userTokens, users } from "@/db/schema";
import { randomToken, sha256 } from "./security/crypto";
import { hashSecret } from "./security/hash";

/**
 * Makes `email` a superadmin who must set a password, and returns a one-time link for it.
 * Without `force`, does nothing once any superadmin exists, so a restart never hands out new links.
 */
export async function ensureFirstAdmin(db: Db, o: { email: string; name?: string; baseUrl: string; force?: boolean }) {
  const email = o.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`"${o.email}" is not an email address`);
  if (!o.force) {
    const [any] = await db.select({ id: users.id }).from(users).where(eq(users.platformRole, "superadmin")).limit(1);
    if (any) return null;
  }
  let [u] = await db.select().from(users).where(eq(users.email, email));
  if (u) [u] = await db.update(users).set({ platformRole: "superadmin", disabled: false }).where(eq(users.id, u.id)).returning();
  else
    [u] = await db
      .insert(users)
      .values({ email, name: o.name?.trim() || email.split("@")[0], passwordHash: await hashSecret(randomToken()), mustSetPassword: true, platformRole: "superadmin" })
      .returning();

  const token = randomToken();
  await db
    .update(userTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(userTokens.userId, u.id), isNull(userTokens.usedAt)));
  await db.insert(userTokens).values({
    tokenHash: sha256(token),
    userId: u.id,
    purpose: u.mustSetPassword ? "invite" : "reset",
    expiresAt: new Date(Date.now() + 24 * 3600_000),
  });
  await db.insert(adminAudit).values({ action: "admin_bootstrap", targetUserId: u.id, detail: { email } });
  return { user: u, link: `${o.baseUrl.replace(/\/$/, "")}/set-password/${token}` };
}
