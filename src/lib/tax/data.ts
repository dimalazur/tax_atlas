import { countries as moduleCountries, rules as moduleRules } from "./countries";
import type { RuleSeed } from "./types";

/**
 * The seed datasets, gathered in one place for the one job that needs all of
 * them at once: filling an empty database. Nothing is defined here — each
 * dataset lives in the module named after whatever changes it, so a price-level
 * update and a bracket correction never touch the same file.
 */

/** the day the rule tables were transcribed; a rule nobody has checked is dated from here */
export const RULES_TRANSCRIBED_AT = "2026-08-17";

export const countries = moduleCountries;
export const rules: RuleSeed[] = moduleRules;

export { exchangeRates } from "./exchangeRates";
export { costOfLiving } from "./costOfLiving";
export type { RuleSeed } from "./types";
