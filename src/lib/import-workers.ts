// Reading a staff list from a spreadsheet (saved as CSV) into workers. Pure, so the server and
// the browser test drive share it. Headings are matched loosely ("Basic pay", "basic_pay" and
// "BASIC" all work), and any column with "allowance" in its heading, or "Leave pay", becomes a
// monthly allowance on the worker.
import { detectNetwork, normalizeMsisdn, toNgwee, type Ngwee } from "../engine";

export type ImportedWorker = {
  type: "permanent" | "contract" | "casual";
  firstName: string;
  lastName: string;
  department: string | null;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  nrc: string | null;
  tpin: string | null;
  napsaNo: string | null;
  nhimaNo: string | null;
  startDate: string | null;
  payFrequency: "monthly" | "weekly" | "daily";
  basicMonthly: Ngwee;
  dailyRate: Ngwee;
  payMethod: "airtel" | "mtn" | "zamtel" | "bank" | "cash";
  msisdn: string | null;
  bankName: string | null;
  bankBranch: string | null;
  accountNumber: string | null;
  allowances: { label: string; amount: Ngwee }[];
};

export type ImportProblem = { row: number; name: string; message: string; blocking: boolean };
export type ImportResult = { workers: (ImportedWorker & { row: number })[]; problems: ImportProblem[] };

export const IMPORT_COLUMNS = [
  "First name",
  "Last name",
  "Department",
  "Job title",
  "Type",
  "Basic pay",
  "Housing allowance",
  "Lunch allowance",
  "Transport allowance",
  "Leave pay",
  "Daily rate",
  "Pay frequency",
  "Pay method",
  "Mobile number",
  "Bank",
  "Branch",
  "Account number",
  "Phone",
  "Email",
  "NRC",
  "TPIN",
  "NAPSA number",
  "NHIMA number",
  "Start date",
];

