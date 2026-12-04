import { countries as moduleCountries, rules as moduleRules } from "./countries";
import type { RuleSeed } from "./types";

export const RULES_TRANSCRIBED_AT = "2026-08-17";

export const countries = moduleCountries;
export const rules: RuleSeed[] = moduleRules;

export { exchangeRates } from "./exchangeRates";
export { costOfLiving } from "./costOfLiving";
export type { RuleSeed } from "./types";
