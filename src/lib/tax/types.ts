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
  params: Record<string, unknown>;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
  status: "draft" | "verified" | "stale";
  assumptions: string[];
}

export interface CountryDoc {
  code: string;
  name: string;
  currency: string;
  flag: string;
  active: boolean;
}

export interface ExchangeRateDoc {
  base: string;
  quote: string;
  rate: number;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
}
