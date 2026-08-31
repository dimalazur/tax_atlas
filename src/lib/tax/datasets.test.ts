import { describe, expect, it } from "vitest";
import { COST_OF_LIVING_VERIFIED_AT, costOfLiving } from "./costOfLiving";
import { FX_VERIFIED_AT, exchangeRates } from "./exchangeRates";
import { buildSeedDocuments } from "./provenance";
import { RULES_TRANSCRIBED_AT, countries, rules } from "./data";

// Each dataset is checked on its own cycle: the exchange rates daily by a
// machine, the price levels once a publication year, the tax rules whenever a
// country changes its law. A single global stamp made all three look as fresh
// as the freshest, which is the trust bug this split removes.

const seeded = buildSeedDocuments({
  countries,
  rules,
  costOfLiving,
  exchangeRates,
  defaultVerifiedAt: RULES_TRANSCRIBED_AT,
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
    for (const stamp of [FX_VERIFIED_AT, COST_OF_LIVING_VERIFIED_AT, RULES_TRANSCRIBED_AT]) {
      expect(Number.isFinite(Date.parse(stamp)), stamp).toBe(true);
    }
  });
});

describe("seeding an empty database", () => {
  it("leaves each dataset's own date alone rather than restamping it", () => {
    for (const r of seeded.exchangeRates) expect(r.verifiedAt).toBe(FX_VERIFIED_AT);
    for (const c of seeded.costOfLiving) expect(c.verifiedAt).toBe(COST_OF_LIVING_VERIFIED_AT);
  });

  // The fallback is what the next country to land will be seeded under, before
  // anyone has been through it. Every rule shipped today names its own date, so
  // this asserts it against a real seed rule with that date taken off rather
  // than against one found undated — where finding one, as the test below
  // says, would mean something had slipped through.
  it("dates a rule that states no date of its own from the transcription stamp", () => {
    const [doc] = buildSeedDocuments({
      countries,
      rules: [{ ...rules[0], verifiedAt: undefined }],
      costOfLiving,
      exchangeRates,
      defaultVerifiedAt: RULES_TRANSCRIBED_AT,
    }).rules;
    expect(doc.verifiedAt).toBe(RULES_TRANSCRIBED_AT);
  });

  it("has no rule left leaning on that fallback", () => {
    expect(rules.filter((r) => !r.verifiedAt).map((r) => `${r.countryCode} ${r.taxYear}`)).toEqual(
      [],
    );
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
