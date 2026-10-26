import "server-only";
import nodemailer from "nodemailer";
import { db } from "@/db";
import { messages } from "@/db/schema";

// Sending email, SMS and WhatsApp. Each channel switches on when its provider keys are in the
// environment (see .env.example). Until then a message is logged with status "not_set_up", so the
// owner can see what would have gone out and nothing fails silently.
//
//   Email:    SMTP_URL and EMAIL_FROM (any SMTP service: Google Workspace, Zoho, Mailgun, Resend…)
//   SMS:      AFRICASTALKING_USERNAME and AFRICASTALKING_API_KEY (optional SMS_SENDER_ID),
//             or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM
//   WhatsApp: WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID, with an approved template named
//             WHATSAPP_TEMPLATE (default "payslip_ready") taking the message's body parameters
//   DELIVERY_MODE=test logs every message as "test" without sending (local work and automated tests).

export type Channel = "email" | "sms" | "whatsapp";
export const CHANNELS: Channel[] = ["email", "sms", "whatsapp"];
export const CHANNEL_LABEL: Record<Channel, string> = { email: "Email", sms: "SMS", whatsapp: "WhatsApp" };

export type Attachment = { filename: string; content: Uint8Array; contentType: string };
export type Outgoing = {
  channel: Channel;
  /** Email address, or an MSISDN such as 260971234567 for SMS and WhatsApp. */
  to: string;
  toName?: string | null;
  subject?: string;
  text: string;
  attachments?: Attachment[];
  /** WhatsApp only: the template's body parameters, in order. */
  whatsappParams?: string[];
};
export type Outcome = { status: "sent" | "failed" | "not_set_up" | "test"; providerId?: string; error?: string };

const env = (k: string) => process.env[k]?.trim() || undefined;
const testMode = () => env("DELIVERY_MODE") === "test";

/** Which provider each channel would use right now, for the settings page. */
export function channelSetup(): Record<Channel, { ready: boolean; provider: string | null }> {
  const sms = env("AFRICASTALKING_API_KEY") ? "Africa's Talking" : env("TWILIO_ACCOUNT_SID") ? "Twilio" : null;
  return {
    email: { ready: testMode() || !!(env("SMTP_URL") && env("EMAIL_FROM")), provider: env("SMTP_URL") ? "SMTP" : null },
    sms: { ready: testMode() || !!sms, provider: sms },
    whatsapp: {
      ready: testMode() || !!(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID")),
      provider: env("WHATSAPP_TOKEN") ? "WhatsApp Business" : null,
    },
  };
}

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;

async function sendEmail(o: Outgoing): Promise<Outcome> {
  transport ??= nodemailer.createTransport(env("SMTP_URL")!);
  const info = await transport.sendMail({
    from: env("EMAIL_FROM"),
    to: o.toName ? { name: o.toName, address: o.to } : o.to,
    subject: o.subject ?? "From OnePayroll",
    text: o.text,
    attachments: o.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.contentType })),
  });
  return { status: "sent", providerId: info.messageId };
}

async function sendSms(o: Outgoing): Promise<Outcome> {
  const to = `+${o.to}`;
  if (env("AFRICASTALKING_API_KEY")) {
    const form = new URLSearchParams({ username: env("AFRICASTALKING_USERNAME") ?? "sandbox", to, message: o.text });
    if (env("SMS_SENDER_ID")) form.set("from", env("SMS_SENDER_ID")!);
    const res = await fetch("https://api.africastalking.com/version1/messaging", {
      method: "POST",
      headers: { apiKey: env("AFRICASTALKING_API_KEY")!, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const json = (await res.json().catch(() => null)) as {
      SMSMessageData?: { Recipients?: { status: string; messageId: string }[] };
    } | null;
    const r = json?.SMSMessageData?.Recipients?.[0];
    return r?.status === "Success"
      ? { status: "sent", providerId: r.messageId }
      : { status: "failed", error: r?.status ?? `HTTP ${res.status}` };
  }
  const sid = env("TWILIO_ACCOUNT_SID")!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${env("TWILIO_AUTH_TOKEN")}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: env("TWILIO_FROM") ?? "", Body: o.text }),
  });
  const json = (await res.json().catch(() => null)) as { sid?: string; message?: string } | null;
  return res.ok && json?.sid
    ? { status: "sent", providerId: json.sid }
    : { status: "failed", error: json?.message ?? `HTTP ${res.status}` };
}

async function sendWhatsapp(o: Outgoing): Promise<Outcome> {
  // Messages a business starts must use a template approved by Meta.
  const res = await fetch(`https://graph.facebook.com/v21.0/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: o.to,
      type: "template",
      template: {
        name: env("WHATSAPP_TEMPLATE") ?? "payslip_ready",
        language: { code: env("WHATSAPP_TEMPLATE_LANG") ?? "en" },
        components: [{ type: "body", parameters: (o.whatsappParams ?? [o.text]).map((text) => ({ type: "text", text })) }],
      },
    }),
  });
  const json = (await res.json().catch(() => null)) as { messages?: { id: string }[]; error?: { message: string } } | null;
  return res.ok && json?.messages?.[0]
    ? { status: "sent", providerId: json.messages[0].id }
    : { status: "failed", error: json?.error?.message ?? `HTTP ${res.status}` };
}

export async function deliver(o: Outgoing): Promise<Outcome> {
  if (testMode()) return { status: "test" };
  if (!channelSetup()[o.channel].ready) return { status: "not_set_up" };
  try {
    if (o.channel === "email") return await sendEmail(o);
    if (o.channel === "sms") return await sendSms(o);
    return await sendWhatsapp(o);
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message : String(e) };
  }
}

/** Send one message and record it in the outbox. */
export async function sendAndLog(
  o: Outgoing,
  meta: { businessId: string; trigger: "manual" | "auto"; runId?: string | null; workerId?: string | null; userId?: string | null },
): Promise<Outcome> {
  const outcome = await deliver(o);
  await db.insert(messages).values({
    businessId: meta.businessId,
    channel: o.channel,
    recipient: o.to,
    recipientName: o.toName ?? null,
    subject: o.subject ?? null,
    body: o.text,
    attachments: o.attachments?.map((a) => a.filename) ?? [],
    trigger: meta.trigger,
    runId: meta.runId ?? null,
    workerId: meta.workerId ?? null,
    status: outcome.status,
    providerId: outcome.providerId ?? null,
    error: outcome.error ?? null,
    sentBy: meta.userId ?? null,
  });
  return outcome;
}

export function isEmail(s: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}
