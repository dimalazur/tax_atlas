import { describe, expect, it } from "vitest";
import { HOUSING_CHOICES, annualRent, netAfterHousing, parseHousing } from "./cost";
import { costOfLiving, countries } from "./data";

// Housing is opt-in: with no dwelling chosen nothing is subtracted. When one is
// chosen, the rent comes from published market estimates per country, and a
// country without an estimate is reported as missing rather than treated as free.

const COUNTRIES = countries.map((c) => c.code);

describe("rent data", () => {
  it("covers every country, in both locations and all dwelling sizes", () => {
    for (const code of COUNTRIES) {
      const row = costOfLiving.find((c) => c.countryCode === code)!;
      expect(row.rents).toBeDefined();
      for (const location of ["capital", "national"] as const) {
        for (const bedrooms of [1, 2, 3] as const) {
          expect(row.rents[location][bedrooms]).toBeGreaterThan(0);
        }
      }
    }
  });

  it("names the city the capital figure is for", () => {
    for (const code of COUNTRIES) {
      const row = costOfLiving.find((c) => c.countryCode === code)!;
      expect(row.rents.capitalName.length).toBeGreaterThan(0);
    }
  });

  it("carries its own source, separate from the price level", () => {
    for (const row of costOfLiving) {
      expect(row.rents.sourceName.length).toBeGreaterThan(0);
      expect(row.rents.sourceUrl).toMatch(/^https?:\/\//);
    }
  });

  it("never prices a bigger flat below a smaller one", () => {
    for (const row of costOfLiving) {
      for (const location of ["capital", "national"] as const) {
        expect(row.rents[location][2]).toBeGreaterThanOrEqual(row.rents[location][1]);
        expect(row.rents[location][3]).toBeGreaterThanOrEqual(row.rents[location][2]);
      }
    }
  });

  it("never prices the capital below the national average", () => {
    for (const row of costOfLiving) {
      for (const bedrooms of [1, 2, 3] as const) {
        expect(row.rents.capital[bedrooms]).toBeGreaterThanOrEqual(
          row.rents.national[bedrooms],
        );
      }
    }
  });
});

describe("annualRent", () => {
  it("is twelve months of the chosen dwelling", () => {
    const row = costOfLiving.find((c) => c.countryCode === "NL")!;
    expect(annualRent(costOfLiving, "NL", { location: "capital", bedrooms: 2 })).toBe(
      row.rents.capital[2] * 12,
    );
  });

  it("is undefined when no dwelling is chosen", () => {
    expect(annualRent(costOfLiving, "NL", undefined)).toBeUndefined();
  });

  it("is undefined for a country with no rent data", () => {
    expect(annualRent(costOfLiving, "XX", { location: "capital", bedrooms: 1 })).toBeUndefined();
  });
});

describe("netAfterHousing", () => {
  it("leaves net untouched when no dwelling is chosen", () => {
    expect(netAfterHousing(50000, costOfLiving, "DE", undefined)).toBe(50000);
  });

  it("subtracts a year of rent", () => {
    const rent = annualRent(costOfLiving, "DE", { location: "capital", bedrooms: 1 })!;
    expect(netAfterHousing(50000, costOfLiving, "DE", { location: "capital", bedrooms: 1 })).toBe(
      50000 - rent,
    );
  });

  it("leaves net untouched rather than assuming free housing when data is missing", () => {
    expect(netAfterHousing(50000, costOfLiving, "XX", { location: "capital", bedrooms: 1 })).toBe(
      50000,
    );
  });

  it("can reverse a ranking when rent eats the salary advantage", () => {
    const nl = netAfterHousing(45000, costOfLiving, "NL", { location: "capital", bedrooms: 2 });
    const pt = netAfterHousing(40000, costOfLiving, "PT", { location: "capital", bedrooms: 2 });
    expect(pt).toBeGreaterThan(nl);
  });
});

describe("the housing choice as a URL value", () => {
  it("round-trips every offered choice", () => {
    for (const choice of HOUSING_CHOICES) {
      expect(parseHousing(choice.value)).toEqual(choice.housing);
    }
  });

  it("rejects anything else", () => {
    for (const bad of ["", "capital", "capital-9", "moon-1", "national-0"]) {
      expect(parseHousing(bad)).toBeUndefined();
    }
  });
});
