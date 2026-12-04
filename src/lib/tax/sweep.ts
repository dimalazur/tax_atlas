import { rateFor, toEUR } from "./currency";
import { calculate, selectRule } from "./engine";
import type { HouseholdSnapshot } from "./snapshot";
import type {
  EmploymentType,
  ExchangeRateDoc,
  HouseholdInput,
  MaritalStatus,
  TaxRuleDoc,
} from "./types";

export const SWEEP_GROSS_MIN = 10000;
export const SWEEP_GROSS_MAX = 200000;
export const SWEEP_STEP = 5000;

export function sweepGrossValues(): number[] {
  const xs: number[] = [];
  for (let g = SWEEP_GROSS_MIN; g <= SWEEP_GROSS_MAX; g += SWEEP_STEP) xs.push(g);
  return xs;
}

export interface ModelSeries {
  key: string;
  label: string;
  colorSlot: number;
  dashed?: boolean;
  badge?: string;
  points: { x: number; y: number }[];
}

export interface SweepCountry {
  code: string;
  name: string;
  currency: string;
  flag: string;
}

export interface SweepHousehold {
  employmentType: EmploymentType;
  maritalStatus: MaritalStatus;
  spouseGrossEUR: number;
  children: number;
  taxYear?: number;
  regions?: Record<string, string>;
  regimes?: Record<string, string>;
}

export function sweepHouseholdFor(
  snapshot: HouseholdSnapshot,
  rates: ExchangeRateDoc[],
): SweepHousehold {
  return {
    employmentType: snapshot.employmentType,
    maritalStatus: snapshot.maritalStatus,
    spouseGrossEUR:
      snapshot.maritalStatus === "married"
        ? toEUR(Number(snapshot.spouseIncome) || 0, snapshot.currency, rates)
        : 0,
    children: Number(snapshot.children),
    taxYear: snapshot.taxYear ? Number(snapshot.taxYear) : undefined,
    regions: snapshot.regions,
    regimes: snapshot.regimes,
  };
}

export interface SweepSeries {
  country: SweepCountry;
  index: number;
  points: { x: number; y: number }[];
}

export function buildSweepSeries(
  countries: SweepCountry[],
  rules: TaxRuleDoc[],
  rates: ExchangeRateDoc[],
  household: SweepHousehold,
): SweepSeries[] {
  const grossValues = sweepGrossValues();
  const out: SweepSeries[] = [];

  countries.forEach((country, index) => {
    const rule =
      selectRule(
        rules,
        country.code,
        household.employmentType,
        household.taxYear,
        household.regimes?.[country.code],
      ) ?? selectRule(rules, country.code, household.employmentType, household.taxYear);
    if (!rule) return;

    const localFactor = rateFor(rates, country.currency);
    const points = grossValues.map((gross) => {
      const input: HouseholdInput = {
        grossAnnual: gross * localFactor,
        spouseGrossAnnual: household.spouseGrossEUR * localFactor,
        maritalStatus: household.maritalStatus,
        children: household.children,
        employmentType: household.employmentType,
        region: household.regions?.[country.code],
      };
      return { x: gross, y: calculate(rule, input).netAnnual / localFactor };
    });

    out.push({ country, index, points });
  });

  return out;
}
