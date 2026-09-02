import type { EligibilityCheck, EmploymentType, RuleSeed } from "../types";

export const PRIOR_TAX_YEAR = 2024;

const RECONSTRUCTED =
  "2024 parameter set reconstructed from official published tables; draft until verified against an official calculator run.";

const CHECKED =
  "Every figure in this rule is the one published for 2024 and was checked against that year's source; the assumptions below are the current year's except where a note says what 2024 held instead.";

const TRANSCRIBED =
  "2024 parameter set transcribed from the rates the source published for that year; draft until the year's arithmetic has been verified against an official calculator run.";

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
  return derivePriorYear(seeds, params, eligibility, notes, RECONSTRUCTED);
}

/**
 * The same derivation for a country whose prior-year tables were themselves
 * read off the source's own publication for that year. The parameters are
 * facts, not guesswork — but nobody has run that year's arithmetic against a
 * calculator either, so the rule stays a draft with an honest note instead of
 * a reconstruction disclaimer it does not deserve.
 */
export function priorYearTranscribed(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  eligibility: Record<string, EligibilityCheck[]> = {},
  notes: Record<string, string[]> = {},
): RuleSeed[] {
  return derivePriorYear(seeds, params, eligibility, notes, TRANSCRIBED);
}

/**
 * One document for both employment types, which is the usual case: a single
 * annual publication that carries the scale and the contribution table
 * together. Written out rather than defaulted, because the interesting case is
 * the other one — where the two halves are two documents and only one of them
 * reaches back a year.
 */
export const bothTypes = <T>(value: T): Record<EmploymentType, T> => ({
  employee: value,
  self_employed: value,
});

/**
 * A document and what it is called — one thing, never two. The name is the
 * anchor text a reader sees under "Source" and the link is where it takes them,
 * so a name that describes some other publication is a false caption on a true
 * link, and reads as provenance all the same.
 *
 * `name` is required for that reason: repointing a prior year at the document
 * that publishes it means saying what the document is, and the alternative —
 * moving the link and leaving the current year's name behind it — is the one
 * mistake this shape exists to make unsayable.
 */
export interface Citation {
  url: string;
  name: string;
}

/**
 * The prior year once somebody has checked it: every figure read against a
 * source that publishes it for that year, and the arithmetic run against a
 * calculator or worked by hand as a fixture. Such a rule keeps neither the
 * draft standing nor the disclaimer — it carries its own verification date,
 * and its own source where the current year's page does not reach back.
 *
 * The date is the year's own, never the current rule's: what was checked is
 * the 2024 table, on the day it was checked.
 */
export interface CheckedPriorYear {
  verifiedAt: string;
  /**
   * Where the prior year is published, by employment type — which is how the
   * sources divide: an employee's scale and a trade's contributions are two
   * documents, and it is usually the second that stops reaching back. A side
   * left out keeps the current year's citation whole, which is right where the
   * same page publishes both years — but only where the name is true of both
   * too, which provenance.test.ts is what checks.
   */
  source?: Partial<Record<EmploymentType, Citation>>;
  /**
   * A special regime is a separate article of a separate law and is usually
   * published somewhere its country's general rule is not, so it gets its own
   * citation here, keyed by regime id, and that wins over the by-type map above.
   */
  regimeSource?: Record<string, Citation>;
  /** both by regime, as the other two helpers key theirs */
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

/** the shared derivation; `standing` is the disclaimer a checked year does not carry */
function derivePriorYear(
  seeds: RuleSeed[],
  params: Record<string, unknown>,
  eligibility: Record<string, EligibilityCheck[]>,
  notes: Record<string, string[]>,
  standing?: string,
): RuleSeed[] {
  return seeds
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
