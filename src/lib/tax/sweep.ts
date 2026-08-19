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

/** the EUR gross values the comparison sweep is sampled at */
export function sweepGrossValues(): number[] {
  const xs: number[] = [];
  for (let g = SWEEP_GROSS_MIN; g <= SWEEP_GROSS_MAX; g += SWEEP_STEP) xs.push(g);
  return xs;
}

/**
 * One line a chart draws, computed in the pure layer. The component's own props
 * are this plus how to paint it.
 */
export interface ModelSeries {
  key: string;
  label: string;
  colorSlot: number;
  dashed?: boolean;
  /** drawn before the label in the legend, decoratively — a flag, say */
  badge?: string;
  points: { x: number; y: number }[];
}

/** the little a sweep needs to know about a country */
export interface SweepCountry {
  code: string;
  name: string;
  currency: string;
  flag: string;
}

/** the household held fixed while the primary gross income varies */
export interface SweepHousehold {
  employmentType: EmploymentType;
  maritalStatus: MaritalStatus;
  /** spouse gross in EUR; converted per country like the primary income */
  spouseGrossEUR: number;
  children: number;
  taxYear?: number;
  /** country code → chosen region code */
  regions?: Record<string, string>;
  /** country code → chosen special regime */
  regimes?: Record<string, string>;
}

/**
 * The part of a household a sweep holds fixed, taken from the inputs the URL
 * carries. An unstated tax year stays unstated rather than being resolved here:
 * each country then falls back to the latest year it has, which is what an
 * empty year means everywhere else.
 */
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
  /** the country's position in the requested list, so a dropped country never shifts the rest */
  index: number;
  /** gross → household net, both in EUR */
  points: { x: number; y: number }[];
}

/**
 * Net income across the salary range for each country, in EUR. Countries with
 * no rule for the requested year and employment type are left out; the rest
 * keep their requested order.
 */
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
