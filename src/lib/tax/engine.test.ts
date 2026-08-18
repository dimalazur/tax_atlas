import { describe, expect, it } from "vitest";
import { calculate, marginalRate } from "./engine";
import { countries, exchangeRates, rules, type RuleSeed } from "./data";
import { rateFor } from "./currency";
import type { HouseholdInput, TaxRuleDoc } from "./types";

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-17",
  status: "draft",
});

const single = (grossAnnual: number, employmentType: TaxRuleDoc["employmentType"]): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType,
});

// rules are written in local currency — scale test incomes so they are comparable
const scale = (code: string) =>
  rateFor(exchangeRates, countries.find((c) => c.code === code)?.currency ?? "EUR");

describe("engine sanity", () => {
  for (const rule of rules) {
    const doc = asDoc(rule);
    const k = scale(rule.countryCode);

    describe(`${rule.countryCode} ${rule.employmentType}`, () => {
      it("net is positive and below gross", () => {
        for (const gross of [20000, 60000, 150000]) {
          const r = calculate(doc, single(gross * k, rule.employmentType));
          expect(r.netAnnual).toBeGreaterThan(0);
          expect(r.netAnnual).toBeLessThan(gross * k);
        }
      });

      it("net grows with gross", () => {
        let prev = -Infinity;
        for (const gross of [15000, 30000, 45000, 60000, 90000, 120000, 200000]) {
          const r = calculate(doc, single(gross * k, rule.employmentType));
          expect(r.netAnnual).toBeGreaterThan(prev);
          prev = r.netAnnual;
        }
      });

      it("tax and contributions are non-negative", () => {
        const r = calculate(doc, single(60000 * k, rule.employmentType));
        expect(r.incomeTax).toBeGreaterThanOrEqual(0);
        for (const c of r.contributions) {
          expect(c.amount).toBeGreaterThanOrEqual(0);
        }
      });

      it("marginal rate is between 0 and 70%", () => {
        for (const gross of [30000, 60000, 120000]) {
          const m = marginalRate(doc, single(gross * k, rule.employmentType), 1000 * k);
          expect(m).toBeGreaterThanOrEqual(0);
          expect(m).toBeLessThan(0.7);
        }
      });

      it("employer cost present for employees, absent for self-employed", () => {
        const r = calculate(doc, single(60000 * k, rule.employmentType));
        if (rule.employmentType === "employee") {
          expect(r.employerCostAnnual).toBeGreaterThan(60000 * k);
        } else {
          expect(r.employerCostAnnual).toBeNull();
        }
      });
    });
  }
});

describe("household mechanisms", () => {
  const employeeRule = (code: string) =>
    asDoc(
      rules.find(
        (r) => r.countryCode === code && r.employmentType === "employee" && !r.regime,
      )!,
    );

  it.each(["DE", "FR", "PL", "PT"])(
    "%s: married single-earner household pays less tax than a single person on the same income",
    (code) => {
      const k = scale(code);
      const doc = employeeRule(code);
      const singleR = calculate(doc, single(80000 * k, "employee"));
      const marriedR = calculate(doc, {
        grossAnnual: 80000 * k,
        spouseGrossAnnual: 0,
        maritalStatus: "married",
        children: 0,
        employmentType: "employee",
      });
      expect(marriedR.incomeTax).toBeLessThan(singleR.incomeTax);
    },
  );

  it.each(["IT", "AT", "CZ", "RO"])(
    "%s: assessment is individual — a single-earner couple is taxed like one single person",
    (code) => {
      const k = scale(code);
      const doc = employeeRule(code);
      const singleR = calculate(doc, single(80000 * k, "employee"));
      const marriedR = calculate(doc, {
        grossAnnual: 80000 * k,
        spouseGrossAnnual: 0,
        maritalStatus: "married",
        children: 0,
        employmentType: "employee",
      });
      expect(marriedR.incomeTax).toBeCloseTo(singleR.incomeTax, 5);
    },
  );

  it.each(["DE", "FR", "ES", "PT", "PL", "AT", "CZ"])(
    "%s: children reduce the tax bill",
    (code) => {
      const k = scale(code);
      const doc = employeeRule(code);
      const without = calculate(doc, single(60000 * k, "employee"));
      const withKids = calculate(doc, {
        ...single(60000 * k, "employee"),
        children: 2,
      });
      expect(withKids.incomeTax).toBeLessThan(without.incomeTax);
    },
  );

  it("NL: taxation is individual — two spouses are taxed like two singles", () => {
    const doc = employeeRule("NL");
    const married = calculate(doc, {
      grossAnnual: 50000,
      spouseGrossAnnual: 40000,
      maritalStatus: "married",
      children: 0,
      employmentType: "employee",
    });
    const s1 = calculate(doc, single(50000, "employee"));
    const s2 = calculate(doc, single(40000, "employee"));
    expect(married.incomeTax).toBeCloseTo(s1.incomeTax + s2.incomeTax, 5);
  });
});
