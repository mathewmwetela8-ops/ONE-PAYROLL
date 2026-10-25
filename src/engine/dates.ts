// Plain ISO date strings (YYYY-MM-DD) throughout; no time zones involved.

export function parseISO(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number): string {
  const x = parseISO(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toISO(x);
}

/** Inclusive count of days from a to b. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000) + 1;
}

export function monthOf(d: string): string {
  return d.slice(0, 7);
}

export function monthStart(month: string): string {
  return `${month}-01`;
}

export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return toISO(new Date(Date.UTC(y, m, 0)));
}

/** Monday to Friday days from a to b inclusive. */
export function workingDaysBetween(a: string, b: string): number {
  let n = 0;
  for (let d = a; d <= b; d = addDays(d, 1)) {
    const wd = parseISO(d).getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}

/** The statutory due date for a pay month: the given day of the next month. */
export function remittanceDue(month: string, day: number): string {
  const [y, m] = month.split("-").map(Number);
  return toISO(new Date(Date.UTC(y, m, day)));
}
