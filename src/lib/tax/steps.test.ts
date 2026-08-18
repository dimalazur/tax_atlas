import { describe, expect, it } from "vitest";
import { calculate } from "./engine";
import { countries, exchangeRates, rules, type RuleSeed } from "./data";
import { rateFor } from "./currency";
import type { HouseholdInput, TaxRuleDoc } from "./types";

// Every calculator must narrate its computation as an ordered list of labeled
// steps: starting at gross household income and ending at net income, with
// the final income tax figure appearing as one of the steps.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-17",
  status: "verified",
});

const localise = (countryCode: string) => {
  const rate = rateFor(exchangeRates, countries.find((c) => c.code === countryCode)?.currency ?? "EUR");
  return (eur: number) => Math.round(eur * rate);
};

const inputsFor = (countryCode: string, employmentType: "employee" | "self_employed") => {
  const s = localise(countryCode);
  const household: HouseholdInput[] = [
    {
      grossAnnual: s(60000),
      spouseGrossAnnual: 0,
      maritalStatus: "single",
      children: 0,
      employmentType,
    },
    {
      grossAnnual: s(80000),
      spouseGrossAnnual: s(30000),
      maritalStatus: "married",
      children: 2,
      employmentType,
    },
  ];
  return household;
};

describe("computation steps", () => {
  for (const seed of rules) {
    const rule = asDoc(seed);
    for (const input of inputsFor(rule.countryCode, rule.employmentType)) {
      const label = `${rule.countryCode} ${rule.employmentType} ${input.maritalStatus} ${input.children}c`;

      it(`${label}: steps narrate gross → net`, () => {
        const r = calculate(rule, input);
        expect(r.steps).toBeDefined();
        const steps = r.steps!;
        expect(steps.length).toBeGreaterThanOrEqual(3);

        for (const s of steps) {
          expect(s.label.length).toBeGreaterThan(0);
          expect(Number.isFinite(s.amount)).toBe(true);
        }

        const grossTotal =
          input.grossAnnual +
          (input.maritalStatus === "married" ? input.spouseGrossAnnual : 0);
        expect(steps[0].amount).toBeCloseTo(grossTotal, 6);

        expect(steps[steps.length - 1].amount).toBeCloseTo(r.netAnnual, 6);

        const taxStep = steps.find((s) => s.label === "Income tax");
        expect(taxStep).toBeDefined();
        expect(taxStep!.amount).toBeCloseTo(r.incomeTax, 6);

        const deductions = steps
          .filter((s) => s.kind === "deduction")
          .reduce((a, s) => a + s.amount, 0);
        expect(grossTotal - deductions).toBeCloseTo(r.netAnnual, 6);
      });
    }
  }
});
