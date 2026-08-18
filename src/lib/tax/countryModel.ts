import { rateFor } from "./currency";
import { calculate, marginalRate, selectRule } from "./engine";
import type { HouseholdSnapshot } from "./snapshot";
import { SWEEP_GROSS_MAX, SWEEP_GROSS_MIN, SWEEP_STEP } from "./sweep";
import type {
  CountryDoc,
  CountryResult,
  EmploymentType,
  ExchangeRateDoc,
  HouseholdInput,
  TaxRuleDoc,
} from "./types";

/** one line of a country-page chart; the chart's own props are this plus how to paint it */
export interface ModelSeries {
  key: string;
  label: string;
  colorSlot: number;
  dashed?: boolean;
  points: { x: number; y: number }[];
}

/** last year's net beside this year's, in the country's own currency */
export interface PriorYearLocal {
  year: number;
  net: number;
  /** this year's net less last year's, so a negative number is a real fall */
  delta: number;
  /** absent where last year's net was zero and there is nothing to divide by */
  share: number | null;
}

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
  priorYear: PriorYearLocal | null;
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

const sweepGross = (localFactor: number): number[] => {
  const out: number[] = [];
  for (let g = SWEEP_GROSS_MIN; g <= SWEEP_GROSS_MAX; g += SWEEP_STEP) out.push(g * localFactor);
  return out;
};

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
  const inputFactor = localFactor / rateFor(rates, snapshot.currency);

  const grossLocal = (Number(snapshot.income) || 0) * inputFactor;
  if (grossLocal <= 0) return null;
  const spouseLocal =
    snapshot.maritalStatus === "married" ? (Number(snapshot.spouseIncome) || 0) * inputFactor : 0;

  const input: HouseholdInput = {
    grossAnnual: grossLocal,
    spouseGrossAnnual: spouseLocal,
    maritalStatus: snapshot.maritalStatus,
    children: Number(snapshot.children),
    employmentType: snapshot.employmentType,
    region: snapshot.regions[country.code],
  };
  const result = calculate(rule, input);
  const grossTotal = grossLocal + spouseLocal;

  const prevRule = selectRule(
    rules,
    country.code,
    snapshot.employmentType,
    rule.taxYear - 1,
    rule.regime,
  );
  const priorNet =
    prevRule && prevRule.taxYear === rule.taxYear - 1
      ? { year: prevRule.taxYear, net: calculate(prevRule, input).netAnnual }
      : null;

  const grossValues = sweepGross(localFactor);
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
    effectiveRate: grossTotal > 0 ? 1 - result.netAnnual / grossTotal : 0,
    marginal: marginalRate(rule, input, 1000 * localFactor),
    rateSeries: [
      {
        key: "effective",
        label: "Effective rate",
        colorSlot: 0,
        points: grossValues.map((g) => {
          const household = g + spouseLocal;
          const net = calculate(rule, { ...input, grossAnnual: g }).netAnnual;
          return { x: g, y: household > 0 ? 1 - net / household : 0 };
        }),
      },
      {
        key: "marginal",
        label: "Marginal rate",
        colorSlot: 1,
        dashed: true,
        points: grossValues.map((g) => ({
          x: g,
          y: marginalRate(rule, { ...input, grossAnnual: g }, 1000 * localFactor),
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
    priorYear: priorNet && {
      ...priorNet,
      delta: result.netAnnual - priorNet.net,
      share: priorNet.net === 0 ? null : (result.netAnnual - priorNet.net) / priorNet.net,
    },
  };
}
