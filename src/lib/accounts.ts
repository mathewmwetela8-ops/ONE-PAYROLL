import "server-only";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { businesses, memberships, users, type User } from "@/db/schema";
import { normalizeMsisdn } from "@/engine";
import { createUserToken, hashSecret } from "./auth";
import { CHANNEL_LABEL, deliver, type Channel, type Outcome } from "./delivery";
import { adminLog } from "./platform";
import { limitsFor, TRIAL_DAYS, type PlanId } from "./plans";
import { randomToken } from "./security/crypto";
import { makeTempPassword, TEMP_PASSWORD_DAYS, tempPasswordExpiry } from "./security/temp-password";
import { baseUrl } from "./share";

export type Role = "owner" | "admin" | "viewer";
export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Payroll officer", viewer: "View only" };
export type SendResult = { channel: Channel; status: Outcome["status"]; error?: string };

/** Email (and SMS when there is a phone) with the one-time link to set or reset a password. */
export async function sendAccountEmail(o: {
  user: Pick<User, "name" | "email" | "phone">;
  kind: "invite" | "reset";
  token: string;
  businessName?: string;
  invitedBy?: string;
  sms?: boolean;
}): Promise<{ link: string; results: SendResult[] }> {
  const link = `${await baseUrl()}/set-password/${o.token}`;
  const first = o.user.name.split(" ")[0];
  const text =
    o.kind === "invite"
      ? `Hello ${first},\n\n${o.invitedBy ?? "One Digital"} has set up a OnePayroll account for you${o.businessName ? ` at ${o.businessName}` : ""}.\n\nYour login email: ${o.user.email}\n\nChoose your password here (the link works once, for 3 days):\n${link}\n\nThen log in any time at ${await baseUrl()}/login\n\nOnePayroll by One Digital`
      : `Hello ${first},\n\nSomeone asked to reset the password for your OnePayroll account (${o.user.email}).\n\nChoose a new password here (the link works once, for 2 hours):\n${link}\n\nIf this wasn't you, you can ignore this email. Your password stays the same.\n\nOnePayroll by One Digital`;
  const results: SendResult[] = [];
  const email = await deliver({
    channel: "email",
    to: o.user.email,
    toName: o.user.name,
    subject: o.kind === "invite" ? "Your OnePayroll account is ready" : "Reset your OnePayroll password",
    text,
  });
  results.push({ channel: "email", status: email.status, error: email.error });
  const msisdn = o.user.phone ? normalizeMsisdn(o.user.phone) : null;
  if (o.sms && msisdn) {
    const sms = await deliver({
      channel: "sms",
      to: msisdn,
      text:
        o.kind === "invite"
          ? `OnePayroll: your account${o.businessName ? ` for ${o.businessName}` : ""} is ready. Login: ${o.user.email}. Set your password: ${link}`
          : `OnePayroll: reset your password here (2 hours): ${link}`,
    });
    results.push({ channel: "sms", status: sms.status, error: sms.error });
  }
  return { link, results };
}

/** What One Digital (or an owner) sends a new person themselves, on WhatsApp or SMS: link, login and temporary password. */
export type Welcome = { name: string; email: string; password: string | null; loginUrl: string; phone: string | null; message: string };

export async function welcomeMessage(o: { name: string; email: string; password: string | null; businessName: string; phone?: string | null }): Promise<Welcome> {
  const loginUrl = `${await baseUrl()}/login`;
  const first = o.name.split(" ")[0];
  const message = o.password
    ? `Hello ${first}, your OnePayroll account for ${o.businessName} is ready.\n\n1. Open ${loginUrl}\n2. Email: ${o.email}\n3. Temporary password: ${o.password}\n\nYou'll choose your own password straight away. The temporary one works for ${TEMP_PASSWORD_DAYS} days.\nTip: on your phone, tap "Install app" to put OnePayroll on your home screen.\n\nOnePayroll by One Digital`
    : `Hello ${first}, you now have access to ${o.businessName} on OnePayroll. Log in at ${loginUrl} with ${o.email} and your usual password.\n\nOnePayroll by One Digital`;
  return { name: o.name, email: o.email, password: o.password, loginUrl, phone: o.phone ? (normalizeMsisdn(o.phone) ?? o.phone) : null, message };
}

/** Give a person a fresh temporary password (they must change it at first login). Returns it once. */
export async function issueTempPassword(userId: string) {
  const password = makeTempPassword();
  await db
    .update(users)
    .set({ passwordHash: await hashSecret(password), mustSetPassword: false, mustChangePassword: true, tempPasswordExpiresAt: tempPasswordExpiry(), failedLogins: 0, lockedUntil: null })
    .where(eq(users.id, userId));
  return password;
}

export const describeResults = (r: SendResult[]) =>
  r
    .map((x) =>
      x.status === "sent"
        ? `${CHANNEL_LABEL[x.channel]} sent`
        : x.status === "test"
          ? `${CHANNEL_LABEL[x.channel]} logged (test mode)`
          : x.status === "not_set_up"
            ? `${CHANNEL_LABEL[x.channel]} not set up yet`
            : `${CHANNEL_LABEL[x.channel]} failed${x.error ? `: ${x.error}` : ""}`,
    )
    .join(" · ");

