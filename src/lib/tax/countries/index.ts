import type { CountryDoc, RuleSeed } from "../types";
import { DE } from "./DE";
import { ES } from "./ES";
import type { Calculator, CountryContent, CountryModule, RegimeContent } from "./types";

/**
 * Every country the product knows, in the order it lists them. Registering a
 * country is adding its module here; the calculator dictionary, the seed list,
 * the content lookup and the currency list are all derived from this one array.
 */
export const countryModules: CountryModule[] = [DE, ES];

export const countries: CountryDoc[] = countryModules.map((m) => m.country);

export const rules: RuleSeed[] = countryModules.flatMap((m) => m.rules);

/** the currencies a snapshot may name, because a country actually uses them */
export const currencies = [...new Set(countries.map((c) => c.currency))];

/** keyed the way a rule identifies itself: the country code, or code:regime */
export const calculators: Record<string, Calculator> = Object.fromEntries(
  countryModules.flatMap((m) => [
    [m.country.code, m.calculator] as const,
    ...(m.regimes ?? []).map((r) => [`${m.country.code}:${r.id}`, r.calculator] as const),
  ]),
);

export const countryContent: Record<string, CountryContent> = Object.fromEntries(
  countryModules.map((m) => [m.country.code, m.content]),
);

export const regimeContent: Record<string, RegimeContent> = Object.fromEntries(
  countryModules.flatMap((m) => (m.regimes ?? []).map((r) => [r.id, r.content])),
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
