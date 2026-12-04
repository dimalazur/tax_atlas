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

export type MechanismProse =
  | Record<EmploymentType, string[]>
  | ((params: unknown, employmentType: EmploymentType) => string[]);

export interface CountryContent {
  mechanism: MechanismProse;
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

export interface RegimeContent {
  mechanism: string[] | ((params: unknown) => string[]);
  bracketTable: (params: unknown) => BracketTable | null;
  parameters: (params: unknown) => ParameterRow[];
}

export type ParamKind = "rate" | "amount";

export type ParamKinds = Record<string, ParamKind>;

export interface Regime {
  id: string;
  calculator: Calculator;
  content: RegimeContent;
}

export interface CountryModule {
  country: CountryDoc;
  calculator: Calculator;
  content: CountryContent;
  regimes?: Regime[];
  rules: RuleSeed[];
  paramKinds?: ParamKinds;
}
