import type { EligibilityCheck, EmploymentType, RuleSeed } from "../types";

export const PRIOR_TAX_YEAR = 2024;

const RECONSTRUCTED =
  "2024 parameter set reconstructed from official published tables; draft until verified against an official calculator run.";

const CHECKED =
  "Every figure in this rule is the one published for 2024 and was checked against that year's source; the assumptions below are the current year's except where a note says what 2024 held instead.";

const TRANSCRIBED =
  "2024 parameter set transcribed from the rates the source published for that year; draft until the year's arithmetic has been verified against an official calculator run.";

// 2024 from transcribed tables, never inferred
export function priorYear(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  eligibility: Record<string, EligibilityCheck[]> = {},
  notes: Record<string, string[]> = {},
): RuleSeed[] {
  return derivePriorYear(seeds, params, eligibility, notes, RECONSTRUCTED);
}

export function priorYearTranscribed(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  eligibility: Record<string, EligibilityCheck[]> = {},
  notes: Record<string, string[]> = {},
): RuleSeed[] {
  return derivePriorYear(seeds, params, eligibility, notes, TRANSCRIBED);
}

// one annual publication carries both types
export const bothTypes = <T>(value: T): Record<EmploymentType, T> => ({
  employee: value,
  self_employed: value,
});

// a link and its name move together or not at all
export interface Citation {
  url: string;
  name: string;
}

export interface CheckedPriorYear {
  verifiedAt: string;
  source?: Partial<Record<EmploymentType, Citation>>;
  regimeSource?: Record<string, Citation>;
  eligibility?: Record<string, EligibilityCheck[]>;
  notes?: Record<string, string[]>;
}

export function priorYearVerified(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  checked: CheckedPriorYear,
): RuleSeed[] {
  return derivePriorYear(
    seeds,
    params,
    checked.eligibility ?? {},
    checked.notes ?? {},
    CHECKED,
  ).map((r) => {
    // a regime's own document beats the year's
    const citation = checked.regimeSource?.[r.regime ?? ""] ?? checked.source?.[r.employmentType];
    return {
      ...r,
      sourceUrl: citation?.url ?? r.sourceUrl,
      sourceName: citation?.name ?? r.sourceName,
      status: "verified" as const,
      verifiedAt: checked.verifiedAt,
    };
  });
}

function derivePriorYear(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  eligibility: Record<string, EligibilityCheck[]>,
  notes: Record<string, string[]>,
  standing?: string,
): RuleSeed[] {
  return seeds
// no transcribed params, no prior year
    .filter((r) => params[r.regime ?? ""] !== undefined)
    .map((r) => ({
      ...r,
      taxYear: PRIOR_TAX_YEAR,
      params: params[r.regime ?? ""] as Record<string, unknown>,
      eligibility: eligibility[r.regime ?? ""] ?? r.eligibility,
      assumptions: [
        ...r.assumptions,
        ...(standing ? [standing] : []),
        ...(notes[r.regime ?? ""] ?? []),
      ],
      status: "draft" as const,
      verifiedAt: undefined,
    }));
}
