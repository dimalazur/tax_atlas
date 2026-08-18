import { calculate, selectRule } from "./engine";
import type { EmploymentType, HouseholdInput, TaxRuleDoc } from "./types";

/**
 * Last year's outcome beside this year's, measured in whatever currency the
 * caller measured net in.
 */
export interface PriorYear {
  year: number;
  net: number;
  /** this year's net less last year's, so a negative number is a real fall */
  delta: number;
  /** absent where last year's net was zero and there is nothing to divide by */
  share: number | null;
}

/**
 * The same household run against last year's rule, or null where last year was
 * never transcribed. History is transcribed, never inferred: the year before is
 * only ever read from a seeded rule, so a country whose earlier year is missing
 * shows no comparison rather than a fabricated one — which is why finding a rule
 * is not enough, and its tax year has to be the one actually asked for.
 */
export function priorYearOf(
  rules: TaxRuleDoc[],
  employmentType: EmploymentType,
  rule: TaxRuleDoc,
  input: HouseholdInput,
  net: number,
  toCallersCurrency: (local: number) => number = (n) => n,
): PriorYear | null {
  const prev = selectRule(rules, rule.countryCode, employmentType, rule.taxYear - 1, rule.regime);
  if (!prev || prev.taxYear !== rule.taxYear - 1) return null;

  const priorNet = toCallersCurrency(calculate(prev, input).netAnnual);
  return {
    year: prev.taxYear,
    net: priorNet,
    delta: net - priorNet,
    share: priorNet === 0 ? null : (net - priorNet) / priorNet,
  };
}
