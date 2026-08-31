import { describe, expect, it } from "vitest";
import { calculate, selectRule, availableTaxYears } from "./engine";
import { rules, type RuleSeed } from "./data";
import { countries } from "./countries";
import { exchangeRates } from "./exchangeRates";
import { PRIOR_TAX_YEAR } from "./countries/history";
import type { HouseholdInput, TaxRuleDoc } from "./types";

// Every country the product lists must exist for both 2025 and 2024 — not a
// chosen few, since a country with no prior year is one whose page silently
// answers with another year. Rule selection must honor the year asked for, and
// fall back to the latest available when it cannot.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: "verified",
});

const docs = rules.map(asDoc);

/** sixty thousand euros, carried into each country's own currency */
const REFERENCE_GROSS_EUR = 60000;

const rateFor = (currency: string) =>
  currency === "EUR" ? 1 : exchangeRates.find((r) => r.quote === currency)!.rate;

const EMPLOYMENT_TYPES = ["employee", "self_employed"] as const;

const single60k = (
  currency: string,
  employmentType: (typeof EMPLOYMENT_TYPES)[number],
): HouseholdInput => ({
  grossAnnual: REFERENCE_GROSS_EUR * rateFor(currency),
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType,
});

const generalRule = (countryCode: string, taxYear: number) =>
  rules.find((r) => r.countryCode === countryCode && r.taxYear === taxYear && !r.regime)!;

describe("historical rule data", () => {
  for (const country of countries) {
    for (const et of EMPLOYMENT_TYPES) {
      it(`${country.code} ${et}: rules exist for 2025 and 2024`, () => {
        const years = rules
          .filter((r) => r.countryCode === country.code && r.employmentType === et && !r.regime)
          .map((r) => r.taxYear)
          .sort();
        expect(years).toEqual([PRIOR_TAX_YEAR, 2025]);
      });
    }
  }

  // A prior year starts life a draft — transcribed from a table, its arithmetic
  // run against nothing. It stops being one only when somebody checks it, and
  // then it must say when: a verified year with no date of its own would
  // inherit the seed run's, which is a claim about the database rather than
  // about the check.
  it("leaves a prior year a draft until it is checked, and dates it when it is", () => {
    for (const r of rules.filter((r) => r.taxYear === PRIOR_TAX_YEAR)) {
      const where = `${r.countryCode} ${r.employmentType}`;
      if (r.status === "verified") {
        expect(Number.isFinite(Date.parse(r.verifiedAt ?? "")), where).toBe(true);
      } else {
        expect(r.status, where).toBe("draft");
      }
    }
  });

  // A prior year that is the current year under a different label is worse than
  // no prior year at all: the page would date a figure to 2024 that nobody
  // transcribed from a 2024 table. Inequality is the whole of the check — a year
  // may legitimately differ in shape as well as in numbers, as the Netherlands
  // did when box 1 went from two brackets to three.
  for (const country of countries) {
    it(`${country.code}: the 2024 table is not a copy of the 2025 one`, () => {
      expect(generalRule(country.code, PRIOR_TAX_YEAR).params).not.toEqual(
        generalRule(country.code, 2025).params,
      );
    });
  }
});

describe("selectRule", () => {
  it("returns the requested year when present", () => {
    expect(selectRule(docs, "DE", "employee", 2024)?.taxYear).toBe(2024);
    expect(selectRule(docs, "DE", "employee", 2025)?.taxYear).toBe(2025);
    expect(selectRule(docs, "PL", "self_employed", 2024)?.taxYear).toBe(2024);
  });

  it("falls back to the latest year when the requested one is missing", () => {
    expect(selectRule(docs, "FR", "employee", 2019)?.taxYear).toBe(2025);
  });

  it("defaults to the latest year when no year is given", () => {
    expect(selectRule(docs, "NL", "employee")?.taxYear).toBe(2025);
  });

  it("returns undefined for an unknown country", () => {
    expect(selectRule(docs, "XX", "employee")).toBeUndefined();
  });
});

describe("availableTaxYears", () => {
  it("lists years newest first", () => {
    expect(availableTaxYears(docs)).toEqual([2025, 2024]);
  });
});

describe("year-over-year sanity", () => {
  for (const country of countries) {
    for (const et of EMPLOYMENT_TYPES) {
      it(`${country.code} ${et}: both years compute a plausible net on 60k`, () => {
        const input = single60k(country.currency, et);
        for (const year of [2025, PRIOR_TAX_YEAR]) {
          const result = calculate(selectRule(docs, country.code, et, year)!, input);
          expect(result.netAnnual).toBeGreaterThan(input.grossAnnual * 0.4);
          expect(result.netAnnual).toBeLessThan(input.grossAnnual);
        }
      });
    }
  }
});
