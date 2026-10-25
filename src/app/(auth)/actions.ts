"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { auditLog, businesses, memberships, sessions, users } from "@/db/schema";
import { endSession, getSession, hashSecret, startSession, verifySecret } from "@/lib/auth";
import { safe, str, opt } from "@/lib/action";
import type { ActionState } from "@/components/forms";

const signupSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  email: z.email("Enter a valid email").transform((s) => s.toLowerCase()),
  phone: z.string().optional(),
  password: z.string().min(8, "Use at least 8 characters for your password"),
});

export async function signup(_: ActionState, fd: FormData) {
  return safe(async () => {
    const v = signupSchema.parse({
      name: str(fd, "name"),
      email: str(fd, "email"),
      phone: str(fd, "phone"),
      password: str(fd, "password"),
    });
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.email));
    if (exists) return { error: "An account with this email already exists. Log in instead." };
    const [u] = await db
      .insert(users)
      .values({ name: v.name, email: v.email, phone: v.phone || null, passwordHash: await hashSecret(v.password) })
      .returning();
    await startSession(u.id, null);
    redirect("/onboarding");
  });
}

export async function login(_: ActionState, fd: FormData) {
  return safe(async () => {
    const email = str(fd, "email").toLowerCase();
    const [u] = await db.select().from(users).where(eq(users.email, email));
    if (!u || !(await verifySecret(str(fd, "password"), u.passwordHash))) return { error: "Email or password is wrong" };
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, u.id)).limit(1);
    await startSession(u.id, m?.businessId ?? null);
    redirect(m ? "/app" : "/onboarding");
  });
}

export async function logout() {
  await endSession();
  redirect("/login");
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
