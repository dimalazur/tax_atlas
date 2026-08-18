import { describe, expect, it } from "vitest";
import { perPerson, type PersonContext } from "./common";
import type { HouseholdInput, RegionOption, TaxRuleDoc } from "../types";

// A country invented for the test, so the combinator is exercised through its
// interface rather than through whichever real country happens to use it.

interface FlatParams {
  rate: number;
  socialRate: number;
  perChild: number;
  employerRate: number;
  regions?: (RegionOption & { surcharge: number })[];
}

const flat = perPerson({
  assess: (
    p: FlatParams,
    { gross, employmentType, children, region }: PersonContext<RegionOption & { surcharge: number }>,
  ) => {
    const social = employmentType === "employee" ? gross * p.socialRate : 0;
    const taxable = Math.max(0, gross - social - children * p.perChild);
    return { social, taxable, tax: taxable * (p.rate + (region?.surcharge ?? 0)) };
  },
  household: (p, { grossTotal, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax),
      contributions: social > 0 ? [{ name: "Social", amount: social }] : [],
      steps: [
        ...(social > 0
          ? [{ label: "Social", amount: social, kind: "deduction" as const }]
          : []),
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
      employerCost: grossTotal * (1 + p.employerRate),
    };
  },
});

const params: FlatParams = { rate: 0.2, socialRate: 0.1, perChild: 1000, employerRate: 0.25 };

const ruleWith = (p: FlatParams): TaxRuleDoc => ({
  countryCode: "XX",
  taxYear: 2025,
  employmentType: "employee",
  regimeName: "Flat tax",
  params: p as unknown as Record<string, unknown>,
  sourceName: "Invented",
  sourceUrl: "https://example.invalid/",
  verifiedAt: "2026-08-18",
  status: "draft",
  assumptions: ["Everything is simple here."],
});

const household = (over: Partial<HouseholdInput> = {}): HouseholdInput => ({
  grossAnnual: 50000,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType: "employee",
  ...over,
});

