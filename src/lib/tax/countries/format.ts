import type { Bracket } from "../types";
import type { BracketRow } from "./types";

const decimal = (n: number, maximumFractionDigits = 0) =>
  new Intl.NumberFormat("en-IE", { maximumFractionDigits }).format(n);

export const eur = (n: number) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);

export const pln = (n: number) => `${decimal(n)} zł`;
export const czk = (n: number) => `${decimal(n)} Kč`;
export const ron = (n: number) => `${decimal(n)} lei`;
export const sek = (n: number) => `${decimal(n)} kr`;
export const dkk = (n: number) => `${decimal(n)} kr.`;
export const isk = (n: number) => `${decimal(n)} kr.`;
export const bgn = (n: number) => `${decimal(n)} лв`;
export const huf = (n: number) => `${decimal(n)} Ft`;
export const nok = (n: number) => `${decimal(n)} kr`;

export const chf = (n: number) =>
  new Intl.NumberFormat("de-CH", {
    style: "currency",
    currency: "CHF",
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);

export const gbp = (n: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);

/** the same amounts as `eur`/`pln`, rounded, for prose inside an assumption */
export const eur0 = (n: number) => `€${decimal(Math.round(n))}`;
export const pln0 = (n: number) => `${decimal(Math.round(n))} zł`;
export const gbp0 = (n: number) => `£${decimal(Math.round(n))}`;
export const nok0 = (n: number) => `${decimal(Math.round(n))} kr`;
export const chf0 = (n: number) => chf(Math.round(n));

export const pc = (r: number, digits = 1) => `${(r * 100).toFixed(digits).replace(/\.0+$/, "")}%`;

export function bracketRows(brackets: Bracket[], fmtAmount: (n: number) => string): BracketRow[] {
  let lower = 0;
  return brackets.map((b) => {
    const range =
      b.upTo === null
        ? `above ${fmtAmount(lower)}`
        : `${fmtAmount(lower)} – ${fmtAmount(b.upTo)}`;
    lower = b.upTo ?? lower;
    return { range, rate: pc(b.rate) };
  });
}
