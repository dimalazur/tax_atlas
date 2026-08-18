import type {
  CountryDoc,
  CountryResult,
  EmploymentType,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";

export type Calculator = (rule: TaxRuleDoc, input: HouseholdInput) => CountryResult;

export interface BracketRow {
  range: string;
  rate: string;
}

export interface BracketTable {
  title: string;
  rows: BracketRow[];
  note?: string;
}

export interface ParameterRow {
  label: string;
  value: string;
}

export interface CountryContent {
  /** how this country's system works, in plain language */
  mechanism: Record<EmploymentType, string[]>;
  /** what this country's region options mean, as a form label */
  regionLabel?: string;
  bracketTable: (
    params: unknown,
    employmentType: EmploymentType,
    regionCode?: string,
  ) => BracketTable | null;
  parameters: (
    params: unknown,
    employmentType: EmploymentType,
    regionCode?: string,
  ) => ParameterRow[];
}

/** a special regime replaces the general explanation, bracket table and parameters */
export interface RegimeContent {
  mechanism: string[];
  bracketTable: (params: unknown) => BracketTable | null;
  parameters: (params: unknown) => ParameterRow[];
}

export interface Regime {
  /** the regime identifier, as written on the rule */
  id: string;
  calculator: Calculator;
  content: RegimeContent;
}

/**
 * Everything one country needs, in one value: who it is, how its tax is
 * computed, how it is explained, and the rules carrying its provenance.
 */
export interface CountryModule {
  country: CountryDoc;
  calculator: Calculator;
  content: CountryContent;
  /** the special regimes this country offers, if any */
  regimes?: Regime[];
  /** provenance-bearing seeds for every year and employment type this country has */
  rules: RuleSeed[];
}
