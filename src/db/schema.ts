import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { PayResult } from "@/engine";

// Money columns hold whole ngwee. Every business-owned table carries
// business_id, and every query filters on it.

const money = (name: string) => bigint(name, { mode: "number" });
const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  /** One Digital staff: support can see and help companies, superadmin can also manage staff and settings. */
  platformRole: text("platform_role", { enum: ["none", "support", "superadmin"] })
    .notNull()
    .default("none"),
  /** Set on accounts created for someone else: they choose their own password from the emailed link. */
  mustSetPassword: boolean("must_set_password").notNull().default(false),
  /** Given a temporary password by One Digital or their owner: they must choose their own at first login. */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  tempPasswordExpiresAt: timestamp("temp_password_expires_at", { withTimezone: true }),
  disabled: boolean("disabled").notNull().default(false),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
  /** Two-step verification (TOTP, as in Google Authenticator). The secret is encrypted with APP_SECRET. */
  totpSecret: text("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  createdAt: createdAt(),
});

export const businesses = pgTable("businesses", {
  id: id(),
  name: text("name").notNull(),
  tpin: text("tpin"),
  napsaEmployerNo: text("napsa_employer_no"),
  nhimaEmployerNo: text("nhima_employer_no"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  payDay: integer("pay_day").notNull().default(25),
  nhimaOn: text("nhima_on", { enum: ["gross", "basic"] })
    .notNull()
    .default("gross"),
  proRataBasis: text("pro_rata_basis", { enum: ["calendar", "working"] })
    .notNull()
    .default("calendar"),
  workersCompBp: integer("workers_comp_bp").notNull().default(0),
  fundingMethod: text("funding_method", { enum: ["airtel", "mtn", "zamtel", "bank"] }),
  fundingAccount: text("funding_account"),
  /** Send each worker their payslip on these channels as soon as a pay run is approved. */
  autoPayslipEmail: boolean("auto_payslip_email").notNull().default(false),
  autoPayslipSms: boolean("auto_payslip_sms").notNull().default(false),
  autoPayslipWhatsapp: boolean("auto_payslip_whatsapp").notNull().default(false),
  /** Usually the accountant. Gets the payroll register and payslips when a pay run is approved, if switched on. */
  reportsEmail: text("reports_email"),
  autoReportsEmail: boolean("auto_reports_email").notNull().default(false),
  plan: text("plan", { enum: ["free", "trial", "starter", "business", "enterprise"] })
    .notNull()
    .default("trial"),
  /** suspended: nobody in the company can open it (unpaid, or on request). Data is kept. */
  status: text("status", { enum: ["active", "suspended"] })
    .notNull()
    .default("active"),
  suspendedReason: text("suspended_reason"),
  trialEndsAt: date("trial_ends_at"),
  /** Plan limits; null means no limit. */
  maxWorkers: integer("max_workers"),
  maxUsers: integer("max_users"),
  /** Features switched on or off for this company by One Digital, e.g. { "mobile-payouts": true }. */
  features: jsonb("features").$type<Record<string, boolean>>().notNull().default({}),
  /** The owner lets One Digital support open the company read-only to help. Every visit is logged. */
  supportAccess: boolean("support_access").notNull().default(true),
  /** Notes for One Digital staff only. */
  adminNotes: text("admin_notes"),
  createdBy: uuid("created_by"),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "admin", "viewer"] })
      .notNull()
      .default("owner"),
    approvalPinHash: text("approval_pin_hash"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.businessId] })],
);

export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /** Admin sessions only become usable after the second step (TOTP) is passed. */
  verified: boolean("verified").notNull().default(true),
  ip: text("ip"),
  userAgent: text("user_agent"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: createdAt(),
});

