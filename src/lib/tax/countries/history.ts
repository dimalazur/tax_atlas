import type { EligibilityCheck, RuleSeed } from "../types";

export const PRIOR_TAX_YEAR = 2024;

const RECONSTRUCTED =
  "2024 parameter set reconstructed from official published tables; draft until verified against an official calculator run.";

/**
 * The prior year's rules, derived from a country's own transcribed tables.
 * History exists only where a table was actually transcribed — never inferred —
 * so a regime with no entry simply has no prior year. The derived rule keeps
 * neither its source's standing nor its verification date: the reconstruction is
 * a draft nobody has checked against a calculator for that year.
 *
 * Where a reconstruction had to leave something behind — a figure that moved
 * mid-year and is stored as one number, a table carried over from the current
 * year because nobody transcribed the prior one — `notes` says so on the rule
 * itself. A caveat that only the author knows is not a caveat.
 *
 * All three maps are keyed by regime id, with "" standing for the general regime.
 */
export function priorYear(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  eligibility: Record<string, EligibilityCheck[]> = {},
  notes: Record<string, string[]> = {},
): RuleSeed[] {
  return seeds
    .filter((r) => params[r.regime ?? ""] !== undefined)
    .map((r) => ({
      ...r,
      taxYear: PRIOR_TAX_YEAR,
      params: params[r.regime ?? ""] as Record<string, unknown>,
      eligibility: eligibility[r.regime ?? ""] ?? r.eligibility,
      assumptions: [...r.assumptions, RECONSTRUCTED, ...(notes[r.regime ?? ""] ?? [])],
      status: "draft" as const,
      verifiedAt: undefined,
    }));
}
