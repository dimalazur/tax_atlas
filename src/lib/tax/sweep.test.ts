import { describe, expect, it } from "vitest";
import { countries, exchangeRates, rules, type RuleSeed } from "./data";
import { rateFor } from "./currency";
import { calculate, selectRule } from "./engine";
import {
  SWEEP_GROSS_MAX,
  SWEEP_GROSS_MIN,
  SWEEP_STEP,
  buildSweepSeries,
  sweepGrossValues,
  sweepHouseholdFor,
  type SweepCountry,
  type SweepHousehold,
} from "./sweep";
import { DEFAULT_SNAPSHOT, type HouseholdSnapshot } from "./snapshot";
import type { HouseholdInput, TaxRuleDoc } from "./types";

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-17",
  status: "draft",
});

const allRules = rules.map(asDoc);

const ref = (code: string): SweepCountry => {
  const c = countries.find((x) => x.code === code);
  if (!c) throw new Error(`no country ${code}`);
  return { code: c.code, name: c.name, currency: c.currency, flag: c.flag };
};

const solo: SweepHousehold = {
  employmentType: "employee",
  maritalStatus: "single",
  spouseGrossEUR: 0,
  children: 0,
};

const sweep = (codes: string[], household: SweepHousehold = solo) =>
  buildSweepSeries(codes.map(ref), allRules, exchangeRates, household);

describe("the sampled gross range", () => {
  const xs = sweepGrossValues();

  it("runs from the minimum to the maximum inclusive", () => {
    expect(xs[0]).toBe(SWEEP_GROSS_MIN);
    expect(xs[xs.length - 1]).toBe(SWEEP_GROSS_MAX);
  });

  it("is evenly spaced", () => {
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBe(SWEEP_STEP);
  });
});

describe("building the comparison series", () => {
  it("returns one series per country, in the requested order", () => {
    const series = sweep(["DE", "FR", "ES"]);
    expect(series.map((s) => s.country.code)).toEqual(["DE", "FR", "ES"]);
  });

  it("samples every series at the same gross values", () => {
    const xs = sweepGrossValues();
    for (const s of sweep(["DE", "PL", "IS"])) {
      expect(s.points.map((p) => p.x)).toEqual(xs);
    }
  });

  it("leaves out a country with no rule, without moving the others", () => {
    const series = buildSweepSeries(
      [ref("DE"), { code: "ZZ", name: "Nowhere", currency: "EUR", flag: "🏳️" }, ref("ES")],
      allRules,
      exchangeRates,
      solo,
    );
    expect(series.map((s) => s.country.code)).toEqual(["DE", "ES"]);
    expect(series.map((s) => s.index)).toEqual([0, 2]);
  });

  it("keeps net between zero and gross at every sampled income", () => {
    for (const s of sweep(countries.map((c) => c.code))) {
      for (const p of s.points) {
        expect(p.y).toBeGreaterThan(0);
        // a country whose allowance covers the lowest sample takes nothing at all
        expect(p.y).toBeLessThanOrEqual(p.x);
      }
    }
  });

  it("reports net rising with gross", () => {
    for (const s of sweep(countries.map((c) => c.code))) {
      for (let i = 1; i < s.points.length; i++) {
        expect(s.points[i].y).toBeGreaterThan(s.points[i - 1].y);
      }
    }
  });
});

describe("currency scaling", () => {
  const local = (code: string, grossEUR: number, household: SweepHousehold = solo) => {
    const country = ref(code);
    const factor = rateFor(exchangeRates, country.currency);
    const rule = selectRule(allRules, code, household.employmentType)!;
    const input: HouseholdInput = {
      grossAnnual: grossEUR * factor,
      spouseGrossAnnual: household.spouseGrossEUR * factor,
      maritalStatus: household.maritalStatus,
      children: household.children,
      employmentType: household.employmentType,
    };
    return { factor, netEUR: calculate(rule, input).netAnnual / factor };
  };

  it("converts a non-euro country in and back out again", () => {
    const { factor, netEUR } = local("PL", 50000);
    expect(factor).not.toBe(1);

    const series = sweep(["PL"])[0];
    const point = series.points.find((p) => p.x === 50000)!;
    expect(point.y).toBeCloseTo(netEUR, 6);
  });

  it("reports every country in euros, so they are directly comparable", () => {
    for (const code of ["DE", "PL", "IS", "CZ"]) {
      const series = sweep([code])[0];
      const point = series.points.find((p) => p.x === 100000)!;
      expect(point.y).toBeCloseTo(local(code, 100000).netEUR, 6);
    }
  });
});

