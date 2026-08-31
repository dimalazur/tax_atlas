import type { ExchangeRateDoc } from "./types";

/**
 * The day the rates below were read off the ECB feed. This is the one dataset a
 * machine rewrites: the daily refresh replaces these rows and stamps its own
 * date, so a stale date here means the automation stopped, not that a person
 * fell behind.
 */
export const FX_VERIFIED_AT = "2026-08-30";

const FX_SOURCE = {
  sourceName: "European Central Bank reference rates",
  sourceUrl:
    "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
  verifiedAt: FX_VERIFIED_AT,
};

/** units of the quoted currency per euro; every non-euro country needs one */
export const exchangeRates: ExchangeRateDoc[] = [
  { base: "EUR", quote: "PLN", rate: 4.3365, ...FX_SOURCE },
  { base: "EUR", quote: "CZK", rate: 24.148, ...FX_SOURCE },
  { base: "EUR", quote: "RON", rate: 5.2584, ...FX_SOURCE },
  { base: "EUR", quote: "SEK", rate: 11.0885, ...FX_SOURCE },
  { base: "EUR", quote: "DKK", rate: 7.4748, ...FX_SOURCE },
  { base: "EUR", quote: "BGN", rate: 1.95583, ...FX_SOURCE },
  { base: "EUR", quote: "ISK", rate: 140.8, ...FX_SOURCE },
  { base: "EUR", quote: "HUF", rate: 364.79, ...FX_SOURCE },
  { base: "EUR", quote: "GBP", rate: 0.8572, ...FX_SOURCE },
  { base: "EUR", quote: "NOK", rate: 10.8595, ...FX_SOURCE },
  { base: "EUR", quote: "CHF", rate: 0.9364, ...FX_SOURCE },
];
