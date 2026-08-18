import { describe, expect, it } from "vitest";
import { calculate } from "./engine";
import { rules, type RuleSeed } from "./data";
import type { HouseholdInput, TaxRuleDoc } from "./types";

// Reference values for a single employee, no children, gross €60,000
// (Poland: PLN 255,600), taken from official calculators/parameters during
// the 2026-08 verification pass. Tolerances cover documented simplifications
// (German Vorsorgepauschale approximation, French aggregate contribution rate).

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-17",
  status: "verified",
});

const employeeRule = (code: string) =>
  asDoc(
    rules.find(
      (r) =>
        r.countryCode === code &&
        r.employmentType === "employee" &&
        r.taxYear === 2025 &&
        !r.regime,
    )!,
  );

const single = (grossAnnual: number): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType: "employee",
});

interface Fixture {
  code: string;
  gross: number;
  expectedNet: number;
  tolerance: number;
  source: string;
}

const fixtures: Fixture[] = [
  {
    code: "DE",
    gross: 60000,
    // BMF 2025 PAP logic, Steuerklasse I with child-rate care insurance
    expectedNet: 37806,
    tolerance: 450,
    source: "§32a EStG 2025 + official 2025 social insurance parameters",
  },
  {
    code: "FR",
    gross: 60000,
    // URSSAF mon-entreprise API: net before tax €47,291, IR €6,401
    expectedNet: 40890,
    tolerance: 500,
    source: "URSSAF mon-entreprise calculation API, 2025-income barème",
  },
  {
    code: "ES",
    gross: 60000,
    // Agencia Tributaria 2025 parameters, state-doubled scale
    expectedNet: 41488,
    tolerance: 300,
    source: "AEAT 2025 scale + SS bases (state-average proxy)",
  },
  {
    code: "PT",
    gross: 60000,
    // Computed from Lei 55-A/2025 table with SS-substituted deduction
    expectedNet: 37678,
    tolerance: 300,
    source: "Diário da República, Lei 55-A/2025",
  },
  {
    code: "NL",
    gross: 60000,
    // Official 2025 box-1 rates and credits, annual method
    expectedNet: 43713,
    tolerance: 300,
    source: "Belastingdienst 2025 parameters",
  },
  {
    code: "PL",
    gross: 255600,
    // wynagrodzenia.pl full-year run, umowa o pracę 2025
    expectedNet: 158683,
    tolerance: 100,
    source: "wynagrodzenia.pl calculator",
  },
];

describe("official calculator fixtures — single employee, no children", () => {
  for (const f of fixtures) {
    it(`${f.code}: net on gross ${f.gross} within ±${f.tolerance} of ${f.expectedNet} (${f.source})`, () => {
      const r = calculate(employeeRule(f.code), single(f.gross));
      expect(Math.abs(r.netAnnual - f.expectedNet)).toBeLessThanOrEqual(f.tolerance);
    });
  }
});
