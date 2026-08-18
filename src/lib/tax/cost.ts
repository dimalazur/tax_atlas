import type { Housing, RentTable } from "./types";

/** the fields the cost math needs, so seeds and stored documents both fit */
type PriceLevelRow = { countryCode: string; priceLevel: number };

type RentRow = { countryCode: string; rents?: RentTable };

/** the dwellings a visitor can pick, and how each is written in the URL */
export const HOUSING_CHOICES: { value: string; label: string; housing: Housing }[] = [
  { value: "capital-1", label: "1-bedroom, capital", housing: { location: "capital", bedrooms: 1 } },
  { value: "capital-2", label: "2-bedroom, capital", housing: { location: "capital", bedrooms: 2 } },
  { value: "capital-3", label: "3-bedroom, capital", housing: { location: "capital", bedrooms: 3 } },
  {
    value: "national-1",
    label: "1-bedroom, national average",
    housing: { location: "national", bedrooms: 1 },
  },
  {
    value: "national-2",
    label: "2-bedroom, national average",
    housing: { location: "national", bedrooms: 2 },
  },
  {
    value: "national-3",
    label: "3-bedroom, national average",
    housing: { location: "national", bedrooms: 3 },
  },
];

export function parseHousing(value: string): Housing | undefined {
  return HOUSING_CHOICES.find((c) => c.value === value)?.housing;
}

/** a year of rent for the chosen dwelling, or undefined when it cannot be priced */
export function annualRent(
  docs: RentRow[],
  countryCode: string,
  housing: Housing | undefined,
): number | undefined {
  if (!housing) return undefined;
  const rents = docs.find((d) => d.countryCode === countryCode)?.rents;
  const monthly = rents?.[housing.location]?.[housing.bedrooms];
  return monthly === undefined ? undefined : monthly * 12;
}

/**
 * Net income with a year of rent taken off. A country with no rent estimate
 * keeps its nominal net — saying nothing is better than implying free housing.
 */
export function netAfterHousing(
  netEUR: number,
  docs: RentRow[],
  countryCode: string,
  housing: Housing | undefined,
): number {
  return netEUR - (annualRent(docs, countryCode, housing) ?? 0);
}

export function priceLevelOf(
  docs: PriceLevelRow[],
  countryCode: string,
): number | undefined {
  return docs.find((d) => d.countryCode === countryCode)?.priceLevel;
}

/**
 * Restates nominal income in EU-average prices: at a price level of 100 the
 * figure is unchanged, below it buys more, above it buys less. An unknown
 * price level leaves the nominal figure alone rather than guessing.
 */
export function adjustForPrices(amount: number, priceLevel: number | undefined): number {
  if (!priceLevel || priceLevel <= 0) return amount;
  return (amount * 100) / priceLevel;
}
