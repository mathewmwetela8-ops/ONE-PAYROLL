// What makes a password acceptable. Long beats complicated, so the rule is length plus a block on
// the passwords people try first.
const COMMON = new Set(
  [
    "password", "password1", "password123", "passw0rd", "12345678", "123456789", "1234567890", "qwerty123", "qwertyuiop",
    "iloveyou", "admin123", "welcome1", "welcome123", "letmein1", "abc12345", "11111111", "00000000", "zambia123",
    "lusaka123", "onepayroll", "onepayroll1", "payroll123", "changeme", "football1", "sunshine1",
  ].map((p) => p.toLowerCase()),
);

export const PASSWORD_HINT = "At least 10 characters. A short sentence you will remember works well.";

/** null when the password is fine, otherwise the reason it is not. */
export function passwordProblem(pw: string, ctx: { email?: string; name?: string } = {}): string | null {
  if (pw.length < 10) return "Use at least 10 characters";
  if (pw.length > 200) return "That password is too long";
  if (COMMON.has(pw.toLowerCase())) return "That password is too common. Choose another";
  if (/^(.)\1+$/.test(pw)) return "Don't use one character over and over";
  const low = pw.toLowerCase();
  const local = ctx.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 4 && low.includes(local)) return "Don't use your email address in your password";
  // Their name with only numbers or symbols added, like "Chanda2026" or "Chanda Mulenga 1!".
  const letters = low.replace(/[^a-z]/g, "");
  const names = (ctx.name ?? "").toLowerCase().split(/\s+/).map((n) => n.replace(/[^a-z]/g, "")).filter(Boolean);
  if (names.length && [names[0], names.join(""), [...names].reverse().join("")].some((n) => n.length >= 4 && letters === n))
    return "Don't use your name as your password";
  return null;
}
