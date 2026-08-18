import type {
  CostOfLivingDoc,
  CostOfLivingSeed,
  CountryDoc,
  ExchangeRateDoc,
  RuleSeed,
  RuleStatus,
  TaxRuleDoc,
} from "./types";

/** a verified rule older than this is flagged stale; the one place the window is set */
export const STALE_AFTER_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;

/** exact days since a date, or null when the date cannot be read */
function daysSince(date: string, now: number): number | null {
  const checked = Date.parse(date);
  return Number.isFinite(checked) ? (now - checked) / DAY_MS : null;
}

/** whole days since a person last checked the rule; never negative */
export function ageInDays(verifiedAt: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor(daysSince(verifiedAt, now) ?? 0));
}

/** only verification can go stale — a draft never claimed to be current */
export function isStale(
  rule: { status: RuleStatus; verifiedAt: string },
  now: number = Date.now(),
): boolean {
  return rule.status === "verified" && (daysSince(rule.verifiedAt, now) ?? 0) > STALE_AFTER_DAYS;
}

export interface SeedData {
  countries: CountryDoc[];
  rules: RuleSeed[];
  costOfLiving: CostOfLivingSeed[];
  exchangeRates: ExchangeRateDoc[];
  /**
   * The date for rules that state none of their own — the day their tables were
   * transcribed. Exchange rates and cost-of-living rows never take their date
   * from here; they are checked on their own cycles and say so themselves.
   */
  defaultVerifiedAt: string;
}

export interface SeedDocuments {
  countries: CountryDoc[];
  rules: TaxRuleDoc[];
  costOfLiving: CostOfLivingDoc[];
  exchangeRates: ExchangeRateDoc[];
}

/**
 * Turns seed data into documents ready to insert. Every default lands here so
 * the database never decides what a rule's standing is.
 */
export function buildSeedDocuments(data: SeedData): SeedDocuments {
  return {
    countries: data.countries,
    rules: data.rules.map((r) => ({
      ...r,
      params: r.params as Record<string, unknown>,
      verifiedAt: r.verifiedAt ?? data.defaultVerifiedAt,
      status: r.status ?? "draft",
    })),
    costOfLiving: data.costOfLiving.map((c) => ({ ...c, status: "draft" as const })),
    exchangeRates: data.exchangeRates,
  };
}

/** the fields the database adds to every document it stores */
interface Bookkeeping {
  _id: string;
  _creationTime: number;
}

/** a rule as it comes back from the database, still carrying its bookkeeping */
export type StoredRule = TaxRuleDoc & Bookkeeping;

/** the one place a stored rule becomes the document the engine reads */
export function toRuleDoc(stored: StoredRule): TaxRuleDoc {
  const rule: TaxRuleDoc & Partial<Bookkeeping> = { ...stored };
  delete rule._id;
  delete rule._creationTime;
  return rule;
}

export const toRuleDocs = (stored: StoredRule[]): TaxRuleDoc[] => stored.map(toRuleDoc);
