// All money in the engine is held as whole ngwee (1 kwacha = 100 ngwee) so
// sums never drift. Rates are basis points (1% = 100 bp, 0.5% = 50 bp).

export type Ngwee = number;
export type BasisPoints = number;

export function toNgwee(kwacha: number | string): Ngwee {
  const s = typeof kwacha === "number" ? kwacha.toFixed(2) : kwacha.trim().replace(/[,\sK]/gi, "");
  if (!/^-?\d+(\.\d{0,2})?$/.test(s)) throw new Error(`Not a kwacha amount: ${kwacha}`);
  const neg = s.startsWith("-");
  const [whole, frac = ""] = s.replace("-", "").split(".");
  const n = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return neg ? -n : n;
}

export function toKwacha(n: Ngwee): number {
  return n / 100;
}

/** "K1,861.80" */
export function formatK(n: Ngwee, opts: { symbol?: boolean } = {}): string {
  const neg = n < 0;
  const abs = Math.abs(n);
  const whole = Math.floor(abs / 100).toLocaleString("en-US");
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${opts.symbol === false ? "" : "K"}${whole}.${frac}`;
}

/** amount × rate, rounded half-up to the nearest ngwee. */
export function applyRate(amount: Ngwee, rate: BasisPoints): Ngwee {
  if (amount < 0) return -applyRate(-amount, rate);
  return Math.floor((amount * rate + 5000) / 10000);
}

/** amount × numerator / denominator, rounded half-up. Used for pro-rata and unit pay. */
export function mulDiv(amount: Ngwee, numerator: number, denominator: number): Ngwee {
  if (denominator === 0) throw new Error("mulDiv by zero");
  const sign = Math.sign(amount) * Math.sign(numerator) * Math.sign(denominator);
  const v = Math.abs(amount) * Math.abs(numerator);
  const d = Math.abs(denominator);
  return sign * Math.floor((v + d / 2) / d);
}

export function sum(values: Ngwee[]): Ngwee {
  return values.reduce((a, b) => a + b, 0);
}