describe("the per-person calling convention", () => {
  it("narrates from gross to net, whatever the country puts in between", () => {
    const r = flat(ruleWith(params), household());
    expect(r.steps?.map((s) => s.label)).toEqual([
      "Gross household income",
      "Social",
      "Taxable income",
      "Income tax",
      "Net income",
    ]);
    expect(r.steps?.[0].amount).toBe(50000);
    expect(r.steps?.at(-1)?.amount).toBe(r.netAnnual);
  });

  it("leaves gross minus every deduction equal to net", () => {
    const r = flat(ruleWith(params), household({ grossAnnual: 73000 }));
    const deducted = (r.steps ?? [])
      .filter((s) => s.kind === "deduction")
      .reduce((a, s) => a + s.amount, 0);
    expect(73000 - deducted).toBeCloseTo(r.netAnnual, 6);
  });

  it("assesses a spouse separately and adds the two together", () => {
    const single = flat(ruleWith(params), household({ grossAnnual: 40000 }));
    const other = flat(ruleWith(params), household({ grossAnnual: 30000 }));
    const couple = flat(
      ruleWith(params),
      household({ grossAnnual: 40000, spouseGrossAnnual: 30000, maritalStatus: "married" }),
    );
    expect(couple.incomeTax).toBeCloseTo(single.incomeTax + other.incomeTax, 6);
    expect(couple.netAnnual).toBeCloseTo(single.netAnnual + other.netAnnual, 6);
  });

  it("ignores a spouse's income while the household is single", () => {
    const r = flat(ruleWith(params), household({ spouseGrossAnnual: 90000 }));
    expect(r.steps?.[0].amount).toBe(50000);
  });

  it("claims children once, on the household's own assessment", () => {
    const withChildren = flat(
      ruleWith(params),
      household({ spouseGrossAnnual: 50000, maritalStatus: "married", children: 2 }),
    );
    const without = flat(
      ruleWith(params),
      household({ spouseGrossAnnual: 50000, maritalStatus: "married" }),
    );
    expect(without.incomeTax - withChildren.incomeTax).toBeCloseTo(2 * 1000 * 0.2, 6);
  });

  it("reports an employer cost for an employee and none for the self-employed", () => {
    expect(flat(ruleWith(params), household()).employerCostAnnual).toBeCloseTo(62500, 6);
    expect(
      flat(ruleWith(params), household({ employmentType: "self_employed" })).employerCostAnnual,
    ).toBeNull();
  });

  it("applies the default region when the visitor has not chosen one", () => {
    const regional = {
      ...params,
      regions: [
        { code: "a", name: "A", surcharge: 0.05 },
        { code: "b", name: "B", surcharge: 0.1, default: true },
      ],
    };
    const chosen = flat(ruleWith(regional), household({ region: "a" }));
    const defaulted = flat(ruleWith(regional), household());
    const unknown = flat(ruleWith(regional), household({ region: "nowhere" }));
    expect(chosen.incomeTax).toBeLessThan(defaulted.incomeTax);
    expect(unknown.incomeTax).toBe(defaulted.incomeTax);
  });

  it("carries a region's caveat into the notes, and nothing when it has none", () => {
    const regional = {
      ...params,
      regions: [
        { code: "a", name: "A", surcharge: 0.05, note: "A's rate is a stand-in." },
        { code: "b", name: "B", surcharge: 0.1 },
      ],
    };
    expect(flat(ruleWith(regional), household({ region: "a" })).notes).toEqual([
      "Everything is simple here.",
      "A's rate is a stand-in.",
    ]);
    expect(flat(ruleWith(regional), household({ region: "b" })).notes).toEqual([
      "Everything is simple here.",
    ]);
  });

  it("hands the household's twist every assessment before anything is totalled", () => {
    const transferring = perPerson({
      assess: (p: FlatParams, { gross }: PersonContext) => ({
        tax: gross * p.rate,
        spare: Math.max(0, 20000 - gross) * p.rate,
      }),
      // whatever one spouse cannot use, the other may
      adjust: (people) => {
        const spare = people.reduce((a, x) => a + x.spare, 0);
        return people.map((x) => ({ ...x, tax: Math.max(0, x.tax - (spare - x.spare)) }));
      },
      household: (_p, { total }) => ({
        incomeTax: total((x) => x.tax),
        contributions: [],
        steps: [],
      }),
    });

    const alone = transferring(ruleWith(params), household({ grossAnnual: 30000 }));
    const together = transferring(
      ruleWith(params),
      household({ grossAnnual: 30000, spouseGrossAnnual: 5000, maritalStatus: "married" }),
    );
    expect(alone.incomeTax).toBeCloseTo(6000, 6);
    // the low earner's unused 3000 of relief comes off the high earner's bill
    expect(together.incomeTax).toBeCloseTo(6000 + 1000 - 3000, 6);
  });

  it("leaves a single household's bill alone, since it can only inherit from itself", () => {
    // the twist runs unconditionally, so a country writing one need not ask
    // whether the household is married — this is what makes that safe
    const spending = perPerson({
      assess: (p: FlatParams, { gross }: PersonContext) => ({
        tax: gross * p.rate,
        spare: Math.max(0, 20000 - gross) * p.rate,
      }),
      adjust: (people) => {
        const spare = people.reduce((a, x) => a + x.spare, 0);
        return people.map((x) => ({ ...x, tax: Math.max(0, x.tax - (spare - x.spare)) }));
      },
      household: (_p, { total }) => ({
        incomeTax: total((x) => x.tax),
        contributions: [],
        steps: [],
      }),
    });

    for (const gross of [0, 5000, 20000, 80000]) {
      expect(spending(ruleWith(params), household({ grossAnnual: gross })).incomeTax).toBeCloseTo(
        gross * params.rate,
        6,
      );
    }
  });
});
