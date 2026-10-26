// Brings the database up to date, then creates the first superadmin if ADMIN_EMAIL is set and there
// is none yet. The one-time link is printed to the log.
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/db";
import { ensureFirstAdmin } from "@/lib/bootstrap";

export async function startup() {
  if (process.env.MIGRATE_ON_START !== "false") {
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    console.log("[onepayroll] database is up to date");
  }
  if (process.env.ADMIN_EMAIL) {
    const r = await ensureFirstAdmin(db, {
      email: process.env.ADMIN_EMAIL,
      name: process.env.ADMIN_NAME,
      baseUrl: process.env.APP_URL ?? "http://localhost:3000",
    });
    if (r) console.log(`[onepayroll] first admin ${r.user.email}: set a password within 24 hours at ${r.link}`);
  }
}