export function importTemplateCsv() {
  const example = [
    "Grace",
    "Tembo",
    "Shop",
    "Cashier",
    "permanent",
    "4000",
    "1200",
    "400",
    "600",
    "200",
    "",
    "",
    "bank",
    "",
    "Zanaco",
    "Cairo Road",
    "5890336100133",
    "0971234567",
    "",
    "123456/10/1",
    "",
    "",
    "",
    "2026-01-05",
  ];
  const casual = ["John", "Phiri", "Yard", "Loader", "casual", "", "", "", "", "", "150", "weekly", "mobile", "0961234567"];
  return [IMPORT_COLUMNS, example, casual].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function csvCell(v: string) {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** RFC 4180 CSV, tolerant of a byte-order mark, ; separators (Excel in some locales) and blank lines. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) (row.push(cell), (cell = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      (row.push(cell), rows.push(row), (row = []), (cell = ""));
    } else cell += c;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return rows.filter((r) => r.some((c) => c.trim()));
}

const key = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");
const ALIASES: Record<string, string[]> = {
  first: ["firstname", "first", "givenname"],
  last: ["lastname", "last", "surname", "familyname"],
  name: ["name", "names", "fullname", "employee", "employeename", "worker"],
  department: ["department", "dept", "section", "branch office", "division"].map(key),
  jobTitle: ["jobtitle", "position", "title", "role", "designation"],
  type: ["type", "workertype", "employmenttype", "contracttype"],
  basic: ["basicpay", "basic", "basicsalary", "salary", "monthlybasic"],
  daily: ["dailyrate", "dayrate", "rateperday"],
  frequency: ["payfrequency", "frequency", "paidevery"],
  method: ["paymethod", "paymentmethod", "payby", "paidby"],
  msisdn: ["mobilenumber", "mobilemoneynumber", "momonumber", "wallet", "mobilemoney"],
  bank: ["bank", "bankname"],
  branch: ["branch", "bankbranch"],
  account: ["accountnumber", "accountno", "acctno", "account", "bankaccount"],
  phone: ["phone", "phonenumber", "cell", "cellphone", "contact"],
  email: ["email", "emailaddress"],
  nrc: ["nrc", "nrcnumber", "nrcno", "nationalid"],
  tpin: ["tpin", "tpinnumber"],
  napsa: ["napsanumber", "napsano", "napsa", "ssn", "socialsecuritynumber"],
  nhima: ["nhimanumber", "nhimano", "nhima"],
  start: ["startdate", "datejoined", "joined", "dateofengagement", "engagementdate"],
};

function amount(v: string, label: string): Ngwee {
  const s = v
    .replace(/^\(|\)$/g, "")
    .replace(/zmw|k(?=[\d\s])/gi, "")
    .trim();
  if (!s || s === "-") return 0;
  let n: Ngwee;
  try {
    n = toNgwee(s);
  } catch {
    throw new Error(`${label} "${v}" isn't an amount in kwacha`);
  }
  if (n < 0) throw new Error(`${label} can't be negative`);
  return n;
}

function isoDate(v: string): string | null {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  throw new Error(`Start date "${v}" should look like 2026-01-31 or 31/01/2026`);
}

/** "CHANDA MACLEAN" and "chanda maclean" become "Chanda Maclean"; mixed case like "ZVEC Cars" is kept. */
const title = (s: string) =>
  s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|[\s'(-])\p{L}/gu, (m) => m.toUpperCase()) : s;

export function readImport(text: string): ImportResult {
  const rows = parseCsv(text);
  const problems: ImportProblem[] = [];
  const out: ImportResult["workers"] = [];
  if (rows.length < 2) return { workers: out, problems: [{ row: 1, name: "", message: "The file has no staff rows", blocking: true }] };

  const head = rows[0].map(key);
  const col: Record<string, number> = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    const i = head.findIndex((h) => names.includes(h));
    if (i >= 0) col[field] = i;
  }
  const allowanceCols = rows[0]
    .map((h, i) => ({ label: h.trim(), i }))
    .filter(({ label }) => /allowance/i.test(label) || /^leave\s*pay$/i.test(label));
  if (col.first === undefined && col.name === undefined)
    return {
      workers: out,
      problems: [{ row: 1, name: "", message: 'Add a "First name" and "Last name" column, or a "Name" column', blocking: true }],
    };

  const seenAccounts = new Map<string, string>();
  rows.slice(1).forEach((r, n) => {
    const row = n + 2;
    const get = (f: string) => (col[f] === undefined ? "" : (r[col[f]] ?? "").trim());
    let first = get("first");
    let last = get("last");
    if (!first && !last && get("name")) {
      const parts = get("name").split(/\s+/);
      first = parts[0];
      last = parts.slice(1).join(" ");
    }
    first = first ? title(first) : "";
    last = last ? title(last) : "";
    const name = `${first} ${last}`.trim();
    if (!name) return;
    const warn = (message: string) => problems.push({ row, name, message, blocking: false });
    try {
      const typeRaw = get("type").toLowerCase();
      const type: ImportedWorker["type"] = /casual|daily|piece/.test(typeRaw)
        ? "casual"
        : /contract/.test(typeRaw)
          ? "contract"
          : "permanent";
      const basicMonthly = type === "casual" ? 0 : amount(get("basic"), "Basic pay");
      const dailyRate = type === "casual" ? amount(get("daily"), "Daily rate") : 0;
      if (type !== "casual" && !basicMonthly) throw new Error("Basic pay is missing");
      if (type === "casual" && !dailyRate) throw new Error("Daily rate is missing for this casual worker");
      const allowances =
        type === "casual"
          ? []
          : allowanceCols
              .map(({ label, i }) => ({ label: title(label), amount: amount((r[i] ?? "").trim(), label) }))
              .filter((a) => a.amount > 0);

      const nrc = get("nrc") || null;
      if (nrc && !/^\d{6}\/\d{2}\/\d$/.test(nrc)) throw new Error(`NRC "${nrc}" should look like 123456/10/1`);
      const phoneRaw = get("phone");
      const methodRaw = get("method").toLowerCase();
      const msisdnRaw = get("msisdn") || (/(airtel|mtn|zamtel|mobile|momo)/.test(methodRaw) ? phoneRaw : "");
      const bankName = get("bank") || null;
      const accountNumber = get("account") || null;
      let payMethod: ImportedWorker["payMethod"];
      let msisdn: string | null = null;
      if (/cash/.test(methodRaw)) payMethod = "cash";
      else if (/(airtel|mtn|zamtel|mobile|momo)/.test(methodRaw) || (!methodRaw && msisdnRaw && !bankName && !accountNumber)) {
        msisdn = msisdnRaw ? normalizeMsisdn(msisdnRaw) : null;
        const net = msisdnRaw ? detectNetwork(msisdnRaw) : null;
        if (!msisdn || !net) throw new Error(`"${msisdnRaw || "(blank)"}" isn't an Airtel, MTN or Zamtel number`);
        payMethod = net;
      } else if (methodRaw.includes("bank") || bankName || accountNumber) {
        payMethod = "bank";
        if (!accountNumber && !bankName) warn("No bank details yet. Add them before paying");
        else if (!accountNumber) warn(`No ${bankName} account number yet. Add it before paying`);
        else if (!bankName) warn("No bank name");
        if (accountNumber) {
          const k = accountNumber.replace(/\D/g, "");
          const other = seenAccounts.get(k);
          if (other) warn(`Same account number as ${other}`);
          else seenAccounts.set(k, name);
        }
      } else {
        payMethod = "bank";
        warn("No bank or mobile money details. Add them before paying");
      }
      if (!first || !last) warn("Only one name given");

      const freq = get("frequency").toLowerCase();
      out.push({
        row,
        type,
        firstName: first || last,
        lastName: first ? last : "",
        department: get("department") ? title(get("department")) : null,
        jobTitle: get("jobTitle") || null,
        phone: phoneRaw ? (normalizeMsisdn(phoneRaw) ?? phoneRaw) : null,
        email: get("email") || null,
        nrc,
        tpin: get("tpin") || null,
        napsaNo: get("napsa") || null,
        nhimaNo: get("nhima") || null,
        startDate: isoDate(get("start")),
        payFrequency: type === "casual" ? (freq.startsWith("d") ? "daily" : "weekly") : "monthly",
        basicMonthly,
        dailyRate,
        payMethod,
        msisdn,
        bankName: payMethod === "bank" ? bankName : null,
        bankBranch: payMethod === "bank" ? get("branch") || null : null,
        accountNumber: payMethod === "bank" ? accountNumber : null,
        allowances,
      });
    } catch (e) {
      problems.push({ row, name, message: e instanceof Error ? e.message : String(e), blocking: true });
    }
  });
  if (!out.length && !problems.length) problems.push({ row: 1, name: "", message: "The file has no staff rows", blocking: true });
  return { workers: out, problems };
}

/** Monthly gross for a preview: basic plus allowances. */
export const importedGross = (w: ImportedWorker) => w.basicMonthly + w.allowances.reduce((a, x) => a + x.amount, 0);
