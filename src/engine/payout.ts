import { formatK, type Ngwee } from "./money";

export type Network = "airtel" | "mtn" | "zamtel";
export type PayMethod = Network | "bank" | "cash";

export const NETWORK_NAMES: Record<Network, string> = {
  airtel: "Airtel Money",
  mtn: "MTN MoMo",
  zamtel: "Zamtel Money",
};

const PREFIXES: Record<string, Network> = {
  "97": "airtel",
  "77": "airtel",
  "96": "mtn",
  "76": "mtn",
  "95": "zamtel",
  "75": "zamtel",
};

/** "0971234567", "+260 97 123 4567" or "260971234567" → "260971234567". */
export function normalizeMsisdn(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let local: string;
  if (digits.length === 12 && digits.startsWith("260")) local = digits.slice(3);
  else if (digits.length === 10 && digits.startsWith("0")) local = digits.slice(1);
  else if (digits.length === 9) local = digits;
  else return null;
  return PREFIXES[local.slice(0, 2)] ? `260${local}` : null;
}

export function detectNetwork(input: string): Network | null {
  const n = normalizeMsisdn(input);
  return n ? PREFIXES[n.slice(3, 5)] : null;
}

/** "0971 234 567" for display. */
export function formatMsisdn(msisdn: string): string {
  const n = normalizeMsisdn(msisdn);
  if (!n) return msisdn;
  const l = "0" + n.slice(3);
  return `${l.slice(0, 4)} ${l.slice(4, 7)} ${l.slice(7)}`;
}

export type PayoutLine = {
  workerName: string;
  method: PayMethod;
  amount: Ngwee;
  reference: string;
  msisdn?: string | null;
  bankName?: string | null;
  bankBranch?: string | null;
  accountNumber?: string | null;
};

function csv(rows: (string | number)[][]): string {
  return (
    rows
      .map((r) =>
        r
          .map((c) => {
            const s = String(c);
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}

/**
 * Bulk payment file for one mobile money network's business wallet upload.
 * Column layout is generic until each provider's template is confirmed.
 */
export function mobileMoneyBulkFile(network: Network, lines: PayoutLine[]): string {
  const rows: (string | number)[][] = [["MSISDN", "Amount", "Name", "Reference"]];
  for (const l of lines) {
    if (l.method !== network || l.amount <= 0) continue;
    const msisdn = l.msisdn ? normalizeMsisdn(l.msisdn) : null;
    if (!msisdn) throw new Error(`${l.workerName} has no valid ${NETWORK_NAMES[network]} number`);
    rows.push([msisdn, formatK(l.amount, { symbol: false }).replace(/,/g, ""), l.workerName, l.reference]);
  }
  return csv(rows);
}

export function bankBulkFile(lines: PayoutLine[]): string {
  const rows: (string | number)[][] = [["Account name", "Account number", "Bank", "Branch", "Amount", "Reference"]];
  for (const l of lines) {
    if (l.method !== "bank" || l.amount <= 0) continue;
    if (!l.accountNumber) throw new Error(`${l.workerName} has no bank account number`);
    rows.push([
      l.workerName,
      l.accountNumber,
      l.bankName ?? "",
      l.bankBranch ?? "",
      formatK(l.amount, { symbol: false }).replace(/,/g, ""),
      l.reference,
    ]);
  }
  return csv(rows);
}

export { csv as toCsv };
