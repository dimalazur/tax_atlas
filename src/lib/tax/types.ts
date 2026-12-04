export type EmploymentType = "employee" | "self_employed";
export type MaritalStatus = "single" | "married";

export interface HouseholdInput {
  grossAnnual: number;
  spouseGrossAnnual: number;
  maritalStatus: MaritalStatus;
  children: number;
  employmentType: EmploymentType;
  region?: string;
}

export interface RegionOption {
  code: string;
  name: string;
  default?: boolean;
  note?: string;
}

interface EligibilityCheckBase {
  id: string;
  label: string;
}

export type EligibilityCheck =
  | (EligibilityCheckBase & { kind: "employmentType"; employmentType: EmploymentType })
  | (EligibilityCheckBase & { kind: "maxYearsResident"; years: number })
  | (EligibilityCheckBase & { kind: "notRecentlyResident"; years: number })
  | (EligibilityCheckBase & { kind: "minimumGross"; amount: number })
  | (EligibilityCheckBase & { kind: "maximumGross"; amount: number })
  | (EligibilityCheckBase & { kind: "declared" });

export interface EligibilityProfile {
  yearsResident?: number;
  recentlyResident?: boolean;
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
  reason?: string;
}

export interface ContributionLine {
  name: string;
  amount: number;
}

export interface ComputationStep {
  label: string;
  amount: number;
  kind?: "deduction";
}

export interface CountryResult {
  incomeTax: number;
  contributions: ContributionLine[];
  netAnnual: number;
  employerCostAnnual: number | null;
  notes: string[];
  steps?: ComputationStep[];
}

export interface Bracket {
  upTo: number | null;
  rate: number;
}

export interface TaxRuleDoc {
  countryCode: string;
  taxYear: number;
  employmentType: EmploymentType;
  regime?: string;
  regimeName: string;
  eligibility?: EligibilityCheck[];
  params: Record<string, unknown>;
  sourceName: string;
  sourceUrl: string;
  verifiedAt: string;
  autoUpdatedAt?: string;
  status: RuleStatus;
  assumptions: string[];
}

export type RuleStatus = "draft" | "verified" | "stale" | "unreviewed";

export type RuleSeed = Omit<
  TaxRuleDoc,
  "verifiedAt" | "autoUpdatedAt" | "status" | "params"
> & {
  status?: RuleStatus;
  verifiedAt?: string;
  params: object;
};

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
  capitalName: string;
  capital: Record<1 | 2 | 3, number>;
  national: Record<1 | 2 | 3, number>;
  sourceName: string;
  sourceUrl: string;
}

export interface CostOfLivingDoc {
  countryCode: string;
  rents?: RentTable;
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
  autoUpdatedAt?: string;
}