/**
 * Give someone access to a business. A new person gets an account that waits for them to choose
 * a password from the emailed link; someone who already has an account is just added.
 */
export async function addPerson(o: {
  businessId: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  by: { id: string; name: string };
  sms?: boolean;
  /** link: email a one-time set-password link. temp: make a temporary password to share yourself (WhatsApp/SMS). */
  access?: "link" | "temp";
}) {
  const access = o.access ?? "link";
  const email = o.email.trim().toLowerCase();
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, o.businessId));
  if (!biz) throw new Error("Company not found");
  const { maxUsers } = limitsFor(biz);
  const [{ n }] = await db.select({ n: count() }).from(memberships).where(eq(memberships.businessId, o.businessId));
  if (maxUsers !== null && n >= maxUsers) throw new Error(`This plan allows ${maxUsers} user${maxUsers === 1 ? "" : "s"}. Upgrade the plan or remove someone first.`);

  let [u] = await db.select().from(users).where(eq(users.email, email));
  const isNew = !u;
  if (!u) {
    [u] = await db
      .insert(users)
      .values({
        name: o.name.trim(),
        email,
        phone: o.phone ? (normalizeMsisdn(o.phone) ?? o.phone) : null,
        // Nobody knows this password: the person sets their own from the link.
        passwordHash: await hashSecret(randomToken()),
        mustSetPassword: true,
      })
      .returning();
  }
  const [already] = await db
    .select()
    .from(memberships)
    .where(and(eq(memberships.userId, u.id), eq(memberships.businessId, o.businessId)));
  if (already) throw new Error(`${email} already has access to ${biz.name}`);
  await db.insert(memberships).values({ userId: u.id, businessId: o.businessId, role: o.role });

  let sent: { link: string | null; results: SendResult[]; welcome?: Welcome } = { link: null, results: [] };
  const firstTime = isNew || u.mustSetPassword || u.mustChangePassword;
  if (access === "temp") {
    // Someone who already uses OnePayroll keeps their password; everyone else gets a temporary one.
    const password = firstTime ? await issueTempPassword(u.id) : null;
    sent.welcome = await welcomeMessage({ name: u.name, email: u.email, password, businessName: biz.name, phone: o.phone ?? u.phone });
  } else if (firstTime) {
    const token = await createUserToken(u.id, "invite", o.by.id);
    sent = await sendAccountEmail({ user: u, kind: "invite", token, businessName: biz.name, invitedBy: o.by.name, sms: o.sms });
  } else {
    const r = await deliver({
      channel: "email",
      to: u.email,
      toName: u.name,
      subject: `You now have access to ${biz.name} on OnePayroll`,
      text: `Hello ${u.name.split(" ")[0]},\n\n${o.by.name} has given you access to ${biz.name} on OnePayroll. Log in with your usual email and password at ${await baseUrl()}/login\n\nOnePayroll by One Digital`,
    });
    sent.results.push({ channel: "email", status: r.status, error: r.error });
  }
  await adminLog("person_added", { actorId: o.by.id, businessId: o.businessId, targetUserId: u.id, detail: { role: o.role, isNew, access } });
  return { user: u, isNew, ...sent };
}

/** A new customer company with its owner, as created by One Digital in the admin panel. */
export async function createCompany(o: {
  company: { name: string; tpin?: string | null; phone?: string | null; email?: string | null; plan: PlanId; trialDays?: number; maxWorkers?: number | null; maxUsers?: number | null; adminNotes?: string | null };
  owner: { name: string; email: string; phone?: string | null };
  by: { id: string; name: string };
  sms?: boolean;
  access?: "link" | "temp";
}) {
  const { company: c } = o;
  const [b] = await db
    .insert(businesses)
    .values({
      name: c.name.trim(),
      tpin: c.tpin || null,
      phone: c.phone || null,
      email: c.email || null,
      plan: c.plan,
      trialEndsAt: c.plan === "trial" ? new Date(Date.now() + (c.trialDays ?? TRIAL_DAYS) * 86400_000).toISOString().slice(0, 10) : null,
      maxWorkers: c.maxWorkers ?? null,
      maxUsers: c.maxUsers ?? null,
      adminNotes: c.adminNotes || null,
      createdBy: o.by.id,
    })
    .returning();
  await adminLog("company_created", { actorId: o.by.id, businessId: b.id, detail: { name: b.name, plan: b.plan } });
  try {
    const person = await addPerson({ businessId: b.id, ...o.owner, role: "owner", by: o.by, sms: o.sms, access: o.access });
    return { business: b, ...person };
  } catch (e) {
    // Keep it all-or-nothing: no company without its owner.
    await db.delete(businesses).where(eq(businesses.id, b.id));
    throw e;
  }
}
