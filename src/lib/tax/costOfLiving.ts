import type { CostOfLivingSeed } from "./types";

/**
 * The day the price levels and rents below were last checked against their
 * sources. Prices move on an annual publication cycle, not a daily one, so this
 * date is deliberately separate from the exchange rates': one going stale says
 * nothing about the other.
 */
export const COST_OF_LIVING_VERIFIED_AT = "2026-08-30";

const PRICE_LEVEL_SOURCE = {
  sourceName: "Eurostat — comparative price levels of final consumption (EU27 = 100)",
  sourceUrl: "https://ec.europa.eu/eurostat/databrowser/view/prc_ppp_ind/",
  referenceYear: 2024,
  verifiedAt: COST_OF_LIVING_VERIFIED_AT,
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

/** price levels are the published Eurostat 2024 table, transcribed whole */
export const costOfLiving = [
  {
    countryCode: "DE",
    priceLevel: 108.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Berlin", [1250, 1750, 2300], [900, 1250, 1600]),
  },
  {
    countryCode: "FR",
    priceLevel: 111.2,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Paris", [1350, 2000, 2700], [800, 1100, 1400]),
  },
  {
    countryCode: "ES",
    priceLevel: 90.9,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Madrid", [1250, 1750, 2300], [850, 1150, 1450]),
  },
  {
    countryCode: "PT",
    priceLevel: 87.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Lisbon", [1300, 1850, 2400], [850, 1150, 1450]),
  },
  {
    countryCode: "NL",
    priceLevel: 116.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Amsterdam", [1900, 2600, 3300], [1250, 1650, 2050]),
  },
  {
    countryCode: "PL",
    priceLevel: 72.2,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Warsaw", [900, 1250, 1650], [650, 900, 1150]),
  },
  {
    countryCode: "IT",
    priceLevel: 97.5,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Rome", [1200, 1700, 2200], [800, 1050, 1350]),
  },
  {
    countryCode: "AT",
    priceLevel: 112.8,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Vienna", [1100, 1500, 1900], [850, 1150, 1450]),
  },
  {
    countryCode: "CZ",
    priceLevel: 88.4,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Prague", [1000, 1350, 1750], [700, 950, 1200]),
  },
  {
    countryCode: "RO",
    priceLevel: 63.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Bucharest", [500, 700, 900], [350, 500, 650]),
  },
  {
    countryCode: "IE",
    priceLevel: 138.1,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Dublin", [2000, 2600, 3300], [1400, 1800, 2200]),
  },
  {
    countryCode: "BE",
    priceLevel: 116.5,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Brussels", [1100, 1450, 1850], [850, 1100, 1400]),
  },
  {
    countryCode: "SE",
    priceLevel: 115.1,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Stockholm", [1400, 1900, 2400], [950, 1250, 1600]),
  },
  {
    countryCode: "DK",
    priceLevel: 143.1,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Copenhagen", [1600, 2200, 2800], [1150, 1500, 1900]),
  },
  {
    countryCode: "BG",
    priceLevel: 59.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Sofia", [600, 850, 1100], [400, 550, 750]),
  },
  {
    countryCode: "EE",
    priceLevel: 100.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Tallinn", [700, 950, 1250], [500, 650, 850]),
  },
  {
    countryCode: "IS",
    priceLevel: 161.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Reykjavík", [1650, 2100, 2600], [1300, 1650, 2050]),
  },
  {
    countryCode: "LT",
    priceLevel: 81.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Vilnius", [750, 1000, 1300], [520, 700, 900]),
  },
  {
    countryCode: "LV",
    priceLevel: 81.8,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Riga", [600, 820, 1050], [430, 580, 750]),
  },
  {
    countryCode: "SK",
    priceLevel: 84.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Bratislava", [700, 950, 1250], [500, 680, 880]),
  },
  {
    countryCode: "SI",
    priceLevel: 90.2,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Ljubljana", [750, 1000, 1300], [550, 720, 920]),
  },
  {
    countryCode: "HR",
    priceLevel: 76.3,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Zagreb", [550, 750, 980], [400, 540, 700]),
  },
  {
    countryCode: "HU",
    priceLevel: 73.5,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Budapest", [600, 800, 1050], [400, 540, 700]),
  },
  {
    countryCode: "GR",
    priceLevel: 86.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Athens", [500, 700, 900], [380, 520, 680]),
  },
  {
    countryCode: "FI",
    priceLevel: 123.5,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Helsinki", [900, 1250, 1600], [700, 950, 1200]),
  },
  {
    countryCode: "CY",
    priceLevel: 92.8,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Nicosia", [700, 950, 1200], [550, 750, 950]),
  },
  {
    countryCode: "MT",
    priceLevel: 91.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Valletta", [850, 1150, 1450], [700, 950, 1200]),
  },
  {
    countryCode: "LU",
    priceLevel: 132.8,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Luxembourg City", [1400, 1900, 2400], [1100, 1500, 1900]),
  },
  {
    countryCode: "GB",
    priceLevel: 124.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("London", [2400, 3100, 3900], [1150, 1500, 1900]),
  },
  {
    countryCode: "NO",
    priceLevel: 124.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Oslo", [1450, 1900, 2400], [1100, 1450, 1800]),
  },
  {
    countryCode: "CH",
    priceLevel: 174.4,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Zurich", [2000, 2700, 3400], [1500, 1950, 2450]),
  },
] satisfies CostOfLivingSeed[];
