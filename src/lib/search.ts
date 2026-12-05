// Search shared by the web app and the test drive: ranking workers as people type, and the list of
// pages and actions someone can jump to. Pure code, so it runs in the browser and on the server.

export type SearchWorker = {
  id: string;
  firstName: string;
  lastName: string;
  type: "permanent" | "contract" | "casual";
  department?: string | null;
  jobTitle?: string | null;
  phone?: string | null;
  nrc?: string | null;
  active: boolean;
};

export type SearchHit =
  | { kind: "worker"; id: string; title: string; sub: string; href: string; match: [number, number] | null }
  | { kind: "page"; id: string; title: string; sub: string; href: string; match: [number, number] | null }
  | { kind: "run"; id: string; title: string; sub: string; href: string; match: [number, number] | null };

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
const digits = (s: string) => s.replace(/\D/g, "");

const TYPE_LABEL = { permanent: "Staff", contract: "Contract", casual: "Casual" } as const;

/**
 * How well a worker matches what was typed; 0 = no match. Name starts beat word starts beat
 * anything inside a word, so typing "J" lists every John and Joseph first, and "jo b" finds John Banda.
 */
export function scoreWorker(w: SearchWorker, query: string): number {
  const q = normalize(query);
  if (!q) return 0;
  const first = normalize(w.firstName);
  const last = normalize(w.lastName);
  const full = `${first} ${last}`;
  const reversed = `${last} ${first}`;
  let s = 0;
  if (first === q || full === q) s = 100;
  else if (first.startsWith(q)) s = 90;
  else if (full.startsWith(q) || reversed.startsWith(q)) s = 85;
  else if (last.startsWith(q)) s = 80;
  else if (q.includes(" ") && q.split(" ").every((part) => full.split(" ").some((word) => word.startsWith(part)))) s = 70;
  else if (full.split(" ").some((word) => word.startsWith(q))) s = 65;
  else if (full.includes(q)) s = 40;
  else {
    const extra = [w.department, w.jobTitle].filter(Boolean).map((x) => normalize(x!));
    if (extra.some((x) => x.startsWith(q) || x.split(" ").some((word) => word.startsWith(q)))) s = 30;
    const d = digits(q);
    if (!s && d.length >= 3 && [w.phone, w.nrc].some((x) => x && digits(x).includes(d))) s = 30;
  }
  if (s && !w.active) s -= 5;
  return s;
}

/** Where the typed text sits in a name, to highlight it. */
export function matchRange(text: string, query: string): [number, number] | null {
  const q = normalize(query);
  if (!q) return null;
  const t = text.toLowerCase();
  if (t.startsWith(q)) return [0, q.length];
  const i = t.indexOf(" " + q);
  if (i >= 0) return [i + 1, i + 1 + q.length];
  const j = t.indexOf(q);
  return j >= 0 ? [j, j + q.length] : null;
}

export function rankWorkers(list: SearchWorker[], query: string, limit = 8): SearchHit[] {
  return list
    .map((w) => ({ w, s: scoreWorker(w, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.w.firstName.localeCompare(b.w.firstName) || a.w.lastName.localeCompare(b.w.lastName))
    .slice(0, limit)
    .map(({ w }) => {
      const title = `${w.firstName} ${w.lastName}`;
      return {
        kind: "worker" as const,
        id: w.id,
        title,
        sub: [TYPE_LABEL[w.type], w.jobTitle, w.department, w.active ? null : "Former worker"].filter(Boolean).join(" · "),
        href: `/app/workers/${w.id}`,
        match: matchRange(title, query),
      };
    });
}

export type SearchPage = { title: string; href: string; sub: string; words: string; ownerOnly?: boolean; writer?: boolean };

/** Pages and actions, with the words people might type to find them. */
export const SEARCH_PAGES: SearchPage[] = [
  { title: "Home", href: "/app", sub: "Overview, what's due, recent pay runs", words: "dashboard start overview" },
  { title: "Workers", href: "/app/workers", sub: "Everyone on your payroll", words: "employees staff people list team members" },
  { title: "Add a worker", href: "/app/workers/new", sub: "Staff or contract worker", words: "new employee hire create staff", writer: true },
  { title: "Add a casual worker", href: "/app/workers/new?type=casual", sub: "Paid by the day, week or piece", words: "new casual daily piece", writer: true },
  { title: "Import workers", href: "/app/workers/import", sub: "From a spreadsheet (CSV)", words: "upload excel csv spreadsheet bulk", writer: true },
  { title: "Former workers", href: "/app/workers?show=former", sub: "People who have left", words: "left terminated ex inactive" },
  { title: "Daily register", href: "/app/register", sub: "Who came to work today", words: "attendance casuals present days clock" },
  { title: "Pay runs", href: "/app/runs", sub: "Every payroll you have run", words: "payroll pay salaries wages history payslips" },
  { title: "Run payroll", href: "/app/runs/new", sub: "Start a new pay run", words: "pay now new payroll salaries wages month", writer: true },
  { title: "Returns: PAYE, NAPSA, NHIMA", href: "/app/returns", sub: "What to pay ZRA, NAPSA and NHIMA by the 10th", words: "zra tax paye napsa nhima sdl statutory due remit schedule" },
  { title: "Reports", href: "/app/reports", sub: "Payroll register, payslips, management report", words: "pdf excel print register payslip management export" },
  { title: "Settings", href: "/app/settings", sub: "Business details, TPIN, pay day", words: "tpin napsa number nhima number company business details pay day" },
  { title: "Team and logins", href: "/app/settings", sub: "Add a payroll officer or accountant", words: "users team invite access accountant officer roles", ownerOnly: true },
  { title: "Approval PIN", href: "/app/settings", sub: "Change the PIN that approves payroll", words: "pin approve" },
  { title: "Change my password", href: "/app/settings", sub: "And sign out other devices", words: "password security login" },
  { title: "Help and support", href: "/app/help", sub: "Report a problem or ask One Digital", words: "help support problem issue bug question contact" },
  { title: "What's new", href: "/app/updates", sub: "Updates from One Digital", words: "updates news release version" },
];

export function rankPages(query: string, o: { role?: string; hide?: string[] } = {}, limit = 5): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  return SEARCH_PAGES.filter((p) => !o.hide?.includes(p.href) && !(p.ownerOnly && o.role !== "owner") && !(p.writer && o.role === "viewer"))
    .map((p) => {
      const t = normalize(p.title);
      const words = `${t} ${normalize(p.words)}`.split(/[^a-z0-9]+/);
      const s = t.startsWith(q) ? 3 : words.some((w) => w.startsWith(q)) ? 2 : q.length >= 3 && normalize(p.sub).includes(q) ? 1 : 0;
      return { p, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ p }) => ({ kind: "page" as const, id: p.href + p.title, title: p.title, sub: p.sub, href: p.href, match: matchRange(p.title, query) }));
}
