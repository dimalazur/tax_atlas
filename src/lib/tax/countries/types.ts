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

/**
 * How a system works, in plain language. Most countries work the same way in
 * every year they carry and state their prose once, as a record. A country
 * whose years differ mechanically — a relief one year had and the other
 * replaced, a band that did not exist yet — writes a function of the year's
 * own parameters instead, the same way the bracket table and the parameter
 * rows already answer for the year they are shown with.
 */
export type MechanismProse =
  | Record<EmploymentType, string[]>
  | ((params: unknown, employmentType: EmploymentType) => string[]);

export interface CountryContent {
  /** how this country's system works, in plain language */
  mechanism: MechanismProse;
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
  /** as a country's: one text, or a function of the year's parameters */
  mechanism: string[] | ((params: unknown) => string[]);
  bracketTable: (params: unknown) => BracketTable | null;
  parameters: (params: unknown) => ParameterRow[];
}

/**
 * What kind of number a parameter is, and therefore how the update gate bounds
 * it: a `rate` is a share, held between zero and one and moved in points; an
 * `amount` is everything else — money, a count, a formula coefficient — held
 * non-negative and moved in percent of what it was.
 */
export type ParamKind = "rate" | "amount";

/**
 * A country's numeric parameters by kind, keyed by the path the update gate
 * names them at, with list indices written `[]` because a parameter's kind
 * cannot depend on where in a list it sits. Declaring this is optional and
 * all-or-nothing: a country that declares must account for every number in
 * every year of its parameters, and one that declares nothing leaves the gate
 * to infer kind from magnitude.
 */
export type ParamKinds = Record<string, ParamKind>;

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
  /** what kind of number each parameter is, where this country has said */
  paramKinds?: ParamKinds;
}
