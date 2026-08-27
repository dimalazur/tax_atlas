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
  /** units of the country's currency per euro, for restating a local figure */
  localFactor: number;
  /** the primary earner's gross in local currency, which the charts mark */
  grossLocal: number;
  grossTotal: number;
  input: HouseholdInput;
  result: CountryResult;
  effectiveRate: number;
  marginal: number;
  /** effective and marginal rate across the salary range */
  rateSeries: ModelSeries[];
  /** net income as an employee and as a sole trader; empty unless both are seeded */
  regimeSeries: ModelSeries[];
  /** last year's net beside this year's, in the country's own currency like the rest */
  priorYear: PriorYear | null;
}

export interface CountryModelInput {
  country: CountryDoc;
  /** the rule the page has already selected, regime and tax year included */
  rule: TaxRuleDoc;
  /** the whole ruleset, so the prior year and the other employment type are found here */
  rules: TaxRuleDoc[];
  rates: ExchangeRateDoc[];
  snapshot: HouseholdSnapshot;
}

/**
 * Everything one country page shows for one household, computed once. Null when
 * there is nothing to compute — no income yet — which is the page's cue to show
 * the form alone.
 */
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
  /** null where there is nothing to compute, and where the computation failed */
  model: CountryPageModel | null;
  /** why the page has no model, when the reason is a failure rather than an empty form */
  problem: string | null;
}

/**
 * The country page's one way in. Parameters a calculator cannot read are
 * refused before anything is computed rather than after something throws: some
 * of those mismatches throw and some quietly produce a number, and a number
 * produced by a calculator reading a parameter set it was not written for is
 * the worse of the two outcomes on a page whose whole claim is provenance.
 *
 * The catch behind it is for everything else, and takes the page down no
 * further than this card.
 */
export function readCountryModel(input: CountryModelInput): CountryPageOutcome {
  const unreadable = unreadableReason(input.rule);
  if (unreadable) return { model: null, problem: unreadable };

  try {
    return { model: buildCountryModel(input), problem: null };
  } catch (e) {
    return { model: null, problem: e instanceof Error ? e.message : String(e) };
  }
}
