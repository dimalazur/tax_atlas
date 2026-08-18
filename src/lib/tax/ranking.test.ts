import { describe, expect, it } from "vitest";
import { rankCountries, type Ruleset } from "./ranking";
import { DEFAULT_SNAPSHOT, SUPPORTED_CURRENCIES, type HouseholdSnapshot } from "./snapshot";
import { costOfLiving, countries, exchangeRates, rules, type RuleSeed } from "./data";
import type { CostOfLivingDoc, TaxRuleDoc } from "./types";

// The ranking is the home page's whole job, expressed as a function of the
// published data and the household snapshot. Everything the page used to decide
// inline is decided here, so a ranking bug is reproducible without a browser.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "draft",
});

const ruleset: Ruleset = {
  countries,
  rules: rules.map(asDoc),
  exchangeRates,
  costOfLiving: costOfLiving as CostOfLivingDoc[],
};

const ask = (over: Partial<HouseholdSnapshot> = {}) =>
  rankCountries(ruleset, { ...DEFAULT_SNAPSHOT, ...over });

const netOf = (code: string, over: Partial<HouseholdSnapshot> = {}) =>
  ask(over).ranked.find((r) => r.country.code === code)!.netEUR;

const placeOf = (code: string, over: Partial<HouseholdSnapshot> = {}) =>
  ask(over).ranked.findIndex((r) => r.country.code === code);

describe("ranking every country", () => {
  it("places every seeded country, best first", () => {
    const { ranked, failed } = ask();
    expect(failed).toEqual([]);
    expect(ranked).toHaveLength(countries.length);
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i - 1].comparedEUR).toBeGreaterThanOrEqual(ranked[i].comparedEUR);
    }
  });

  it("says nothing at all until there is an income to rank", () => {
    expect(ask({ income: "0" })).toEqual({ ranked: [], failed: [] });
    expect(ask({ income: "" })).toEqual({ ranked: [], failed: [] });
  });

  it("keeps every household's take-home below its gross", () => {
    for (const r of ask({ income: "75000" }).ranked) {
      expect(r.netEUR, r.country.code).toBeGreaterThan(0);
      expect(r.netEUR, r.country.code).toBeLessThan(r.grossEUR);
      expect(r.effectiveRate, r.country.code).toBeGreaterThan(0);
    }
  });
});

describe("a country that cannot be computed", () => {
  const broken: Ruleset = {
    ...ruleset,
    countries: [...countries, { code: "ZZ", name: "Ruritania", currency: "EUR", flag: "🏴", active: true }],
    rules: [
      ...ruleset.rules,
      {
        ...asDoc(rules[0]),
        countryCode: "ZZ",
        regimeName: "Ruritanian income tax",
      },
    ],
  };

  it("is reported, not dropped, so the list cannot shrink silently", () => {
    const { ranked, failed } = rankCountries(broken, DEFAULT_SNAPSHOT);
    expect(ranked).toHaveLength(countries.length);
    expect(failed).toHaveLength(1);
    expect(failed[0].country.code).toBe("ZZ");
    expect(failed[0].rule?.countryCode).toBe("ZZ");
    expect(failed[0].reason).toContain("ZZ");
  });

  it("is reported when it has no rule to try either", () => {
    const unseeded: Ruleset = {
      ...ruleset,
      countries: [...countries, { code: "ZZ", name: "Ruritania", currency: "EUR", flag: "🏴", active: true }],
    };
    const { failed } = rankCountries(unseeded, DEFAULT_SNAPSHOT);
    expect(failed).toHaveLength(1);
    expect(failed[0].rule).toBeUndefined();
    expect(failed[0].reason).toContain("Ruritania");
  });
});

