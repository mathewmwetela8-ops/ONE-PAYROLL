import { sql } from "drizzle-orm";
import { db } from "@/db";
import { APP_VERSION } from "@/lib/version";

export const dynamic = "force-dynamic";

// For the host's health check and uptime monitoring: 200 when the app can reach its database.
export async function GET() {
  const started = Date.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, version: APP_VERSION, dbMs: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, version: APP_VERSION }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
