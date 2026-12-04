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
    // no year asked for, or none stored: newest wins
    candidates.find((r) => r.taxYear === taxYear) ??
    candidates.reduce((a, b) => (b.taxYear > a.taxYear ? b : a))
  );
}

export function availableTaxYears(rules: TaxRuleDoc[]): number[] {
  return [...new Set(rules.map((r) => r.taxYear))].sort((a, b) => b - a);
}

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

export function eligibilityChecks(rule: TaxRuleDoc): EligibilityCheck[] {
  return rule.eligibility ?? [];
}

function checkStatus(
  check: EligibilityCheck,
  input: HouseholdInput,
  profile: EligibilityProfile,
): EligibilityCheckResult["status"] {
  // no default, so a new kind of check will not compile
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

  // unanswered is never eligible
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

export function marginalRate(rule: TaxRuleDoc, input: HouseholdInput, delta = 1000): number {
  const base = calculate(rule, input);
  const bumped = calculate(rule, { ...input, grossAnnual: input.grossAnnual + delta });
  return 1 - (bumped.netAnnual - base.netAnnual) / delta;
}
