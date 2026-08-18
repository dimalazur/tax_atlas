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
