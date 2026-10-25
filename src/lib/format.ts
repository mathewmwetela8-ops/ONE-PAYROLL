import { NETWORK_NAMES, type Network } from "@/engine";

export function payMethodLabel(m: string) {
  return m in NETWORK_NAMES ? NETWORK_NAMES[m as Network] : m === "bank" ? "Bank" : "Cash";
}

export function longDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function monthName(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Today's date in Zambia (UTC+2). */
export function todayZM() {
  return new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 10);
}

export const statusTone = { draft: "warn", approved: "good", paid: "neutral" } as const;
