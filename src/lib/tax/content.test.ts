import { describe, expect, it } from "vitest";
import { countries, rules, type RuleSeed } from "./data";
import { countryContent } from "./countryContent";
import type { TaxRuleDoc } from "./types";

// Adding a country touches the engine, the data and the page content. The
// currency test already stops a country shipping without a rate; this one stops
// it shipping without a page that explains its own mechanism.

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
