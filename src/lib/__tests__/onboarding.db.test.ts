// Selling flow: One Digital creates a company with a temporary password, the owner adds people,
// and customers report problems that support answers. Runs against TEST_DATABASE_URL.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/db";
import { memberships, supportTickets, users } from "@/db/schema";
import { addPerson, createCompany, issueTempPassword } from "../accounts";
import { verifySecret } from "../security/hash";
import { makeTempPassword } from "../security/temp-password";
import { addTicketMessage, openTicket, ticketThread } from "../support";

const staff = { id: "", name: "One Digital" };

beforeAll(async () => {
  process.env.APP_URL = "https://app.onepayroll.test";
  await db.execute(sql`drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade;`);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [s] = await db.insert(users).values({ email: "support@onedigital.zm", name: "Support", passwordHash: "x", platformRole: "support" }).returning();
  staff.id = s.id;
});
afterAll(async () => (db.$client as { end: () => Promise<void> }).end());

describe("temporary passwords", () => {
  it("are easy to type and different each time", () => {
    const a = makeTempPassword();
    expect(a).toMatch(/^[A-Z][a-z]+-[A-Z][a-z]+-\d{4}$/);
    expect(new Set(Array.from({ length: 50 }, makeTempPassword)).size).toBeGreaterThan(45);
  });
});

describe("selling: link and temporary password", () => {
  let businessId = "";
  let ownerId = "";
  it("creates the company and an owner who must change the password at first login", async () => {
    const r = await createCompany({
      company: { name: "Kafue Hardware", plan: "starter" },
      owner: { name: "Chanda Mulenga", email: "Chanda@KafueHardware.zm", phone: "0971234567" },
      by: staff,
      access: "temp",
    });
    businessId = r.business.id;
    ownerId = r.user.id;
    expect(r.welcome).toBeDefined();
    expect(r.welcome!.loginUrl).toBe("https://app.onepayroll.test/login");
    expect(r.welcome!.phone).toBe("260971234567");
    expect(r.welcome!.message).toContain(r.welcome!.password!);
    const [u] = await db.select().from(users).where(eq(users.id, r.user.id));
    expect(u.email).toBe("chanda@kafuehardware.zm");
    expect(u.mustChangePassword).toBe(true);
    expect(u.mustSetPassword).toBe(false);
    expect(u.tempPasswordExpiresAt!.getTime()).toBeGreaterThan(Date.now() + 6 * 86400_000);
    expect(await verifySecret(r.welcome!.password!, u.passwordHash)).toBe(true);
  });

  it("lets the owner add a payroll officer the same way", async () => {
    const r = await addPerson({ businessId, name: "Mwila Banda", email: "mwila@kafuehardware.zm", role: "admin", by: { id: ownerId, name: "Chanda" }, access: "temp" });
    const [m] = await db.select().from(memberships).where(eq(memberships.userId, r.user.id));
    expect(m.role).toBe("admin");
    expect(r.welcome!.password).toBeTruthy();
  });

  it("doesn't touch the password of someone who already uses OnePayroll", async () => {
    await db.update(users).set({ mustChangePassword: false }).where(eq(users.email, "mwila@kafuehardware.zm"));
    const other = await createCompany({ company: { name: "Second Shop", plan: "trial" }, owner: { name: "Mwila Banda", email: "mwila@kafuehardware.zm" }, by: staff, access: "temp" });
    expect(other.welcome!.password).toBeNull();
    expect(other.welcome!.message).toContain("usual password");
  });

  it("a new temporary password replaces the old one", async () => {
    const [before] = await db.select().from(users).where(eq(users.id, ownerId));
    const pw = await issueTempPassword(ownerId);
    const [after] = await db.select().from(users).where(eq(users.id, ownerId));
    expect(after.passwordHash).not.toBe(before.passwordHash);
    expect(await verifySecret(pw, after.passwordHash)).toBe(true);
  });

  it("support tickets: customer reports, staff replies and notes, customer never sees notes", async () => {
    const t = await openTicket({
      businessId,
      user: { id: ownerId, name: "Chanda", email: "chanda@kafuehardware.zm" },
      subject: "NAPSA total looks wrong",
      body: "March NAPSA is K10 higher than my calculator",
      category: "problem",
      urgent: true,
      pageUrl: "/app/returns",
    });
    expect(t.number).toBeGreaterThanOrEqual(1001);
    expect(t.status).toBe("open");
    await addTicketMessage({ ticketId: t.id, user: staff, body: "Checked: ceiling applied correctly", fromStaff: true, internal: true });
    let [row] = await db.select().from(supportTickets).where(eq(supportTickets.id, t.id));
    expect(row.status).toBe("open");
    await addTicketMessage({ ticketId: t.id, user: staff, body: "Hello Chanda, it's the NAPSA ceiling.", fromStaff: true });
    [row] = await db.select().from(supportTickets).where(eq(supportTickets.id, t.id));
    expect(row.status).toBe("answered");
    expect(await ticketThread(t.id, { includeInternal: false })).toHaveLength(2);
    expect(await ticketThread(t.id, { includeInternal: true })).toHaveLength(3);
    await addTicketMessage({ ticketId: t.id, user: { id: ownerId, name: "Chanda" }, body: "Thanks", fromStaff: false });
    [row] = await db.select().from(supportTickets).where(eq(supportTickets.id, t.id));
    expect(row.status).toBe("open");
  });
});
