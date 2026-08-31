import { describe, expect, it } from "vitest";
import { availableRegimes, calculate, selectRule } from "./engine";
import { rules, type RuleSeed } from "./data";
import type { HouseholdInput, TaxRuleDoc } from "./types";

// Special regimes are extra rule documents, not code branches: they carry their
// own params, provenance and status, they are never returned by a general-regime
// lookup, and each one must beat the general regime for the audience it exists for.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "verified",
});

const docs = rules.map(asDoc);

const single = (grossAnnual: number, employmentType: TaxRuleDoc["employmentType"]): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType,
});

const REGIMES = [
  { code: "ES", regime: "beckham", employmentType: "employee" as const },
  { code: "PT", regime: "ifici", employmentType: "employee" as const },
  { code: "NL", regime: "ruling30", employmentType: "employee" as const },
  { code: "PL", regime: "ryczalt", employmentType: "self_employed" as const },
];

const regimeRule = (code: string, regime: string, employmentType: "employee" | "self_employed", year = 2025) =>
  selectRule(docs, code, employmentType, year, regime)!;

const generalRule = (code: string, employmentType: "employee" | "self_employed", year = 2025) =>
  selectRule(docs, code, employmentType, year)!;

describe("regime rule data", () => {
  for (const { code, regime, employmentType } of REGIMES) {
    it(`${code} ${regime}: seeded for 2025 and 2024 with provenance`, () => {
      const seeds = rules.filter((r) => r.countryCode === code && r.regime === regime);
      expect(seeds.map((r) => r.taxYear).sort()).toEqual([2024, 2025]);
      for (const s of seeds) {
        expect(s.employmentType).toBe(employmentType);
        expect(s.sourceUrl).toMatch(/^https?:\/\//);
        expect(s.sourceName.length).toBeGreaterThan(0);
        expect(s.regimeName.length).toBeGreaterThan(0);
        expect(s.assumptions.length).toBeGreaterThan(0);
      }
    });

    it(`${code} ${regime}: states its eligibility conditions and time limit`, () => {
      const seed = rules.find((r) => r.countryCode === code && r.regime === regime)!;
      expect(seed.assumptions.some((a) => /year/i.test(a))).toBe(true);
    });

    // The 2025 rules were verified on 2026-08-28 against the article that
    // creates each regime. A prior year is a draft until its own figures have
    // been checked against what the source published for that year — which the
    // 2024 pass is doing regime by regime, so both standings are legitimate,
    // and neither may be anything else.
    it(`${code} ${regime}: verified for the current year, draft or checked for the prior one`, () => {
      for (const s of rules.filter((r) => r.countryCode === code && r.regime === regime)) {
        const where = `${code}:${regime} ${s.taxYear}`;
        if (s.taxYear === 2025) {
          expect(s.status, where).toBe("verified");
        } else if (s.status === "verified") {
          // checked for itself, and it must say when: a verified year with no
          // date of its own would inherit the seed run's
          expect(Number.isFinite(Date.parse(s.verifiedAt ?? "")), where).toBe(true);
        } else {
          expect(s.status, where).toBe("draft");
        }
      }
    });
  }
});

describe("regime-aware rule selection", () => {
  it("a general lookup never returns a regime rule", () => {
    for (const { code, employmentType } of REGIMES) {
      for (const year of [2025, 2024]) {
        expect(selectRule(docs, code, employmentType, year)?.regime).toBeUndefined();
      }
    }
  });

  it("a regime lookup returns that regime's rule for the requested year", () => {
    const r = selectRule(docs, "ES", "employee", 2024, "beckham");
    expect(r?.regime).toBe("beckham");
    expect(r?.taxYear).toBe(2024);
  });

  it("an unknown regime has no rule", () => {
    expect(selectRule(docs, "ES", "employee", 2025, "nonesuch")).toBeUndefined();
  });

  it("lists the regimes a country offers for an employment type", () => {
    for (const { code, regime, employmentType } of REGIMES) {
      expect(availableRegimes(docs, code, employmentType, 2025).map((r) => r.regime)).toEqual([
        regime,
      ]);
    }
  });

  it("offers no regimes where none are modeled", () => {
    expect(availableRegimes(docs, "DE", "employee", 2025)).toEqual([]);
    expect(availableRegimes(docs, "FR", "employee", 2025)).toEqual([]);
    expect(availableRegimes(docs, "ES", "self_employed", 2025)).toEqual([]);
    expect(availableRegimes(docs, "PL", "employee", 2025)).toEqual([]);
  });

  it("lists regimes for a prior year too", () => {
    expect(availableRegimes(docs, "NL", "employee", 2024).map((r) => r.taxYear)).toEqual([2024]);
  });
});

describe("Spain — Beckham law", () => {
  const rule = () => regimeRule("ES", "beckham", "employee");

  it("taxes employment income at the flat rate", () => {
    const r = calculate(rule(), single(120000, "employee"));
    expect(r.incomeTax).toBeCloseTo(120000 * 0.24, 2);
  });

  it("applies the higher rate above the threshold", () => {
    const r = calculate(rule(), single(700000, "employee"));
    expect(r.incomeTax).toBeCloseTo(600000 * 0.24 + 100000 * 0.47, 2);
  });

  it("beats the general regime for a high earner", () => {
    const input = single(120000, "employee");
    expect(calculate(rule(), input).netAnnual).toBeGreaterThan(
      calculate(generalRule("ES", "employee"), input).netAnnual,
    );
  });

  it("ignores children and joint filing — it is an individual flat regime", () => {
    const base = single(120000, "employee");
    const withFamily = { ...base, maritalStatus: "married" as const, children: 3 };
    expect(calculate(rule(), withFamily).incomeTax).toBeCloseTo(
      calculate(rule(), base).incomeTax,
      2,
    );
  });
});

describe("Portugal — IFICI", () => {
  const rule = () => regimeRule("PT", "ifici", "employee");

  it("taxes eligible employment income at 20% of the net, not the gross", () => {
    // art. 58.º-A EBF says "rendimentos líquidos", so the dedução específica —
    // here the 11% of contributions, being larger than the fixed amount — comes
    // off before the flat rate does
    const r = calculate(rule(), single(60000, "employee"));
    expect(r.incomeTax).toBeCloseTo((60000 - 60000 * 0.11) * 0.2, 2);
  });

  it("beats the general scale at a typical expat salary", () => {
    const input = single(60000, "employee");
    expect(calculate(rule(), input).netAnnual).toBeGreaterThan(
      calculate(generalRule("PT", "employee"), input).netAnnual,
    );
  });
});

describe("Netherlands — 30% ruling", () => {
  const rule = () => regimeRule("NL", "ruling30", "employee");

  it("leaves 30% of salary untaxed", () => {
    const input = single(60000, "employee");
    const ruled = calculate(rule(), input);
    const general = calculate(generalRule("NL", "employee"), input);
    expect(ruled.netAnnual).toBeGreaterThan(general.netAnnual);
    expect(ruled.incomeTax).toBeLessThan(general.incomeTax);
  });

  it("caps the untaxed part at the capped salary", () => {
    const belowCap = calculate(rule(), single(246000, "employee"));
    const aboveCap = calculate(rule(), single(346000, "employee"));
    const extraTaxed = aboveCap.netAnnual - belowCap.netAnnual;
    expect(extraTaxed).toBeLessThan(100000 * 0.55);
    expect(aboveCap.incomeTax - belowCap.incomeTax).toBeCloseTo(100000 * 0.495, 0);
  });

  it("costs the employer the full gross salary", () => {
    const ruled = calculate(rule(), single(60000, "employee"));
    const general = calculate(generalRule("NL", "employee"), single(60000, "employee"));
    expect(ruled.employerCostAnnual).toBeCloseTo(general.employerCostAnnual!, 2);
  });
});

describe("Poland — ryczałt", () => {
  const rule = () => regimeRule("PL", "ryczalt", "self_employed");

  it("taxes revenue at the IT rate after deductible contributions", () => {
    const r = calculate(rule(), single(255600, "self_employed"));
    expect(r.incomeTax).toBeGreaterThan(0);
    expect(r.incomeTax).toBeLessThan(255600 * 0.12);
  });

  it("beats the linear regime for a contractor with no costs", () => {
    const input = single(255600, "self_employed");
    expect(calculate(rule(), input).netAnnual).toBeGreaterThan(
      calculate(generalRule("PL", "self_employed"), input).netAnnual,
    );
  });

  it("charges the health contribution by revenue tier", () => {
    const low = calculate(rule(), single(50000, "self_employed"));
    const high = calculate(rule(), single(400000, "self_employed"));
    const healthOf = (r: ReturnType<typeof calculate>) =>
      r.contributions.find((c) => /health/i.test(c.name))!.amount;
    expect(healthOf(high)).toBeGreaterThan(healthOf(low));
  });

  it("has no employer cost", () => {
    expect(calculate(rule(), single(255600, "self_employed")).employerCostAnnual).toBeNull();
  });
});

describe("regime results carry their trust information", () => {
  for (const { code, regime, employmentType } of REGIMES) {
    it(`${code} ${regime}: conditions reach the result notes`, () => {
      const rule = regimeRule(code, regime, employmentType);
      const r = calculate(rule, single(code === "PL" ? 255600 : 60000, employmentType));
      for (const a of rule.assumptions) expect(r.notes).toContain(a);
    });
  }
});