/** One-time links: set your password (invitations) and reset your password. Only the hash is stored. */
export const userTokens = pgTable("user_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose", { enum: ["invite", "reset"] }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** Counting attempts per key (login per email and per IP, password resets) to slow down guessing. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

/** Release notes and announcements that One Digital publishes to companies from the admin panel. */
export const releases = pgTable("releases", {
  id: id(),
  version: text("version"),
  title: text("title").notNull(),
  body: text("body").notNull(),
  kind: text("kind", { enum: ["feature", "fix", "security", "maintenance", "notice"] })
    .notNull()
    .default("feature"),
  /** Empty means every company. */
  businessIds: jsonb("business_ids").$type<string[]>().notNull().default([]),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const releaseReads = pgTable(
  "release_reads",
  {
    releaseId: uuid("release_id")
      .notNull()
      .references(() => releases.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.releaseId, t.userId] })],
);

/** Platform-wide settings, one row per key (maintenance mode, public sign-up). */
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What One Digital staff did in the admin panel, and security events (logins, lockouts). */
export const adminAudit = pgTable(
  "admin_audit",
  {
    id: id(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
    targetUserId: uuid("target_user_id").references(() => users.id, { onDelete: "set null" }),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    ip: text("ip"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_audit_at_idx").on(t.at)],
);

export type PieceRates = Record<string, { label: string; rate: number }>;

export const workers = pgTable(
  "workers",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["permanent", "contract", "casual"] }).notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phone: text("phone"),
    email: text("email"),
    nrc: text("nrc"),
    tpin: text("tpin"),
    napsaNo: text("napsa_no"),
    nhimaNo: text("nhima_no"),
    department: text("department"),
    jobTitle: text("job_title"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    payFrequency: text("pay_frequency", { enum: ["monthly", "weekly", "daily"] })
      .notNull()
      .default("monthly"),
    basicMonthly: money("basic_monthly").notNull().default(0),
    dailyRate: money("daily_rate").notNull().default(0),
    overtimeHourly: money("overtime_hourly").notNull().default(0),
    pieceRates: jsonb("piece_rates").$type<PieceRates>().notNull().default({}),
    payMethod: text("pay_method", { enum: ["airtel", "mtn", "zamtel", "bank", "cash"] })
      .notNull()
      .default("cash"),
    msisdn: text("msisdn"),
    bankName: text("bank_name"),
    bankBranch: text("bank_branch"),
    accountNumber: text("account_number"),
    exemptPaye: boolean("exempt_paye").notNull().default(false),
    exemptNapsa: boolean("exempt_napsa").notNull().default(false),
    exemptNhima: boolean("exempt_nhima").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index("workers_business_idx").on(t.businessId),
    uniqueIndex("workers_business_nrc_idx")
      .on(t.businessId, t.nrc)
      .where(sql`${t.nrc} is not null`),
  ],
);

/** Allowances and deductions that repeat every pay run until stopped. */
export const recurringItems = pgTable("recurring_items", {
  id: id(),
  businessId: uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  workerId: uuid("worker_id")
    .notNull()
    .references(() => workers.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["earning", "deduction"] }).notNull(),
  label: text("label").notNull(),
  amount: money("amount").notNull(),
  taxable: boolean("taxable").notNull().default(true),
  pensionable: boolean("pensionable").notNull().default(true),
  /** For loans: what is still owed. Deductions stop when it reaches zero. */
  balance: money("balance"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const registerEntries = pgTable(
  "register_entries",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    present: boolean("present").notNull().default(true),
    days: numeric("days", { precision: 4, scale: 2, mode: "number" }).notNull().default(1),
    units: jsonb("units").$type<Record<string, number>>().notNull().default({}),
    overtimeHours: numeric("overtime_hours", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    /** Set once the day has been paid, so it is never paid twice. */
    payRunId: uuid("pay_run_id"),
  },
  (t) => [uniqueIndex("register_worker_date_idx").on(t.workerId, t.date), index("register_business_date_idx").on(t.businessId, t.date)],
);

export const payRuns = pgTable(
  "pay_runs",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["monthly", "casual"] }).notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    payDate: date("pay_date").notNull(),
    reference: text("reference").notNull(),
    status: text("status", { enum: ["draft", "approved", "paid"] })
      .notNull()
      .default("draft"),
    approvedBy: uuid("approved_by").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("pay_runs_business_idx").on(t.businessId, t.payDate)],
);

/** One-off pay for a single run: overtime, a bonus, an advance. */
export const runAdjustments = pgTable("run_adjustments", {
  id: id(),
  businessId: uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  runId: uuid("run_id")
    .notNull()
    .references(() => payRuns.id, { onDelete: "cascade" }),
  workerId: uuid("worker_id")
    .notNull()
    .references(() => workers.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["earning", "deduction"] }).notNull(),
  label: text("label").notNull(),
  amount: money("amount").notNull(),
  taxable: boolean("taxable").notNull().default(true),
});

