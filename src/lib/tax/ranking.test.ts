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

  // The failure a stale database produces is a TypeError from inside the
  // arithmetic, naming whichever property the calculator reached for first.
  // That names the symptom; the card should name the cause.
  it("names the parameter a stale row is missing, not the property that blew up", () => {
    const stale = structuredClone(asDoc(rules.find((r) => r.countryCode === "DE")!));
    delete (stale.params as Record<string, unknown>).zones;
    const { failed } = rankCountries(
      { ...ruleset, rules: [stale, ...ruleset.rules.filter((r) => r.countryCode !== "DE")] },
      DEFAULT_SNAPSHOT,
    );
    expect(failed).toHaveLength(1);
    expect(failed[0].reason).toContain("zones");
    expect(failed[0].reason).toContain("this build");
  });

  it("is reported when its parameters would have computed anyway", () => {
    const stale = structuredClone(asDoc(rules.find((r) => r.countryCode === "DE")!));
    (stale.params as Record<string, unknown>).abolishedSurcharge = 0.055;
    const { ranked, failed } = rankCountries(
      { ...ruleset, rules: [stale, ...ruleset.rules.filter((r) => r.countryCode !== "DE")] },
      DEFAULT_SNAPSHOT,
    );
    expect(ranked.some((r) => r.country.code === "DE")).toBe(false);
    expect(failed).toHaveLength(1);
    expect(failed[0].reason).toContain("abolishedSurcharge");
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

// Only some countries have had a prior year transcribed, so a ranking for 2024
// is answered by a mixture: six countries' 2024 rules and eleven countries'
// 2025 ones. Falling back is right — history is never fabricated to fill a gap
// — but a mixture that does not say so reads as one year, and a screenshot of
// it would claim numbers nobody has.
describe("a year a country has no rules for", () => {
  const asked = 2024;

  it("says which year answered, whenever it is not the year asked for", () => {
    const ranked = ask({ taxYear: String(asked) }).ranked;
    const fellBack = ranked.filter((r) => r.missingYear !== null);
    expect(fellBack.length).toBeGreaterThan(0);

    for (const r of ranked) {
      if (r.rule.taxYear === asked) expect(r.missingYear, r.country.code).toBeNull();
      else expect(r.missingYear, r.country.code).toBe(asked);
    }
    // and what answered instead is a year that exists, not the one that doesn't
    for (const r of fellBack) expect(r.rule.taxYear, r.country.code).not.toBe(asked);
  });

  it("says nothing where the year asked for is the year that answered", () => {
    for (const r of ask({ taxYear: "2025" }).ranked) {
      expect(r.rule.taxYear, r.country.code).toBe(2025);
      expect(r.missingYear, r.country.code).toBeNull();
    }
  });

  it("says nothing when no year was asked for, since the latest is not a fallback", () => {
    for (const r of ask().ranked) expect(r.missingYear, r.country.code).toBeNull();
  });
});

// The same countries and the same household seen from three sides. What moves
// between the views is which figure the order is taken on — and, in the
// gross-for-net view, where the gross itself comes from.
describe("what the payer parts with", () => {
  it("counts an employer's whole cost, and a client's invoice for a sole trader", () => {
    for (const r of ask().ranked) {
      expect(r.payerCostEUR, r.country.code).toBeCloseTo(r.employerCostEUR!, 6);
      expect(r.payerCostEUR, r.country.code).toBeGreaterThan(r.grossEUR);
    }
    // nobody pays employer contributions on a contractor's invoice, so the
    // invoice is the whole of what the payer parts with
    for (const r of ask({ employmentType: "self_employed" }).ranked) {
      expect(r.employerCostEUR, r.country.code).toBeNull();
      expect(r.payerCostEUR, r.country.code).toBeCloseTo(r.grossEUR, 6);
    }
  });

  it("states the wedge as what the payer spends less what the worker keeps", () => {
    for (const r of ask().ranked) {
      expect(r.wedgeEUR, r.country.code).toBeCloseTo(r.payerCostEUR - r.netEUR, 6);
      expect(r.keptShare, r.country.code).toBeCloseTo(r.netEUR / r.payerCostEUR, 6);
      expect(r.keptShare, r.country.code).toBeGreaterThan(0);
      expect(r.keptShare, r.country.code).toBeLessThan(1);
    }
  });
});

describe("ranking by what an employer spends", () => {
  it("puts the cheapest hire first", () => {
    const { ranked } = ask({ view: "cost" });
    expect(ranked).toHaveLength(countries.length);
    for (let i = 1; i < ranked.length; i++) {
      // to the cent, which is as far as two costs are ever told apart
      expect(Math.round(ranked[i - 1].payerCostEUR * 100)).toBeLessThanOrEqual(
        Math.round(ranked[i].payerCostEUR * 100),
      );
    }
  });

  it("is a different order from the one the employee is shown", () => {
    const cheapest = ask({ view: "cost" }).ranked.map((r) => r.country.code);
    const richest = ask().ranked.map((r) => r.country.code);
    expect(cheapest).not.toEqual(richest);
    expect([...cheapest].sort()).toEqual([...richest].sort());
  });

  // every client pays a contractor the invoice and nothing besides, so the
  // cost is the same everywhere and the order would otherwise be arbitrary
  it("breaks a tie on cost by what the worker keeps of it", () => {
    const { ranked } = ask({ view: "cost", employmentType: "self_employed" });
    for (const r of ranked) expect(r.payerCostEUR).toBeCloseTo(ranked[0].payerCostEUR, 6);
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i - 1].comparedEUR).toBeGreaterThanOrEqual(ranked[i].comparedEUR);
    }
  });

  it("changes nothing about the figures themselves", () => {
    const byNet = ask().ranked.find((r) => r.country.code === "DE")!;
    const byCost = ask({ view: "cost" }).ranked.find((r) => r.country.code === "DE")!;
    expect(byCost.netEUR).toBeCloseTo(byNet.netEUR, 6);
    expect(byCost.payerCostEUR).toBeCloseTo(byNet.payerCostEUR, 6);
  });
});

