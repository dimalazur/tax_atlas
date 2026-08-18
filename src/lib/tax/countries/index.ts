import type { CountryDoc, RuleSeed } from "../types";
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
import type { Calculator, CountryContent, CountryModule, RegimeContent } from "./types";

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
];

export const countries: CountryDoc[] = countryModules.map((m) => m.country);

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

export type {
  BracketRow,
  BracketTable,
  Calculator,
  CountryContent,
  CountryModule,
  ParameterRow,
  Regime,
  RegimeContent,
} from "./types";
