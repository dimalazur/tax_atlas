import { calculators as countryCalculators, ruleKey } from "./countries";
import type {
  CountryResult,
  EligibilityCheck,
  EligibilityCheckResult,
  EligibilityProfile,
  EligibilityVerdict,
  HouseholdInput,
  TaxRuleDoc,
} from "./types";

export { availableRegions, combineBrackets, progressiveTax, selectRegion } from "./brackets";

/** picks the rule for the requested tax year, falling back to the latest available */
export function selectRule(
  rules: TaxRuleDoc[],
  countryCode: string,
  employmentType: string,
  taxYear?: number,
  regime?: string,
): TaxRuleDoc | undefined {
  const candidates = rules.filter(
    (r) =>
      r.countryCode === countryCode &&
      r.employmentType === employmentType &&
      (r.regime ?? "") === (regime ?? ""),
  );
  if (candidates.length === 0) return undefined;
  return (
    candidates.find((r) => r.taxYear === taxYear) ??
    candidates.reduce((a, b) => (b.taxYear > a.taxYear ? b : a))
  );
}

export function availableTaxYears(rules: TaxRuleDoc[]): number[] {
  return [...new Set(rules.map((r) => r.taxYear))].sort((a, b) => b - a);
}

/** the special regimes a country offers, one rule per regime for the requested year */
export function availableRegimes(
  rules: TaxRuleDoc[],
  countryCode: string,
  employmentType: string,
  taxYear?: number,
): TaxRuleDoc[] {
  const ids = [
    ...new Set(
      rules
        .filter(
          (r) =>
            r.countryCode === countryCode && r.employmentType === employmentType && r.regime,
        )
        .map((r) => r.regime as string),
    ),
  ];
  return ids
    .map((id) => selectRule(rules, countryCode, employmentType, taxYear, id))
    .filter((r): r is TaxRuleDoc => r !== undefined);
}

/** the conditions a rule is granted under; empty for a general regime */
export function eligibilityChecks(rule: TaxRuleDoc): EligibilityCheck[] {
  return rule.eligibility ?? [];
}

function checkStatus(
  check: EligibilityCheck,
  input: HouseholdInput,
  profile: EligibilityProfile,
): EligibilityCheckResult["status"] {
  switch (check.kind) {
    case "employmentType":
      return input.employmentType === check.employmentType ? "met" : "failed";
    case "maxYearsResident":
      if (profile.yearsResident === undefined) return "unknown";
      return profile.yearsResident < check.years ? "met" : "failed";
    case "notRecentlyResident":
      if (profile.recentlyResident === undefined) return "unknown";
      return profile.recentlyResident ? "failed" : "met";
    case "minimumGross":
      return input.grossAnnual >= check.amount ? "met" : "failed";
    case "maximumGross":
      return input.grossAnnual <= check.amount ? "met" : "failed";
    case "declared":
      if (profile.declared?.[check.id] === undefined) return "unknown";
      return profile.declared[check.id] ? "met" : "failed";
  }
}

/**
 * Adjudicates a regime's conditions against the visitor's answers. A failed
 * condition means ineligible; an unanswered one means unknown — never eligible.
 * This is a simplified reading of published conditions, not a determination by
 * a tax authority.
 */
export function checkEligibility(
  rule: TaxRuleDoc,
  input: HouseholdInput,
  profile: EligibilityProfile,
): EligibilityVerdict {
  const checks = eligibilityChecks(rule).map((c) => ({
    id: c.id,
    label: c.label,
    status: checkStatus(c, input, profile),
  }));

  const failed = checks.find((c) => c.status === "failed");
  if (failed) return { status: "ineligible", checks, reason: failed.label };

  const unknown = checks.find((c) => c.status === "unknown");
  if (unknown) return { status: "unknown", checks, reason: unknown.label };

  return { status: "eligible", checks };
}

export function calculate(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const fn = countryCalculators[ruleKey(rule.countryCode, rule.regime)];
  if (!fn)
    throw new Error(
      `No calculator for ${rule.countryCode}${rule.regime ? ` regime ${rule.regime}` : ""}`,
    );
  return fn(rule, input);
}

/** numeric marginal rate on the primary earner's next unit of income */
export function marginalRate(rule: TaxRuleDoc, input: HouseholdInput, delta = 1000): number {
  const base = calculate(rule, input);
  const bumped = calculate(rule, { ...input, grossAnnual: input.grossAnnual + delta });
  return 1 - (bumped.netAnnual - base.netAnnual) / delta;
}
