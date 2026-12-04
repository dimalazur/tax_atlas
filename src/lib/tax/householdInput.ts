import { rateFor, toEUR } from "./currency";
import type { HouseholdSnapshot } from "./snapshot";
import type { CountryDoc, ExchangeRateDoc, HouseholdInput } from "./types";

export const MARGINAL_STEP_EUR = 1000;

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

export function localAmount(
  typed: string,
  snapshot: HouseholdSnapshot,
  rates: ExchangeRateDoc[],
  country: CountryDoc,
): number {
  return toEUR(Number(typed) || 0, snapshot.currency, rates) * rateFor(rates, country.currency);
}

export const effectiveRate = (gross: number, net: number) => (gross > 0 ? 1 - net / gross : 0);
