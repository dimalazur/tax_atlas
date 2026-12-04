import { calculate, selectRule } from "./engine";
import type { HouseholdInput, TaxRuleDoc } from "./types";

export interface PriorYear {
  year: number;
  net: number;
  delta: number;
  share: number | null;
}

export function priorYearOf(
  rules: TaxRuleDoc[],
  rule: TaxRuleDoc,
  input: HouseholdInput,
  net: number,
  toCallersCurrency: (local: number) => number = (n) => n,
): PriorYear | null {
  const prev = selectRule(
    rules,
    rule.countryCode,
    input.employmentType,
    rule.taxYear - 1,
    rule.regime,
  );
  if (!prev || prev.taxYear !== rule.taxYear - 1) return null;

  const priorNet = toCallersCurrency(calculate(prev, input).netAnnual);
  return {
    year: prev.taxYear,
    net: priorNet,
    delta: net - priorNet,
    share: priorNet === 0 ? null : (net - priorNet) / priorNet,
  };
}
