/** the fields the cost math needs, so seeds and stored documents both fit */
type PriceLevelRow = { countryCode: string; priceLevel: number };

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
