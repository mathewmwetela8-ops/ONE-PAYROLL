// Make someone a One Digital superadmin and print a one-time link to set their password.
//   npm run admin:create -- you@onedigital.co.zm "Your Name"
import { db } from "../src/db";
import { ensureFirstAdmin } from "../src/lib/bootstrap";

async function main() {
  const [email, ...name] = process.argv.slice(2);
  if (!email) {
    console.error('Usage: npm run admin:create -- email@example.com "Full Name"');
    process.exit(1);
  }
  const r = await ensureFirstAdmin(db, { email, name: name.join(" "), baseUrl: process.env.APP_URL ?? "http://localhost:3000", force: true });
  console.log(`${r!.user.email} is a superadmin.\nSet the password within 24 hours (then set up two-step verification):\n${r!.link}`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
