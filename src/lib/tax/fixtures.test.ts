import { describe, expect, it } from "vitest";
import { calculate } from "./engine";
import { rules, type RuleSeed } from "./data";
import type { EmploymentType, HouseholdInput, TaxRuleDoc } from "./types";

// Reference values for a single employee, no children, gross €60,000
// (Poland: PLN 255,600), taken from official calculators/parameters during
// the 2026-08 verification pass. Tolerances cover documented simplifications
// (German Vorsorgepauschale approximation, French aggregate contribution rate).

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-17",
  status: r.status ?? "draft",
});

const generalRule = (code: string, employmentType: EmploymentType) =>
  asDoc(
    rules.find(
      (r) =>
        r.countryCode === code &&
        r.employmentType === employmentType &&
        r.taxYear === 2025 &&
        !r.regime,
    )!,
  );

const single = (grossAnnual: number, employmentType: EmploymentType): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType,
});

interface Fixture {
  code: string;
  gross: number;
  expectedNet: number;
  tolerance: number;
  source: string;
}

const employeeFixtures: Fixture[] = [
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

const checkAgainstSources = (
  title: string,
  employmentType: EmploymentType,
  set: Fixture[],
) =>
  describe(title, () => {
    for (const f of set) {
      it(`${f.code}: net on gross ${f.gross} within ±${f.tolerance} of ${f.expectedNet} (${f.source})`, () => {
        const r = calculate(generalRule(f.code, employmentType), single(f.gross, employmentType));
        expect(Math.abs(r.netAnnual - f.expectedNet)).toBeLessThanOrEqual(f.tolerance);
      });
    }
  });

checkAgainstSources(
  "official calculator fixtures — single employee, no children",
  "employee",
  employeeFixtures,
);

// The self-employed fixtures are a different kind of check from the employee
// ones above. No national calculator publishes a comparable one-number answer
// for a freelancer — the regimes branch on activity, opt-ins and expense
// treatment — so each expected value below was worked out by hand from the
// statute named in `source` and then compared against the engine. That catches
// a misread rate or a step in the wrong order, which is what the verification
// pass is for; it does not corroborate the model against a third party the way
// a URSSAF or wynagrodzenia.pl run does. Tolerances are tight because both
// sides read the same published parameters — a drift of a euro is a real
// change, not calculator noise.

const selfEmployedFixtures: Fixture[] = [
  {
    code: "DE",
    gross: 60000,
    // KV 17.1% + PV 3.6% on the full 60,000 (below the 66,150 ceiling) = 12,420.
    // Taxable 47,580 falls in §32a zone 3: y = 3.0137, tax = 9,843 (floored).
    expectedNet: 37737,
    tolerance: 2,
    source: "§32a EStG 2025 + 2025 KV/PV rates and Beitragsbemessungsgrenze",
  },
  {
    code: "FR",
    gross: 60000,
    // Micro-BNC: 24.6% social on turnover = 14,760; 34% abatement leaves 39,600
    // taxable, one part, barème 2025 = 4,983.99.
    expectedNet: 40256,
    tolerance: 2,
    source: "URSSAF micro-entrepreneur BNC rate 2025 + barème 2025",
  },
  {
    code: "ES",
    gross: 60000,
    // RETA tramo above 4,050/month = 420/month = 5,040. Rendimiento neto previo
    // 54,960, less the 7% generic deduction capped at 2,000, leaves a base of
    // 52,960; state + average autonomic scale, mínimo personal 5,550 relieved
    // at scale rates, gives 14,242.20.
    expectedNet: 40718,
    tolerance: 2,
    source: "art. 30.2.4ª LIRPF + RETA 2025 quota table",
  },
  {
    code: "ES",
    gross: 24000,
    // Below the cap: 7% of the 20,220 left after a 315/month quota is 1,415.40,
    // deducted in full. Pins the uncapped branch of the same deduction.
    expectedNet: 17384,
    tolerance: 2,
    source: "art. 30.2.4ª LIRPF + RETA 2025 quota table",
  },
  {
    code: "ES",
    gross: 76000,
    // The two 7% reductions disagree here, which is the point of the case. The
    // tramo is read on the LGSS figure — 5,890/month, uncapped — and stays at
    // 420/month; capping that reduction too would read 6,166 and charge 590.
    expectedNet: 50081,
    tolerance: 2,
    source: "art. 308 LGSS tramo definition + art. 30.2.4ª LIRPF",
  },
  {
    code: "PT",
    gross: 60000,
    // Regime simplificado: SS 21.4% on 70% of turnover = 8,988; coeficiente
    // 0.75 leaves 45,000 taxable; 2025 scale = 11,975.58.
    expectedNet: 39036,
    tolerance: 2,
    source: "art. 31 CIRS + Código Contributivo, Lei 55-A/2025 scale",
  },
  {
    code: "NL",
    gross: 60000,
    // Zelfstandigenaftrek 2,470 then MKB-vrijstelling 12.7% leaves 50,223.69
    // belastbare winst; Zvw 5.26% = 2,641.77; box 1 less algemene and
    // arbeidskorting = 11,367.08.
    expectedNet: 45991,
    tolerance: 2,
    source: "Belastingdienst 2025 ondernemersaftrek, MKB-vrijstelling and Zvw rate",
  },
  {
    code: "PL",
    gross: 255600,
    // Podatek liniowy: ZUS 21,287.52 (34.09% of 60% of the forecast average
    // wage), health 4.9% of 234,312.48 = 11,481.31 and fully deductible under
    // the 12,900 limit; 19% of 222,831.17 = 42,337.92.
    expectedNet: 180493,
    tolerance: 2,
    source: "ustawa o PIT art. 30c + ZUS 2025 declared base",
  },
];

checkAgainstSources(
  "official source fixtures — single self-employed, no children",
  "self_employed",
  selfEmployedFixtures,
);

// Which rules that evidence entitles to a `verified` badge is asserted once, in
// provenance.test.ts, against the whole seeded set — so a rule flipped without
// a fixture here is caught there rather than by a second list in this file.