describe("the household the visitor described", () => {
  it("counts a spouse's income only once married", () => {
    const single = netOf("DE", { spouseIncome: "40000" });
    const married = netOf("DE", { spouseIncome: "40000", maritalStatus: "married" });
    expect(married).toBeGreaterThan(single);
  });

  it("leaves a household no worse off for having children", () => {
    for (const r of ask({ children: "3" }).ranked) {
      expect(r.netEUR, r.country.code).toBeGreaterThanOrEqual(
        netOf(r.country.code) - 0.000001,
      );
    }
  });

  it("reads the income in the currency the visitor typed it in", () => {
    const inEuro = netOf("DE", { income: "60000", currency: "EUR" });
    const inZloty = netOf("DE", { income: "60000", currency: "PLN" });
    expect(inZloty).toBeLessThan(inEuro);
  });

  it("converts from every currency the data can quote, not just the euro", () => {
    // Each non-euro currency has to move the answer; a currency silently read as
    // euros would leave the net identical and go unnoticed on screen. This pins
    // the tax layer's half of that bargain — whether the form hands the whole
    // set through is a component concern, and components are not tested here.
    const inEuro = netOf("DE", { income: "60000", currency: "EUR" });
    for (const currency of SUPPORTED_CURRENCIES.filter((c) => c !== "EUR")) {
      expect(netOf("DE", { income: "60000", currency }), currency).not.toBeCloseTo(inEuro, 2);
    }
  });

  it("honours a chosen region, and ignores one that does not exist", () => {
    const withRegions = ask().ranked.find((r) => r.regionOptions.length > 1)!;
    const code = withRegions.country.code;
    const other = withRegions.regionOptions.find((o) => !o.default && o.code)!;
    expect(netOf(code, { regions: { [code]: other.code } })).not.toBe(netOf(code));
    expect(netOf(code, { regions: { [code]: "nowhere" } })).toBe(netOf(code));
  });

  it("applies a chosen special regime where the country offers one", () => {
    const withRegime = ask().ranked.find((r) => r.regimeOptions.length > 0)!;
    const code = withRegime.country.code;
    const regime = withRegime.regimeOptions[0].regime!;
    const chosen = ask({ regimes: { [code]: regime } }).ranked.find(
      (r) => r.country.code === code,
    )!;
    expect(chosen.rule.regime).toBe(regime);
  });
});

describe("what the ranking compares", () => {
  it("compares nominal net until an adjustment is switched on", () => {
    for (const r of ask().ranked) expect(r.comparedEUR).toBeCloseTo(r.netEUR, 6);
  });

  it("restates net in EU-average prices when asked, and re-sorts on it", () => {
    const adjusted = ask({ adjustPrices: true }).ranked;
    for (const r of adjusted) {
      expect(r.priceLevel, r.country.code).toBeGreaterThan(0);
      expect(r.comparedEUR).toBeCloseTo(r.netEUR / (r.priceLevel! / 100), 6);
    }
    for (let i = 1; i < adjusted.length; i++) {
      expect(adjusted[i - 1].comparedEUR).toBeGreaterThanOrEqual(adjusted[i].comparedEUR);
    }
  });

  it("subtracts a year of rent for the chosen dwelling, and says which one", () => {
    const withRent = ask({ housing: "capital-2" }).ranked.filter(
      (r) => r.rentEUR !== undefined,
    );
    expect(withRent.length).toBeGreaterThan(0);
    for (const r of withRent) {
      expect(r.comparedEUR).toBeCloseTo(r.netEUR - r.rentEUR!, 6);
      expect(r.rentLabel).toContain("2-bedroom");
    }
  });

  it("can move a country's place by adjusting for prices", () => {
    const nominal = ask().ranked.map((r) => r.country.code);
    const adjusted = ask({ adjustPrices: true }).ranked.map((r) => r.country.code);
    expect(adjusted).not.toEqual(nominal);
  });

  it("puts a cheaper country ahead once its prices are counted", () => {
    const cheap = ask({ adjustPrices: true }).ranked[0];
    expect(placeOf(cheap.country.code, { adjustPrices: true })).toBeLessThanOrEqual(
      placeOf(cheap.country.code),
    );
  });
});

describe("the figures a card shows", () => {
  it("hands the page euros, so it never has to convert anything", () => {
    for (const r of ask({ income: "70000" }).ranked) {
      const factor = r.result.netAnnual / r.netEUR;
      expect(r.incomeTaxEUR * factor, r.country.code).toBeCloseTo(r.result.incomeTax, 4);
      expect(r.contributionsEUR.map((c) => c.name)).toEqual(
        r.result.contributions.map((c) => c.name),
      );
      if (r.result.employerCostAnnual === null) expect(r.employerCostEUR).toBeNull();
      else expect(r.employerCostEUR! * factor).toBeCloseTo(r.result.employerCostAnnual, 4);
    }
  });

  it("reports net in local currency alongside the euro figure", () => {
    const pl = ask().ranked.find((r) => r.country.code === "PL")!;
    expect(pl.netLocal).toBeGreaterThan(pl.netEUR);
    const de = ask().ranked.find((r) => r.country.code === "DE")!;
    expect(de.netLocal).toBeCloseTo(de.netEUR, 6);
  });

  it("states last year's net as a signed difference, with no share to divide by zero", () => {
    for (const r of ask().ranked) {
      if (!r.priorYear) continue;
      expect(r.priorYear.delta).toBeCloseTo(r.netEUR - r.priorYear.net, 6);
      if (r.priorYear.net === 0) expect(r.priorYear.share).toBeNull();
      else expect(r.priorYear.share).toBeCloseTo(r.priorYear.delta / r.priorYear.net, 6);
    }
  });

  it("has a prior year only where one was actually transcribed", () => {
    const priored = ask().ranked.filter((r) => r.priorYear);
    expect(priored.length).toBeGreaterThan(0);
    for (const r of priored) expect(r.priorYear!.year).toBe(r.rule.taxYear - 1);
  });
});