export const payslips = pgTable(
  "payslips",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => payRuns.id, { onDelete: "cascade" }),
    workerId: uuid("worker_id")
      .notNull()
      .references(() => workers.id),
    taxMonth: text("tax_month").notNull(),
    result: jsonb("result").$type<PayResult>().notNull(),
    gross: money("gross").notNull(),
    net: money("net").notNull(),
    shareToken: text("share_token").notNull().unique(),
    payMethod: text("pay_method").notNull(),
    payoutStatus: text("payout_status", { enum: ["pending", "sent", "paid", "failed"] })
      .notNull()
      .default("pending"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payslips_run_worker_idx").on(t.runId, t.workerId), index("payslips_worker_month_idx").on(t.workerId, t.taxMonth)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_business_idx").on(t.businessId, t.at)],
);

/** Every email, SMS and WhatsApp message OnePayroll sends or tries to send, so the owner can see what went out. */
export const messages = pgTable(
  "messages",
  {
    id: id(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    channel: text("channel", { enum: ["email", "sms", "whatsapp"] }).notNull(),
    recipient: text("recipient").notNull(),
    recipientName: text("recipient_name"),
    subject: text("subject"),
    body: text("body").notNull(),
    attachments: jsonb("attachments").$type<string[]>().notNull().default([]),
    trigger: text("trigger", { enum: ["manual", "auto"] }).notNull(),
    runId: uuid("run_id").references(() => payRuns.id, { onDelete: "set null" }),
    workerId: uuid("worker_id").references(() => workers.id, { onDelete: "set null" }),
    /** not_set_up: no provider is configured for this channel yet, so nothing left the building. */
    status: text("status", { enum: ["sent", "failed", "not_set_up", "test"] }).notNull(),
    providerId: text("provider_id"),
    error: text("error"),
    sentBy: uuid("sent_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("messages_business_idx").on(t.businessId, t.createdAt)],
);

/** Problems, questions and ideas reported from inside the app, answered by One Digital support. */
export const supportTickets = pgTable(
  "support_tickets",
  {
    id: id(),
    number: integer("number").generatedAlwaysAsIdentity({ startWith: 1001 }).notNull(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    category: text("category", { enum: ["problem", "question", "idea", "billing"] })
      .notNull()
      .default("problem"),
    urgent: boolean("urgent").notNull().default(false),
    /** open: waiting for One Digital. answered: waiting for the customer. closed: done. */
    status: text("status", { enum: ["open", "answered", "closed"] })
      .notNull()
      .default("open"),
    pageUrl: text("page_url"),
    appVersion: text("app_version"),
    userAgent: text("user_agent"),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("tickets_business_idx").on(t.businessId, t.updatedAt), index("tickets_status_idx").on(t.status, t.updatedAt)],
);

export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: id(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    fromStaff: boolean("from_staff").notNull().default(false),
    /** Staff-only notes are never shown to the customer. */
    internal: boolean("internal").notNull().default(false),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ticket_messages_ticket_idx").on(t.ticketId, t.createdAt)],
);

export type SupportTicket = typeof supportTickets.$inferSelect;
export type Business = typeof businesses.$inferSelect;
export type User = typeof users.$inferSelect;
export type Release = typeof releases.$inferSelect;
export type Worker = typeof workers.$inferSelect;
export type PayRun = typeof payRuns.$inferSelect;
export type Payslip = typeof payslips.$inferSelect;
