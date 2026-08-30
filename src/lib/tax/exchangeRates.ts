import type { ExchangeRateDoc } from "./types";

/**
 * The day the rates below were read off the ECB feed. This is the one dataset a
 * machine rewrites: the daily refresh replaces these rows and stamps its own
 * date, so a stale date here means the automation stopped, not that a person
 * fell behind.
 */
export const FX_VERIFIED_AT = "2026-08-17";

const FX_SOURCE = {
  sourceName: "European Central Bank reference rates",
  sourceUrl:
    "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
  verifiedAt: FX_VERIFIED_AT,
};

/** units of the quoted currency per euro; every non-euro country needs one */
export const exchangeRates: ExchangeRateDoc[] = [
  { base: "EUR", quote: "PLN", rate: 4.26, ...FX_SOURCE },
  { base: "EUR", quote: "CZK", rate: 24.9, ...FX_SOURCE },
  { base: "EUR", quote: "RON", rate: 4.98, ...FX_SOURCE },
  { base: "EUR", quote: "SEK", rate: 11.35, ...FX_SOURCE },
  { base: "EUR", quote: "DKK", rate: 7.46, ...FX_SOURCE },
  { base: "EUR", quote: "BGN", rate: 1.95583, ...FX_SOURCE },
  { base: "EUR", quote: "ISK", rate: 142.2, ...FX_SOURCE },
  { base: "EUR", quote: "HUF", rate: 395.0, ...FX_SOURCE },
];
