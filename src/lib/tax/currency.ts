import type { ExchangeRateDoc } from "./types";

/** units of `currency` per euro; the euro, and anything unseeded, is 1 */
export function rateFor(rates: ExchangeRateDoc[], currency: string): number {
  if (currency === "EUR") return 1;
  return rates.find((r) => r.base === "EUR" && r.quote === currency)?.rate ?? 1;
}

export const toEUR = (amount: number, currency: string, rates: ExchangeRateDoc[]) =>
  amount / rateFor(rates, currency);

export const fromEUR = (amount: number, currency: string, rates: ExchangeRateDoc[]) =>
  amount * rateFor(rates, currency);
