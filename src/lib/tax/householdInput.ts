import { rateFor, toEUR } from "./currency";
import type { HouseholdSnapshot } from "./snapshot";
import type { CountryDoc, ExchangeRateDoc, HouseholdInput } from "./types";

/**
 * How far a marginal rate looks ahead, in euro. A country's own currency scales
 * it, so the probe is the same size of raise everywhere.
 */
export const MARGINAL_STEP_EUR = 1000;

/**
 * The household as one country's tax law needs to see it: incomes restated from
 * whatever currency the visitor typed into the country's own, and the spouse
 * counted only when there is a marriage to count.
 */
export function householdInputFor(
  snapshot: HouseholdSnapshot,
  rates: ExchangeRateDoc[],
  country: CountryDoc,
): HouseholdInput {
  const local = (typed: string) => localAmount(typed, snapshot, rates, country);

  return {
    grossAnnual: local(snapshot.income),
    spouseGrossAnnual: snapshot.maritalStatus === "married" ? local(snapshot.spouseIncome) : 0,
    maritalStatus: snapshot.maritalStatus,
    children: Number(snapshot.children),
    employmentType: snapshot.employmentType,
    region: snapshot.regions[country.code],
  };
}

/**
 * One figure the visitor typed, restated in a country's own currency — the one
 * conversion every amount crossing into the engine goes through, whether it is
 * a gross, a spouse's income, or a net being solved for.
 */
export function localAmount(
  typed: string,
  snapshot: HouseholdSnapshot,
  rates: ExchangeRateDoc[],
  country: CountryDoc,
): number {
  return toEUR(Number(typed) || 0, snapshot.currency, rates) * rateFor(rates, country.currency);
}

/** the share of gross the household does not keep; zero when there is no gross to divide by */
export const effectiveRate = (gross: number, net: number) => (gross > 0 ? 1 - net / gross : 0);
