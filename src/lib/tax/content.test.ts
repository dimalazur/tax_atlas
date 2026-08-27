import { describe, expect, it } from "vitest";
import { countries, rules, type RuleSeed } from "./data";
import { countryContent } from "./countries";
import type { TaxRuleDoc } from "./types";

// A country module now holds its own calculator, params and content, so the
// compiler polices most of what this suite used to. What is left is what types
// cannot say: that the prose is actually written, for both kinds of worker.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "verified",
});

describe("country page content", () => {
  it("explains every seeded country's mechanism, for both kinds of worker", () => {
    for (const country of countries) {
      const content = countryContent[country.code];
      expect(content, country.code).toBeTruthy();
      for (const et of ["employee", "self_employed"] as const) {
        expect(content.mechanism[et].length, `${country.code} ${et}`).toBeGreaterThan(0);
      }
    }
  });

  it("renders a rate table and parameters from each country's own rule", () => {
    for (const country of countries) {
      const content = countryContent[country.code];
      const rule = rules
        .map(asDoc)
        .find((r) => r.countryCode === country.code && r.employmentType === "employee" && !r.regime)!;
      const table = content.bracketTable(rule.params, "employee");
      expect(table?.rows.length, country.code).toBeGreaterThan(0);
      expect(content.parameters(rule.params, "employee").length, country.code).toBeGreaterThan(0);
    }
  });

  it("labels the region choice wherever a country offers one", () => {
    for (const country of countries) {
      const rule = rules
        .map(asDoc)
        .find((r) => r.countryCode === country.code && r.employmentType === "employee" && !r.regime)!;
      const hasRegions = Array.isArray((rule.params as { regions?: unknown[] }).regions);
      if (hasRegions) expect(countryContent[country.code].regionLabel, country.code).toBeTruthy();
    }
  });
});

// A rule's label sits directly above the rate table its parameters render, so a
// percentage written into the label is a second copy of a number the params
// already hold — and a copy that stops being true the year the number moves.
// Estonia's did: "Töötaja (22% tulumaks)" headed a 2024 page whose own table
// said 20%. Prose below can carry a year ("22% from 2025, 20% before"); a title
// has no room to, so it may quote only a figure that holds in every year.
const numbersIn = (value: unknown, out: Set<number> = new Set()): Set<number> => {
  if (typeof value === "number") out.add(value);
  else if (Array.isArray(value)) value.forEach((v) => numbersIn(v, out));
  else if (value !== null && typeof value === "object")
    Object.values(value).forEach((v) => numbersIn(v, out));
  return out;
};

const percentagesIn = (label: string) =>
  [...label.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => Number(m[1].replace(",", ".")) / 100);

describe("a rule's label against the parameters underneath it", () => {
  const labelled = rules.filter((r) => percentagesIn(r.regimeName).length > 0);

  it("has labels worth checking", () => {
    expect(labelled.length).toBeGreaterThan(0);
  });

  for (const rule of labelled) {
    const otherYears = rules.filter(
      (r) =>
        r.countryCode === rule.countryCode &&
        r.employmentType === rule.employmentType &&
        (r.regime ?? "") === (rule.regime ?? "") &&
        r.taxYear !== rule.taxYear,
    );
    if (otherYears.length === 0) continue;

    it(`${rule.countryCode} ${rule.taxYear} ${rule.employmentType}: "${rule.regimeName}" quotes only figures every year carries`, () => {
      const mine = numbersIn(rule.params);
      for (const quoted of percentagesIn(rule.regimeName)) {
        if (!mine.has(quoted)) continue;
        for (const other of otherYears) {
          expect(
            numbersIn(other.params).has(quoted),
            `${rule.regimeName} quotes ${quoted * 100}%, which ${other.taxYear} does not carry`,
          ).toBe(true);
        }
      }
    });
  }
});
