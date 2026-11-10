// Small display helpers for the admin pages.
export function ago(d: Date | string | null | undefined) {
  if (!d) return "never";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} days ago`;
  return new Date(d).toLocaleDateString("en-ZM", { day: "numeric", month: "short", year: "numeric" });
}

export const when = (d: Date | string) =>
  new Date(d).toLocaleString("en-ZM", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lusaka" });

const ACTIONS: Record<string, string> = {
  company_created: "Company created",
  company_updated: "Company changed",
  company_suspended: "Company paused",
  company_reactivated: "Company switched back on",
  person_added: "Person added",
  person_removed: "Person removed",
  role_changed: "Role changed",
  invite_resent: "Invitation sent again",
  reset_sent: "Password reset link sent",
  user_disabled: "Person switched off",
  user_enabled: "Person switched on",
  user_unlocked: "Login unlocked",
  user_signed_out: "Signed out everywhere",
  totp_reset: "Two-step verification reset",
  staff_role_changed: "Staff role changed",
  staff_added: "Staff added",
  update_published: "Update published",
  update_saved: "Update saved as draft",
  update_unpublished: "Update taken down",
  maintenance_on: "Maintenance mode on",
  maintenance_off: "Maintenance mode off",
  signup_setting: "Public sign-up changed",
  admin_bootstrap: "First admin created",
  account_locked: "Login locked after wrong passwords",
  password_changed: "Password changed",
  reset_requested: "Password reset asked for",
  signup: "Signed up for a free trial",
  staff_login: "Staff signed in",
  totp_enabled: "Two-step verification turned on",
  totp_failed: "Wrong two-step code",
  invite_accepted: "Invitation accepted",
  password_reset: "Password reset from a link",
  temp_password_issued: "Temporary password made",
  temp_password_used: "Logged in with a temporary password",
  support_view: "Opened by support (view only)",
  ticket_reply: "Support replied",
  ticket_note: "Support note added",
  ticket_status: "Support ticket status changed",
};
export const actionLabel = (a: string) => ACTIONS[a] ?? a.replaceAll("_", " ");

export const STATUS_TONE = { active: "good", suspended: "bad" } as const;

/** A moment `days` from now (negative for the past). */
export const fromNow = (days: number) => new Date(Date.now() + days * 86400_000);
