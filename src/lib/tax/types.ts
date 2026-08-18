export type EmploymentType = "employee" | "self_employed";
export type MaritalStatus = "single" | "married";

export interface HouseholdInput {
  /** primary earner gross annual income, in the country's local currency */
  grossAnnual: number;
  /** spouse gross annual income in local currency; ignored when single */
  spouseGrossAnnual: number;
  maritalStatus: MaritalStatus;
  children: number;
  employmentType: EmploymentType;
  /** region code within the country; unknown or absent selects the country's default region */
  region?: string;
}

export interface RegionOption {
  code: string;
  name: string;
  /** the region applied when the visitor has not chosen one */
  default?: boolean;
  /** verification standing of this region's own parameters */
  note?: string;
}

interface EligibilityCheckBase {
  id: string;
  /** the condition in plain language, as published */
  label: string;
}

/** one condition of a special regime, in a form the calculator can adjudicate */
export type EligibilityCheck =
  | (EligibilityCheckBase & { kind: "employmentType"; employmentType: EmploymentType })
  | (EligibilityCheckBase & { kind: "maxYearsResident"; years: number })
  | (EligibilityCheckBase & { kind: "notRecentlyResident"; years: number })
  | (EligibilityCheckBase & { kind: "minimumGross"; amount: number })
  | (EligibilityCheckBase & { kind: "maximumGross"; amount: number })
  | (EligibilityCheckBase & { kind: "declared" });

/** the visitor's answers, shared across every country's regimes */
export interface EligibilityProfile {
  /** tax years already spent as a resident of the destination country; 0 = arriving now */
  yearsResident?: number;
  /** whether the visitor was tax-resident there during the years a regime asks about */
  recentlyResident?: boolean;
  /** conditions the visitor has confirmed, by check id; a missing id is unanswered */
  declared?: Record<string, boolean>;
}

export type EligibilityStatus = "eligible" | "ineligible" | "unknown";

export interface EligibilityCheckResult {
  id: string;
  label: string;
  status: "met" | "failed" | "unknown";
}

export interface EligibilityVerdict {
  status: EligibilityStatus;
  checks: EligibilityCheckResult[];
  /** the condition that decided a non-eligible verdict */
  reason?: string;
}

export interface ContributionLine {
  name: string;
  amount: number;
}

export interface ComputationStep {
  label: string;
  amount: number;
  /** deduction steps subtract from gross; gross minus all deductions equals net */
  kind?: "deduction";
}

export interface CountryResult {
  /** total household income tax, local currency */
  incomeTax: number;
  contributions: ContributionLine[];
  netAnnual: number;
  /** total cost to employer(s); null for self-employed */
  employerCostAnnual: number | null;
  notes: string[];
  /** ordered narration of the computation, from gross to net */
  steps?: ComputationStep[];
}

export interface Bracket {
  /** upper bound of the bracket in local currency; null = no upper bound */
  upTo: number | null;
  rate: number;
}

export interface TaxRuleDoc {
  countryCode: string;
  taxYear: number;
  employmentType: EmploymentType;
  /** special-regime identifier; absent = the country's general regime */
  regime?: string;
  regimeName: string;
  /** conditions this regime is granted under; absent = no conditions to check */
  eligibility?: EligibilityCheck[];
  params: Record<string, unknown>;
  sourceName: string;
  sourceUrl: string;
  /** the day a person last checked this rule against its source */
  verifiedAt: string;
  /** the day automation last wrote to it, which is never the same thing */
  autoUpdatedAt?: string;
  status: RuleStatus;
  assumptions: string[];
}

/** `unreviewed` is written only by automation, `verified` only by a person */
export type RuleStatus = "draft" | "verified" | "stale" | "unreviewed";

/**
 * A rule as written in the seed data. Automation owns `autoUpdatedAt`, so it is
 * never written by hand. An unstated status is a draft: `verified` is a claim,
 * and claims are made explicitly.
 */
export type RuleSeed = Omit<
  TaxRuleDoc,
  "verifiedAt" | "autoUpdatedAt" | "status" | "params"
> & {
  status?: RuleStatus;
  /**
   * The day a person checked this rule. Left unstated it falls back to the seed
   * run's date, which is honest for a rule nobody has checked — and wrong for
   * one that has been, since the six-month window would count from the day the
   * database was filled.
   */
  verifiedAt?: string;
  /**
   * The country's own parameter object, so a typo in a seeded number is a
   * compile error at the definition site. It widens to the document's untyped
   * record on the way into the database.
   */
  params: object;
};

/** cost-of-living rows state the day they were checked; only their standing is defaulted */
export type CostOfLivingSeed = Omit<CostOfLivingDoc, "status">;

export interface CountryDoc {
  code: string;
  name: string;
  currency: string;
  flag: string;
  active: boolean;
}

export interface Housing {
  location: "capital" | "national";
  bedrooms: 1 | 2 | 3;
}

export interface RentTable {
  /** the city the capital figures are for */
  capitalName: string;
  /** monthly rent in EUR by number of bedrooms */
  capital: Record<1 | 2 | 3, number>;
  national: Record<1 | 2 | 3, number>;
  sourceName: string;
  sourceUrl: string;
}

export interface CostOfLivingDoc {
  countryCode: string;
  /** market rent estimates; absent where the country has none */
  rents?: RentTable;
  /** Eurostat comparative price level for household consumption, EU27 = 100 */
  priceLevel: number;
  referenceYear: number;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
  status: "draft" | "verified" | "stale";
}

export interface ExchangeRateDoc {
  base: string;
  quote: string;
  rate: number;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
  /** the ECB reference day this rate came from, when automation wrote it */
  autoUpdatedAt?: string;
}
