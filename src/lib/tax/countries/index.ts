import type { CountryDoc, RuleSeed, TaxRuleDoc } from "../types";
import { DE } from "./DE";
import { FR } from "./FR";
import { ES } from "./ES";
import { PT } from "./PT";
import { NL } from "./NL";
import { PL } from "./PL";
import { IT } from "./IT";
import { AT } from "./AT";
import { CZ } from "./CZ";
import { RO } from "./RO";
import { IE } from "./IE";
import { BE } from "./BE";
import { SE } from "./SE";
import { DK } from "./DK";
import { BG } from "./BG";
import { EE } from "./EE";
import { IS } from "./IS";
import { LT } from "./LT";
import { LV } from "./LV";
import { SK } from "./SK";
import { SI } from "./SI";
import { HR } from "./HR";
import { HU } from "./HU";
import { GR } from "./GR";
import { FI } from "./FI";
import { CY } from "./CY";
import { MT } from "./MT";
import { LU } from "./LU";
import { GB } from "./GB";
import { NO } from "./NO";
import { CH } from "./CH";
import type {
  BracketTable,
  Calculator,
  CountryContent,
  CountryModule,
  ParamKinds,
  ParameterRow,
  RegimeContent,
} from "./types";

/**
 * Every country the product knows, in the order it lists them. Registering a
 * country is adding its module here; the calculator dictionary, the seed list,
 * the content lookup and the currency list are all derived from this one array.
 */
export const countryModules: CountryModule[] = [
  DE,
  FR,
  ES,
  PT,
  NL,
  PL,
  IT,
  AT,
  CZ,
  RO,
  IE,
  BE,
  SE,
  DK,
  BG,
  EE,
  IS,
  LT,
  LV,
  SK,
  SI,
  HR,
  HU,
  GR,
  FI,
  CY,
  MT,
  LU,
  GB,
  NO,
  CH,
];

export const countries: CountryDoc[] = countryModules.map((m) => m.country);

/**
 * What each country has said about the kind of its numbers, for the countries
 * that have said. The update gate reads this; a country absent from it is
 * bounded by the gate's own reading of magnitude.
 */
export const paramKinds: Record<string, ParamKinds> = Object.fromEntries(
  countryModules.filter((m) => m.paramKinds).map((m) => [m.country.code, m.paramKinds!]),
);

export const rules: RuleSeed[] = countryModules.flatMap((m) => m.rules);

/** the currencies a snapshot may name, because a country actually uses them */
export const currencies = [...new Set(countries.map((c) => c.currency))];

/**
 * The one place a rule's identity becomes a lookup key: the country code alone
 * for the general regime, `code:regime` for a special one. Two countries may
 * therefore name a regime alike without colliding.
 */
export const ruleKey = (countryCode: string, regime?: string) =>
  regime ? `${countryCode}:${regime}` : countryCode;

export const calculators: Record<string, Calculator> = Object.fromEntries(
  countryModules.flatMap((m) => [
    [ruleKey(m.country.code), m.calculator] as const,
    ...(m.regimes ?? []).map((r) => [ruleKey(m.country.code, r.id), r.calculator] as const),
  ]),
);

export const countryContent: Record<string, CountryContent> = Object.fromEntries(
  countryModules.map((m) => [m.country.code, m.content]),
);

export const regimeContent: Record<string, RegimeContent> = Object.fromEntries(
  countryModules.flatMap((m) =>
    (m.regimes ?? []).map((r) => [ruleKey(m.country.code, r.id), r.content]),
  ),
);

/** what a page says about one rule, whichever kind of rule it is */
export interface RuleExplanation {
  mechanism: string[];
  bracketTable: BracketTable | null;
  parameters: ParameterRow[];
  /** true when a special regime is speaking, not the country's general system */
  regimeSpecific: boolean;
}

/**
 * The one place the regime-versus-general choice is made. A special regime
 * replaces the country's explanation, rate table and parameters together, so
 * asking three times invites the three answers to disagree.
 */
export function explainRule(rule: TaxRuleDoc, regionCode?: string): RuleExplanation {
  const regime = rule.regime ? regimeContent[ruleKey(rule.countryCode, rule.regime)] : undefined;
  if (regime)
    return {
      mechanism:
        typeof regime.mechanism === "function" ? regime.mechanism(rule.params) : regime.mechanism,
      bracketTable: regime.bracketTable(rule.params),
      parameters: regime.parameters(rule.params),
      regimeSpecific: true,
    };

  const content = countryContent[rule.countryCode];
  return {
    mechanism:
      typeof content?.mechanism === "function"
        ? content.mechanism(rule.params, rule.employmentType)
        : (content?.mechanism[rule.employmentType] ?? []),
    bracketTable: content?.bracketTable(rule.params, rule.employmentType, regionCode) ?? null,
    parameters: content?.parameters(rule.params, rule.employmentType, regionCode) ?? [],
    regimeSpecific: false,
  };
}

export type {
  BracketRow,
  BracketTable,
  Calculator,
  CountryContent,
  CountryModule,
  MechanismProse,
  ParamKinds,
  ParameterRow,
  Regime,
  RegimeContent,
} from "./types";
