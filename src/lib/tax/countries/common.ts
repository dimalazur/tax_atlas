import type { ContributionLine } from "../types";

/** what every country's rules assume, before anything country-specific */
export const COMMON_ASSUMPTIONS = [
  "Household resident for the full tax year; all income is employment/business income.",
];

/** the caveat a region option carries where one municipality's rate stands in */
export const municipalNote = (where: string, what: string) =>
  `${what} for ${where} transcribed from the published rates; neighbouring municipalities differ by a point or more.`;

/** the total a household actually hands over, across every contribution line */
export const sum = (lines: ContributionLine[]) => lines.reduce((a, l) => a + l.amount, 0);
