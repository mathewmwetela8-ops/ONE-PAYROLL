import "server-only";
import { headers } from "next/headers";
import { formatK } from "@/engine";

export async function baseUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function payslipMessage(o: { firstName: string; business: string; period: string; net: number; url: string }) {
  return `Hi ${o.firstName}, your payslip from ${o.business} for ${o.period} is ready. Net pay: ${formatK(o.net)}. View it here: ${o.url}`;
}

export function shareLinks(o: { msisdn?: string | null; email?: string | null; subject: string; message: string }) {
  return {
    whatsapp: o.msisdn ? `https://wa.me/${o.msisdn}?text=${encodeURIComponent(o.message)}` : null,
    sms: o.msisdn ? `sms:+${o.msisdn}?body=${encodeURIComponent(o.message)}` : null,
    email: o.email ? `mailto:${o.email}?subject=${encodeURIComponent(o.subject)}&body=${encodeURIComponent(o.message)}` : null,
  };
}
