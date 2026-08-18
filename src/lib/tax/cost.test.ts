import { describe, expect, it } from "vitest";
import { adjustForPrices, priceLevelOf } from "./cost";
import { costOfLiving, countries } from "./data";

// Purchasing power is a display-layer restatement of net income: nominal euros
// divided by a published price level. The engine stays price-unaware; this
// module is the only place the two meet.

const docs = costOfLiving;

const COUNTRIES = countries.map((c) => c.code);

describe("price level data", () => {
  it("covers every country the calculator ranks", () => {
    expect(docs.map((d) => d.countryCode).sort()).toEqual([...COUNTRIES].sort());
  });

  it("carries provenance and a reference year for each row", () => {
    for (const d of docs) {
      expect(d.priceLevel).toBeGreaterThan(0);
      expect(d.referenceYear).toBeGreaterThanOrEqual(2023);
      expect(d.sourceUrl).toMatch(/^https?:\/\//);
      expect(d.sourceName.length).toBeGreaterThan(0);
    }
  });

  it("is indexed to the EU average, so cheap and dear countries fall either side of 100", () => {
    expect(priceLevelOf(docs, "PL")).toBeLessThan(100);
    expect(priceLevelOf(docs, "NL")).toBeGreaterThan(100);
  });
});

describe("adjustForPrices", () => {
  it("leaves income untouched at the EU average", () => {
    expect(adjustForPrices(60000, 100)).toBeCloseTo(60000, 6);
  });

  it("raises income where prices are below average and lowers it above", () => {
    expect(adjustForPrices(60000, 60)).toBeCloseTo(100000, 6);
    expect(adjustForPrices(60000, 120)).toBeCloseTo(50000, 6);
  });

  it("returns the nominal figure when the price level is unknown", () => {
    expect(adjustForPrices(60000, undefined)).toBe(60000);
  });

  it("can reverse a nominal ranking", () => {
    const nl = { net: 45000, level: priceLevelOf(docs, "NL")! };
    const pl = { net: 38000, level: priceLevelOf(docs, "PL")! };
    expect(nl.net).toBeGreaterThan(pl.net);
    expect(adjustForPrices(pl.net, pl.level)).toBeGreaterThan(adjustForPrices(nl.net, nl.level));
  });
});

describe("priceLevelOf", () => {
  it("finds a country's level", () => {
    expect(priceLevelOf(docs, "DE")).toBe(docs.find((d) => d.countryCode === "DE")!.priceLevel);
  });

  it("is undefined for a country with no data", () => {
    expect(priceLevelOf(docs, "XX")).toBeUndefined();
  });
});
