import { describe, expect, it } from "vitest";
import { COST_OF_LIVING_VERIFIED_AT, costOfLiving } from "./costOfLiving";
import { FX_VERIFIED_AT, exchangeRates } from "./exchangeRates";
import { buildSeedDocuments } from "./provenance";
import { VERIFIED_AT, countries, rules } from "./data";

// Each dataset is checked on its own cycle: the exchange rates daily by a
// machine, the price levels once a publication year, the tax rules whenever a
// country changes its law. A single global stamp made all three look as fresh
// as the freshest, which is the trust bug this split removes.

const seeded = buildSeedDocuments({
  countries,
  rules,
  costOfLiving,
  exchangeRates,
  verifiedAt: VERIFIED_AT,
});

describe("each dataset dates itself", () => {
  it("stamps every exchange rate with the day the feed was read", () => {
    expect(exchangeRates.length).toBeGreaterThan(0);
    for (const r of exchangeRates) expect(r.verifiedAt, r.quote).toBe(FX_VERIFIED_AT);
  });

  it("stamps every price level with the day the table was checked", () => {
    expect(costOfLiving.length).toBeGreaterThan(0);
    for (const c of costOfLiving) {
      expect(c.verifiedAt, c.countryCode).toBe(COST_OF_LIVING_VERIFIED_AT);
    }
  });

  it("reads as a date, so staleness can be measured against it", () => {
    for (const stamp of [FX_VERIFIED_AT, COST_OF_LIVING_VERIFIED_AT, VERIFIED_AT]) {
      expect(Number.isFinite(Date.parse(stamp)), stamp).toBe(true);
    }
  });
});

describe("seeding an empty database", () => {
  it("leaves each dataset's own date alone rather than restamping it", () => {
    for (const r of seeded.exchangeRates) expect(r.verifiedAt).toBe(FX_VERIFIED_AT);
    for (const c of seeded.costOfLiving) expect(c.verifiedAt).toBe(COST_OF_LIVING_VERIFIED_AT);
  });

  it("dates the rules from the rule stamp, which is the only one it is given", () => {
    for (const r of seeded.rules) expect(r.verifiedAt, r.countryCode).toBe(VERIFIED_AT);
  });

  it("still seeds every country, rule and row that was handed to it", () => {
    expect(seeded.countries).toHaveLength(countries.length);
    expect(seeded.rules).toHaveLength(rules.length);
    expect(seeded.costOfLiving).toHaveLength(costOfLiving.length);
    expect(seeded.exchangeRates).toHaveLength(exchangeRates.length);
  });
});

describe("the datasets a country needs", () => {
  it("gives every non-euro country a rate to convert with", () => {
    for (const country of countries) {
      if (country.currency === "EUR") continue;
      expect(
        exchangeRates.some((r) => r.quote === country.currency),
        country.code,
      ).toBe(true);
    }
  });

  it("names a source and a capital for every price level it publishes", () => {
    for (const c of costOfLiving) {
      expect(c.sourceUrl.length, c.countryCode).toBeGreaterThan(0);
      expect(c.priceLevel, c.countryCode).toBeGreaterThan(0);
      expect(c.rents.capitalName.length, c.countryCode).toBeGreaterThan(0);
    }
  });
});
