import type { Bracket, ContributionLine, RegionOption, TaxRuleDoc } from "./types";

export function progressiveTax(brackets: Bracket[], income: number): number {
  let tax = 0;
  let lower = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (income <= lower) break;
    const slice = Math.min(income, upper) - lower;
    tax += slice * b.rate;
    lower = upper;
  }
  return Math.max(0, tax);
}

function rateAt(brackets: Bracket[], income: number): number {
  let lower = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (income > lower && income <= upper) return b.rate;
    lower = upper;
  }
  return 0;
}

/** one scale taxing the same base as two scales applied separately */
export function combineBrackets(a: Bracket[], b: Bracket[]): Bracket[] {
  const bounds = [...new Set([...a, ...b].map((br) => br.upTo))]
    .filter((u): u is number => u !== null)
    .sort((x, y) => x - y);

  const combined: Bracket[] = [];
  let lower = 0;
  for (const upTo of bounds) {
    const mid = (lower + upTo) / 2;
    combined.push({ upTo, rate: rateAt(a, mid) + rateAt(b, mid) });
    lower = upTo;
  }
  combined.push({ upTo: null, rate: rateAt(a, lower + 1) + rateAt(b, lower + 1) });
  return combined;
}

/** region options a rule offers, empty when the country models no regional variation */
export function availableRegions(rule: TaxRuleDoc): RegionOption[] {
  return (rule.params.regions as RegionOption[] | undefined) ?? [];
}

export function selectRegion<T extends RegionOption>(regions: T[], code?: string): T | undefined {
  return regions.find((r) => r.code === code) ?? regions.find((r) => r.default) ?? regions[0];
}

export const sum = (lines: ContributionLine[]) => lines.reduce((a, l) => a + l.amount, 0);