describe("the figure a view leads with", () => {
  it("names the figure it ranked on, in each view", () => {
    const captions = {
      net: "net / year",
      cost: "employer cost / year",
      gross: "gross needed / year",
    } as const;
    for (const view of ["net", "cost", "gross"] as const) {
      const { ranked } = ask({ view, targetNet: "40000" });
      for (const r of ranked) {
        const where = `${view} ${r.country.code}`;
        expect(r.headline.caption, where).toBe(captions[view]);
        expect(r.headline.amount, where).toBeCloseTo(
          view === "cost" ? r.payerCostEUR : view === "gross" ? r.grossEUR : r.comparedEUR,
          6,
        );
      }
    }
  });

  it("takes the order on that same figure, so the list cannot rank on a hidden one", () => {
    for (const view of ["net", "cost", "gross"] as const) {
      const amounts = ask({ view, targetNet: "40000" }).ranked.map((r) => r.headline.amount);
      const expected = view === "net" ? [...amounts].sort((a, b) => b - a) : [...amounts].sort((a, b) => a - b);
      for (const [i, amount] of amounts.entries()) {
        expect(Math.round(amount * 100), `${view} #${i}`).toBe(Math.round(expected[i] * 100));
      }
    }
  });

  it("calls the cost of a contractor an invoice rather than an employer's cost", () => {
    for (const r of ask({ view: "cost", employmentType: "self_employed" }).ranked) {
      expect(r.headline.caption, r.country.code).toBe("invoice total / year");
    }
  });

  it("says what the take-home figure has been adjusted for", () => {
    expect(ask({ adjustPrices: true }).ranked[0].headline.caption).toBe("net, EU-average prices");
    expect(ask({ housing: "capital-2" }).ranked[0].headline.caption).toBe("after rent / year");
  });
});

