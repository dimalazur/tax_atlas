import { rateFor } from "./currency";
import { calculate, marginalRate, selectRule } from "./engine";
import { effectiveRate, householdInputFor, MARGINAL_STEP_EUR } from "./householdInput";
import { unreadableReason } from "./paramShape";
import { priorYearOf, type PriorYear } from "./priorYear";
import type { HouseholdSnapshot } from "./snapshot";
import { sweepGrossValues, type ModelSeries } from "./sweep";
import type {
  CountryDoc,
  CountryResult,
  EmploymentType,
  ExchangeRateDoc,
  HouseholdInput,
  TaxRuleDoc,
} from "./types";

export interface CountryPageModel {
  localFactor: number;
  grossLocal: number;
  grossTotal: number;
  input: HouseholdInput;
  result: CountryResult;
  effectiveRate: number;
  marginal: number;
  rateSeries: ModelSeries[];
  regimeSeries: ModelSeries[];
  priorYear: PriorYear | null;
}

export interface CountryModelInput {
  country: CountryDoc;
  rule: TaxRuleDoc;
  rules: TaxRuleDoc[];
  rates: ExchangeRateDoc[];
  snapshot: HouseholdSnapshot;
}

export function buildCountryModel({
  country,
  rule,
  rules,
  rates,
  snapshot,
}: CountryModelInput): CountryPageModel | null {
  const localFactor = rateFor(rates, country.currency);
  const input = householdInputFor(snapshot, rates, country);

  const grossLocal = input.grossAnnual;
  if (grossLocal <= 0) return null;
  const spouseLocal = input.spouseGrossAnnual;

  const result = calculate(rule, input);
  const grossTotal = grossLocal + spouseLocal;

  const grossValues = sweepGrossValues().map((g) => g * localFactor);
  const netAt = (r: TaxRuleDoc, employmentType: EmploymentType) =>
    grossValues.map((g) => ({
      x: g,
      y: calculate(r, { ...input, grossAnnual: g, employmentType }).netAnnual,
    }));

  const otherType: EmploymentType =
    snapshot.employmentType === "employee" ? "self_employed" : "employee";
  const otherRule = selectRule(rules, country.code, otherType, rule.taxYear);

  return {
    localFactor,
    grossLocal,
    grossTotal,
    input,
    result,
    effectiveRate: effectiveRate(grossTotal, result.netAnnual),
    marginal: marginalRate(rule, input, MARGINAL_STEP_EUR * localFactor),
    rateSeries: [
      {
        key: "effective",
        label: "Effective rate",
        colorSlot: 0,
        points: grossValues.map((g) => ({
          x: g,
          y: effectiveRate(g + spouseLocal, calculate(rule, { ...input, grossAnnual: g }).netAnnual),
        })),
      },
      {
        key: "marginal",
        label: "Marginal rate",
        colorSlot: 1,
        dashed: true,
        points: grossValues.map((g) => ({
          x: g,
          y: marginalRate(rule, { ...input, grossAnnual: g }, MARGINAL_STEP_EUR * localFactor),
        })),
      },
    ],
    regimeSeries: [rule, otherRule]
      .filter((r): r is TaxRuleDoc => !!r)
      .map((r) => ({
        key: r.employmentType,
        label: r.employmentType === "employee" ? "Employee" : "Self-employed",
        colorSlot: r.employmentType === "employee" ? 2 : 3,
        points: netAt(r, r.employmentType),
      })),
    priorYear: priorYearOf(rules, rule, input, result.netAnnual),
  };
}

export interface CountryPageOutcome {
  model: CountryPageModel | null;
  problem: string | null;
}

export function readCountryModel(input: CountryModelInput): CountryPageOutcome {
  const unreadable = unreadableReason(input.rule);
  if (unreadable) return { model: null, problem: unreadable };

  try {
    return { model: buildCountryModel(input), problem: null };
  } catch (e) {
    return { model: null, problem: e instanceof Error ? e.message : String(e) };
  }
}
