import { describe, expect, it } from "vitest";
import { calculate, selectRule, availableTaxYears } from "./engine";
import { rules, type RuleSeed } from "./data";
import type { HouseholdInput, TaxRuleDoc } from "./types";

// Every (country, employment type) pair must exist for both 2025 and 2024,
// and rule selection must honor the requested year, falling back to the
// latest available year when the requested one is missing.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: "verified",
});

const docs = rules.map(asDoc);

const single60k = (scale = 1): HouseholdInput => ({
  grossAnnual: 60000 * scale,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType: "employee",
});

const COUNTRIES = ["DE", "FR", "ES", "PT", "NL", "PL"];

describe("historical rule data", () => {
  for (const code of COUNTRIES) {
    for (const et of ["employee", "self_employed"] as const) {
      it(`${code} ${et}: rules exist for 2025 and 2024`, () => {
        const years = rules
          .filter((r) => r.countryCode === code && r.employmentType === et && !r.regime)
          .map((r) => r.taxYear)
          .sort();
        expect(years).toEqual([2024, 2025]);
      });
    }
  }

  it("prior-year rules are seeded as draft until verified", () => {
    for (const r of rules.filter((r) => r.taxYear === 2024)) {
      expect(r.status).toBe("draft");
    }
  });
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
  for (const code of COUNTRIES) {
    it(`${code}: both years compute a plausible employee net on 60k`, () => {
      const scale = code === "PL" ? 4.26 : 1;
      const input = single60k(scale);
      const gross = input.grossAnnual;
      const current = calculate(selectRule(docs, code, "employee", 2025)!, input);
      const prior = calculate(selectRule(docs, code, "employee", 2024)!, input);
      for (const r of [current, prior]) {
        expect(r.netAnnual).toBeGreaterThan(gross * 0.4);
        expect(r.netAnnual).toBeLessThan(gross);
      }
      expect(current.netAnnual).not.toBeCloseTo(prior.netAnnual, 0);
    });
  }
});
