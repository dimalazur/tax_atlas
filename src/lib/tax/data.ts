import type { ExchangeRateDoc, RuleSeed } from "./types";
import { countries as moduleCountries, rules as moduleRules } from "./countries";

export const VERIFIED_AT = "2026-08-17";

const PRICE_LEVEL_SOURCE = {
  sourceName: "Eurostat — comparative price levels of final consumption (EU27 = 100)",
  sourceUrl: "https://ec.europa.eu/eurostat/databrowser/view/prc_ppp_ind/",
  referenceYear: 2024,
};

const RENT_SOURCE = {
  sourceName: "Numbeo — median asking rents for a furnished apartment",
  sourceUrl: "https://www.numbeo.com/cost-of-living/",
};

/** monthly EUR asking rents for a typical flat; market estimates, never quotes */
const rents = (
  capitalName: string,
  capital: [number, number, number],
  national: [number, number, number],
) => ({
  capitalName,
  capital: { 1: capital[0], 2: capital[1], 3: capital[2] },
  national: { 1: national[0], 2: national[1], 3: national[2] },
  ...RENT_SOURCE,
});

/** price levels are transcribed from the published Eurostat table, not yet re-verified */
export const costOfLiving = [
  {
    countryCode: "DE",
    priceLevel: 109.1,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Berlin", [1250, 1750, 2300], [900, 1250, 1600]),
  },
  {
    countryCode: "FR",
    priceLevel: 108.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Paris", [1350, 2000, 2700], [800, 1100, 1400]),
  },
  {
    countryCode: "ES",
    priceLevel: 91.4,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Madrid", [1250, 1750, 2300], [850, 1150, 1450]),
  },
  {
    countryCode: "PT",
    priceLevel: 88.9,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Lisbon", [1300, 1850, 2400], [850, 1150, 1450]),
  },
  {
    countryCode: "NL",
    priceLevel: 115.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Amsterdam", [1900, 2600, 3300], [1250, 1650, 2050]),
  },
  {
    countryCode: "PL",
    priceLevel: 60.4,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Warsaw", [900, 1250, 1650], [650, 900, 1150]),
  },
  {
    countryCode: "IT",
    priceLevel: 98.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Rome", [1200, 1700, 2200], [800, 1050, 1350]),
  },
  {
    countryCode: "AT",
    priceLevel: 113.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Vienna", [1100, 1500, 1900], [850, 1150, 1450]),
  },
  {
    countryCode: "CZ",
    priceLevel: 79.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Prague", [1000, 1350, 1750], [700, 950, 1200]),
  },
  {
    countryCode: "RO",
    priceLevel: 58.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Bucharest", [500, 700, 900], [350, 500, 650]),
  },
  {
    countryCode: "IE",
    priceLevel: 138.9,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Dublin", [2000, 2600, 3300], [1400, 1800, 2200]),
  },
  {
    countryCode: "BE",
    priceLevel: 111.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Brussels", [1100, 1450, 1850], [850, 1100, 1400]),
  },
  {
    countryCode: "SE",
    priceLevel: 118.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Stockholm", [1400, 1900, 2400], [950, 1250, 1600]),
  },
  {
    countryCode: "DK",
    priceLevel: 143.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Copenhagen", [1600, 2200, 2800], [1150, 1500, 1900]),
  },
  {
    countryCode: "BG",
    priceLevel: 54.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Sofia", [600, 850, 1100], [400, 550, 750]),
  },
  {
    countryCode: "EE",
    priceLevel: 84.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Tallinn", [700, 950, 1250], [500, 650, 850]),
  },
  {
    countryCode: "IS",
    priceLevel: 143.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Reykjavík", [1650, 2100, 2600], [1300, 1650, 2050]),
  },
];

const FX_SOURCE = {
  sourceName: "European Central Bank reference rates",
  sourceUrl:
    "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
  verifiedAt: VERIFIED_AT,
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
];

export const countries = moduleCountries;

export type { RuleSeed } from "./types";

export const rules: RuleSeed[] = moduleRules;