describe("solving for the gross a wanted net costs", () => {
  const wanted = (over: Partial<HouseholdSnapshot> = {}) =>
    ask({ view: "gross", targetNet: "40000", ...over });

  it("gives every country the gross that lands on the target", () => {
    const { ranked, failed } = wanted();
    expect(failed).toEqual([]);
    expect(ranked).toHaveLength(countries.length);
    for (const r of ranked) {
      expect(r.netEUR, r.country.code).toBeCloseTo(40000, 2);
      expect(r.grossEUR, r.country.code).toBeGreaterThan(40000);
    }
  });

  it("asks the country where that net is cheapest to reach first", () => {
    const { ranked } = wanted();
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i - 1].grossEUR).toBeLessThanOrEqual(ranked[i].grossEUR);
    }
  });

  it("reports every other figure at the gross it found, not at the one nobody typed", () => {
    for (const r of wanted({ income: "999999" }).ranked) {
      const where = r.country.code;
      expect(r.grossEUR, where).toBeLessThan(200000);
      expect(r.effectiveRate, where).toBeCloseTo(1 - r.netEUR / r.grossEUR, 6);
      if (r.employerCostEUR !== null) expect(r.employerCostEUR, where).toBeGreaterThan(r.grossEUR);
    }
  });

  it("ignores the gross the visitor last typed, since the target is the question", () => {
    const low = wanted({ income: "10000" }).ranked.map((r) => Math.round(r.grossEUR));
    const high = wanted({ income: "150000" }).ranked.map((r) => Math.round(r.grossEUR));
    expect(low).toEqual(high);
  });

  // What a contractor pricing a rate is actually asking: to be left with what a
  // salary would leave, what must the invoice say? Only holding the net equal
  // makes the two routes comparable, which is why it is answered here.
  it("states what the same net costs the other way round", () => {
    for (const r of wanted().ranked) {
      const where = r.country.code;
      expect(r.otherWay, where).not.toBeNull();
      expect(r.otherWay!.employmentType, where).toBe("self_employed");
      expect(r.otherWay!.grossEUR, where).toBeGreaterThan(40000);
      // a client owes nothing on top of an invoice, so the two are equal there
      expect(r.otherWay!.payerCostEUR, where).toBeCloseTo(r.otherWay!.grossEUR, 6);
    }
  });

  it("looks the other way for a sole trader too, and counts the employer's own cost", () => {
    for (const r of wanted({ employmentType: "self_employed" }).ranked) {
      const where = r.country.code;
      expect(r.otherWay!.employmentType, where).toBe("employee");
      expect(r.otherWay!.payerCostEUR, where).toBeGreaterThan(r.otherWay!.grossEUR);
    }
  });

  it("swaps the two routes over when the visitor swaps employment type", () => {
    const asEmployee = wanted().ranked.find((r) => r.country.code === "DE")!;
    const asTrader = wanted({ employmentType: "self_employed" }).ranked.find(
      (r) => r.country.code === "DE",
    )!;
    // the same two numbers, read from either side
    expect(asEmployee.otherWay!.grossEUR).toBeCloseTo(asTrader.grossEUR, 4);
    expect(asTrader.otherWay!.payerCostEUR).toBeCloseTo(asEmployee.payerCostEUR, 4);
  });

  it("asks the question only where the net is the thing held fixed", () => {
    for (const r of ask().ranked) expect(r.otherWay, r.country.code).toBeNull();
    for (const r of ask({ view: "cost" }).ranked) expect(r.otherWay, r.country.code).toBeNull();
  });

  it("says nothing at all until there is a target to solve for", () => {
    expect(ask({ view: "gross", targetNet: "0" })).toEqual({ ranked: [], failed: [] });
    expect(ask({ view: "gross", targetNet: "" })).toEqual({ ranked: [], failed: [] });
  });

  it("names the country it cannot reach rather than dropping it from the list", () => {
    const { ranked, failed } = ask({
      view: "gross",
      targetNet: "40000",
      maritalStatus: "married",
      spouseIncome: "400000",
    });
    // the spouse alone already nets more than the target everywhere, so no
    // gross of the visitor's own can land on it
    expect(ranked).toEqual([]);
    expect(failed).toHaveLength(countries.length);
    for (const f of failed) expect(f.reason).toContain("net");
  });
});
