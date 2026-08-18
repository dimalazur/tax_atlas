import { describe, expect, it } from "vitest";
import { countries, exchangeRates } from "./data";
import { fromEUR, rateFor, toEUR } from "./currency";
import { SUPPORTED_CURRENCIES } from "./snapshot";

// Every country states its own currency. The comparison is euro-denominated, so
// a country without a seeded rate would be compared as if a thousand koruna were
// a thousand euro — these tests are what stops a country shipping that way.

describe("rateFor", () => {
  it("gives the euro itself a rate of one", () => {
    expect(rateFor(exchangeRates, "EUR")).toBe(1);
  });

  it("has a rate for every currency a seeded country uses", () => {
    for (const country of countries) {
      expect(rateFor(exchangeRates, country.currency), country.currency).toBeGreaterThan(0);
    }
  });

  it("treats an unknown currency as the euro rather than inventing a rate", () => {
    expect(rateFor(exchangeRates, "XYZ")).toBe(1);
  });
});

describe("toEUR and fromEUR", () => {
  it("leave euro amounts alone", () => {
    expect(toEUR(60000, "EUR", exchangeRates)).toBe(60000);
    expect(fromEUR(60000, "EUR", exchangeRates)).toBe(60000);
  });

  it("round-trip", () => {
    for (const country of countries) {
      const local = fromEUR(60000, country.currency, exchangeRates);
      expect(toEUR(local, country.currency, exchangeRates)).toBeCloseTo(60000, 6);
    }
  });

  it("makes a weaker currency give more units per euro", () => {
    expect(fromEUR(1000, "PLN", exchangeRates)).toBeGreaterThan(1000);
  });
});

describe("the URL scheme", () => {
  it("accepts every currency a seeded country uses", () => {
    for (const country of countries) {
      expect(SUPPORTED_CURRENCIES, country.code).toContain(country.currency);
    }
  });
});

describe("the seeded rate table", () => {
  it("quotes every rate against the euro", () => {
    for (const fx of exchangeRates) expect(fx.base).toBe("EUR");
  });

  it("carries provenance like every other seeded number", () => {
    for (const fx of exchangeRates) {
      expect(fx.sourceName.length).toBeGreaterThan(0);
      expect(fx.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it("has no rate for a currency no country uses", () => {
    const used = new Set(countries.map((c) => c.currency));
    for (const fx of exchangeRates) expect(used.has(fx.quote), fx.quote).toBe(true);
  });
});
