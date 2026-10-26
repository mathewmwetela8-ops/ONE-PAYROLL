// Bootstrap, rate limits and plan limits against a real PostgreSQL database (TEST_DATABASE_URL).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { ensureFirstAdmin } from "../bootstrap";
import { assertWorkerRoom } from "../limits";
import { sha256 } from "../security/crypto";
import { clearHits, hit } from "../security/rate-limit";

const { businesses, userTokens, workers } = schema;

beforeAll(async () => {
  await db.execute(sql`drop schema if exists public cascade; create schema public; drop schema if exists drizzle cascade;`);
  await migrate(db, { migrationsFolder: "./drizzle" });
});
afterAll(async () => (db.$client as { end: () => Promise<void> }).end());

describe("first admin", () => {
  it("creates a superadmin with a one-time link, once", async () => {
    const r = await ensureFirstAdmin(db, { email: " Boss@OneDigital.zm ", name: "Boss", baseUrl: "https://onepayroll.co.zm/" });
    expect(r!.user.email).toBe("boss@onedigital.zm");
    expect(r!.user.platformRole).toBe("superadmin");
    expect(r!.user.mustSetPassword).toBe(true);
    const token = r!.link.split("/set-password/")[1];
    expect(r!.link.startsWith("https://onepayroll.co.zm/set-password/")).toBe(true);
    const [t] = await db.select().from(userTokens).where(eq(userTokens.tokenHash, sha256(token)));
    expect(t.purpose).toBe("invite");
    // A restart with ADMIN_EMAIL still set does nothing more.
    expect(await ensureFirstAdmin(db, { email: "other@onedigital.zm", baseUrl: "x" })).toBeNull();
  });
  it("with force, promotes an existing person and replaces their old link", async () => {
    const first = await ensureFirstAdmin(db, { email: "boss@onedigital.zm", baseUrl: "x", force: true });
    const second = await ensureFirstAdmin(db, { email: "boss@onedigital.zm", baseUrl: "x", force: true });
    const open = await db.select().from(userTokens).where(sql`${userTokens.userId} = ${second!.user.id} and ${userTokens.usedAt} is null`);
    expect(open).toHaveLength(1);
    expect(open[0].tokenHash).toBe(sha256(second!.link.split("/set-password/")[1]));
    expect(first!.link).not.toBe(second!.link);
  });
  it("rejects something that isn't an email", async () => {
    await expect(ensureFirstAdmin(db, { email: "nope", baseUrl: "x", force: true })).rejects.toThrow(/not an email/);
  });
});

describe("rate limits", () => {
  it("allows the limit, then blocks until cleared", async () => {
    for (let i = 0; i < 3; i++) expect((await hit("t:ip", 3, 60)).ok).toBe(true);
    const blocked = await hit("t:ip", 3, 60);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
    await clearHits("t:ip");
    expect((await hit("t:ip", 3, 60)).ok).toBe(true);
  });
});

describe("plan limits", () => {
  it("stops a company going over its worker limit", async () => {
    const [b] = await db.insert(businesses).values({ name: "Tiny Shop", plan: "free" }).returning();
    await db.insert(workers).values(
      Array.from({ length: 4 }, (_, i) => ({ businessId: b.id, type: "permanent" as const, firstName: `W${i}`, lastName: "Test" })),
    );
    await expect(assertWorkerRoom(b, 1)).resolves.toBeUndefined();
    await expect(assertWorkerRoom(b, 2)).rejects.toThrow(/5/);
    await db.update(businesses).set({ maxWorkers: 10 }).where(eq(businesses.id, b.id));
    const [raised] = await db.select().from(businesses).where(eq(businesses.id, b.id));
    await expect(assertWorkerRoom(raised, 6)).resolves.toBeUndefined();
  });
});
