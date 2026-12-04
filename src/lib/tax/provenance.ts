import type {
  CostOfLivingDoc,
  CostOfLivingSeed,
  CountryDoc,
  ExchangeRateDoc,
  RuleSeed,
  RuleStatus,
  TaxRuleDoc,
} from "./types";

export const STALE_AFTER_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;

function daysSince(date: string, now: number): number | null {
  const checked = Date.parse(date);
  return Number.isFinite(checked) ? (now - checked) / DAY_MS : null;
}

export function ageInDays(verifiedAt: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor(daysSince(verifiedAt, now) ?? 0));
}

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
  defaultVerifiedAt: string;
}

export interface SeedDocuments {
  countries: CountryDoc[];
  rules: TaxRuleDoc[];
  costOfLiving: CostOfLivingDoc[];
  exchangeRates: ExchangeRateDoc[];
}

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

interface Bookkeeping {
  _id: string;
  _creationTime: number;
}

export type StoredRule = TaxRuleDoc & Bookkeeping;

export function toRuleDoc(stored: StoredRule): TaxRuleDoc {
  const rule: TaxRuleDoc & Partial<Bookkeeping> = { ...stored };
  delete rule._id;
  delete rule._creationTime;
  return rule;
}

export const toRuleDocs = (stored: StoredRule[]): TaxRuleDoc[] => stored.map(toRuleDoc);