describe("the household held fixed", () => {
  it("carries children through to the calculation", () => {
    const none = sweep(["DE"], solo)[0];
    const three = sweep(["DE"], { ...solo, children: 3 })[0];
    expect(three.points.at(-1)!.y).toBeGreaterThan(none.points.at(-1)!.y);
  });

  it("converts the spouse income per country too", () => {
    const household: SweepHousehold = {
      ...solo,
      maritalStatus: "married",
      spouseGrossEUR: 30000,
    };
    const series = sweep(["PL"], household)[0];
    const point = series.points.find((p) => p.x === 50000)!;
    const factor = rateFor(exchangeRates, "PLN");
    const rule = selectRule(allRules, "PL", "employee")!;
    const expected =
      calculate(rule, {
        grossAnnual: 50000 * factor,
        spouseGrossAnnual: 30000 * factor,
        maritalStatus: "married",
        children: 0,
        employmentType: "employee",
      }).netAnnual / factor;
    expect(point.y).toBeCloseTo(expected, 6);
  });

  it("uses the self-employed rules when asked for them", () => {
    const employee = sweep(["DE"], solo)[0];
    const selfEmployed = sweep(["DE"], { ...solo, employmentType: "self_employed" })[0];
    expect(selfEmployed.points.at(-1)!.y).not.toBeCloseTo(employee.points.at(-1)!.y, 2);
  });

  it("uses a special regime when one is chosen, and the general rule when it is not", () => {
    const rule = allRules
      .filter((r) => r.regime && r.employmentType === "employee")
      .sort((a, b) => a.countryCode.localeCompare(b.countryCode))[0];
    const code = rule.countryCode;
    const general = sweep([code], solo)[0];
    const special = sweep([code], { ...solo, regimes: { [code]: rule.regime! } })[0];
    expect(special.points.at(-1)!.y).not.toBeCloseTo(general.points.at(-1)!.y, 2);
  });

  it("falls back to the general rule when the chosen regime does not exist", () => {
    const general = sweep(["DE"], solo)[0];
    const bogus = sweep(["DE"], { ...solo, regimes: { DE: "no_such_regime" } })[0];
    expect(bogus.points).toEqual(general.points);
  });
});

// One definition of what a sweep holds fixed, shared by the comparison chart
// and the pair view — so the curves the pair page draws and the crossings it
// annotates them with can only ever be the same lines.
describe("the household a sweep holds fixed", () => {
  const from = (over: Partial<HouseholdSnapshot> = {}) =>
    sweepHouseholdFor({ ...DEFAULT_SNAPSHOT, ...over }, exchangeRates);

  it("counts a spouse's income only once there is a marriage to count", () => {
    expect(from({ spouseIncome: "30000" }).spouseGrossEUR).toBe(0);
    expect(from({ spouseIncome: "30000", maritalStatus: "married" }).spouseGrossEUR).toBe(30000);
  });

  it("restates a spouse's income in euro, whatever currency it was typed in", () => {
    const zloty = from({ spouseIncome: "30000", maritalStatus: "married", currency: "PLN" });
    expect(zloty.spouseGrossEUR).toBeCloseTo(30000 / rateFor(exchangeRates, "PLN"), 6);
  });

  it("leaves an unstated tax year unstated, so each country falls back to its own latest", () => {
    expect(from().taxYear).toBeUndefined();
    expect(from({ taxYear: "2024" }).taxYear).toBe(2024);
  });

  it("carries the per-country region and regime choices through", () => {
    const chosen = from({ regions: { DE: "CH9" }, regimes: { ES: "beckham" } });
    expect(chosen.regions).toEqual({ DE: "CH9" });
    expect(chosen.regimes).toEqual({ ES: "beckham" });
  });
});
