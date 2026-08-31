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

describe("Eurostat 2024 vintage", () => {
  // The comparative price levels of final consumption expenditure of
  // households (prc_ppp_ind, PLI_EU27_2020, E011), 2024 — one table, one
  // year, transcribed whole so no country's adjustment can quietly age
  // ahead of or behind its neighbours'.
  const published: Record<string, number> = {
    AT: 112.8,
    BE: 116.5,
    BG: 59.7,
    CH: 174.4,
    CY: 92.8,
    CZ: 88.4,
    DE: 108.6,
    DK: 143.1,
    EE: 100.0,
    ES: 90.9,
    FI: 123.5,
    FR: 111.2,
    GB: 124.7,
    GR: 86.0,
    HR: 76.3,
    HU: 73.5,
    IE: 138.1,
    IS: 161.7,
    IT: 97.5,
    LT: 81.6,
    LU: 132.8,
    LV: 81.8,
    MT: 91.6,
    NL: 116.0,
    NO: 124.0,
    PL: 72.2,
    PT: 87.0,
    RO: 63.7,
    SE: 115.1,
    SI: 90.2,
    SK: 84.7,
  };

  it("every price level is the published 2024 figure", () => {
    for (const d of docs) {
      expect(d.priceLevel, d.countryCode).toBe(published[d.countryCode]);
    }
  });

  it("the transcription covers exactly the ranked countries", () => {
    expect(Object.keys(published).sort()).toEqual([...COUNTRIES].sort());
  });
});
