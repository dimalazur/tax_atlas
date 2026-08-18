import { describe, expect, it } from "vitest";
import { checkEligibility, eligibilityChecks, selectRule } from "./engine";
import { rules, type RuleSeed } from "./data";
import type { EligibilityProfile, HouseholdInput, TaxRuleDoc } from "./types";

// A regime's eligibility conditions are data on the rule, adjudicated against
// the visitor's own answers. One failed condition means ineligible and names
// itself; one unanswered condition means unknown — silence is never a yes.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "verified",
});

const docs = rules.map(asDoc);

const rule = (code: string, employmentType: "employee" | "self_employed", regime?: string) =>
  selectRule(docs, code, employmentType, 2025, regime)!;

const input = (
  grossAnnual: number,
  employmentType: HouseholdInput["employmentType"] = "employee",
): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType,
});

/** answers that satisfy every condition a modeled regime can ask about */
const qualifying = (declared: string[]): EligibilityProfile => ({
  yearsResident: 0,
  recentlyResident: false,
  declared: Object.fromEntries(declared.map((id) => [id, true])),
});

const declarationsOf = (r: TaxRuleDoc) =>
  eligibilityChecks(r)
    .filter((c) => c.kind === "declared")
    .map((c) => c.id);

const REGIMES = [
  { code: "ES", regime: "beckham", employmentType: "employee" as const },
  { code: "PT", regime: "ifici", employmentType: "employee" as const },
  { code: "NL", regime: "ruling30", employmentType: "employee" as const },
  { code: "PL", regime: "ryczalt", employmentType: "self_employed" as const },
];

describe("eligibility conditions as rule data", () => {
  for (const { code, regime, employmentType } of REGIMES) {
    it(`${code} ${regime}: carries checks with unique ids and labels`, () => {
      const checks = eligibilityChecks(rule(code, employmentType, regime));
      expect(checks.length).toBeGreaterThanOrEqual(2);
      expect(new Set(checks.map((c) => c.id)).size).toBe(checks.length);
      for (const c of checks) expect(c.label.length).toBeGreaterThan(0);
    });

    it(`${code} ${regime}: requires the employment type it is written for`, () => {
      const checks = eligibilityChecks(rule(code, employmentType, regime));
      const employment = checks.find((c) => c.kind === "employmentType");
      expect(employment).toBeDefined();
      expect(employment).toMatchObject({ employmentType });
    });
  }

  it("general regimes ask nothing and qualify everyone", () => {
    for (const code of ["DE", "FR", "ES", "PT", "NL", "PL"]) {
      const general = rule(code, "employee");
      expect(eligibilityChecks(general)).toEqual([]);
      const verdict = checkEligibility(general, input(60000), {});
      expect(verdict.status).toBe("eligible");
      expect(verdict.checks).toEqual([]);
    }
  });
});

describe("adjudicating a profile", () => {
  for (const { code, regime, employmentType } of REGIMES) {
    const r = () => rule(code, employmentType, regime);
    const gross = code === "PL" ? 255600 : 100000;

    it(`${code} ${regime}: a profile meeting every condition is eligible`, () => {
      const verdict = checkEligibility(
        r(),
        input(gross, employmentType),
        qualifying(declarationsOf(r())),
      );
      expect(verdict.status).toBe("eligible");
      expect(verdict.checks.every((c) => c.status === "met")).toBe(true);
      expect(verdict.reason).toBeUndefined();
    });

    it(`${code} ${regime}: the wrong employment type is ineligible, and says so`, () => {
      const wrong = employmentType === "employee" ? "self_employed" : "employee";
      const verdict = checkEligibility(
        r(),
        input(gross, wrong),
        qualifying(declarationsOf(r())),
      );
      expect(verdict.status).toBe("ineligible");
      expect(verdict.reason).toBe(
        eligibilityChecks(r()).find((c) => c.kind === "employmentType")!.label,
      );
    });

    it(`${code} ${regime}: an empty profile is unknown, never eligible`, () => {
      const verdict = checkEligibility(r(), input(gross, employmentType), {});
      expect(verdict.status).toBe("unknown");
      expect(verdict.reason).toBeDefined();
      expect(verdict.checks.some((c) => c.status === "unknown")).toBe(true);
    });

    it(`${code} ${regime}: an unticked declaration alone keeps the verdict unknown`, () => {
      const declarations = declarationsOf(r());
      if (declarations.length === 0) return;
      const verdict = checkEligibility(r(), input(gross, employmentType), {
        ...qualifying(declarations),
        declared: {},
      });
      expect(verdict.status).toBe("unknown");
      expect(verdict.reason).toBe(
        eligibilityChecks(r()).find((c) => c.id === declarations[0])!.label,
      );
    });
  }

  it("a failed condition outranks an unanswered one", () => {
    const beckham = rule("ES", "employee", "beckham");
    const verdict = checkEligibility(beckham, input(100000, "self_employed"), {});
    expect(verdict.status).toBe("ineligible");
  });
});

describe("the conditions each regime is written around", () => {
  it("Beckham: prior Spanish residence disqualifies", () => {
    const beckham = rule("ES", "employee", "beckham");
    const verdict = checkEligibility(beckham, input(100000), {
      ...qualifying(declarationsOf(beckham)),
      recentlyResident: true,
    });
    expect(verdict.status).toBe("ineligible");
    expect(verdict.reason).toMatch(/resident/i);
  });

  it("Beckham: the six-year limit runs out", () => {
    const beckham = rule("ES", "employee", "beckham");
    const profile = qualifying(declarationsOf(beckham));
    expect(checkEligibility(beckham, input(100000), { ...profile, yearsResident: 5 }).status).toBe(
      "eligible",
    );
    expect(checkEligibility(beckham, input(100000), { ...profile, yearsResident: 6 }).status).toBe(
      "ineligible",
    );
  });

  it("IFICI: the ten-year limit runs longer than Beckham's", () => {
    const ifici = rule("PT", "employee", "ifici");
    const profile = qualifying(declarationsOf(ifici));
    expect(checkEligibility(ifici, input(100000), { ...profile, yearsResident: 9 }).status).toBe(
      "eligible",
    );
    expect(checkEligibility(ifici, input(100000), { ...profile, yearsResident: 10 }).status).toBe(
      "ineligible",
    );
  });

  it("30% ruling: a salary below the minimum disqualifies", () => {
    const ruling = rule("NL", "employee", "ruling30");
    const profile = qualifying(declarationsOf(ruling));
    expect(checkEligibility(ruling, input(50000), profile).status).toBe("ineligible");
    expect(checkEligibility(ruling, input(50000), profile).reason).toMatch(/salary/i);
    expect(checkEligibility(ruling, input(100000), profile).status).toBe("eligible");
  });

  it("ryczałt: revenue above the cap disqualifies", () => {
    const ryczalt = rule("PL", "self_employed", "ryczalt");
    const profile = qualifying(declarationsOf(ryczalt));
    expect(checkEligibility(ryczalt, input(255600, "self_employed"), profile).status).toBe(
      "eligible",
    );
    const over = checkEligibility(ryczalt, input(9000000, "self_employed"), profile);
    expect(over.status).toBe("ineligible");
    expect(over.reason).toMatch(/revenue/i);
  });
});

describe("verdict shape", () => {
  it("reports one result per condition, in the order the rule states them", () => {
    const beckham = rule("ES", "employee", "beckham");
    const verdict = checkEligibility(beckham, input(100000), {});
    expect(verdict.checks.map((c) => c.id)).toEqual(eligibilityChecks(beckham).map((c) => c.id));
    expect(verdict.checks.map((c) => c.label)).toEqual(
      eligibilityChecks(beckham).map((c) => c.label),
    );
  });

  it("is never eligible while any condition is unanswered", () => {
    for (const { code, regime, employmentType } of REGIMES) {
      const r = rule(code, employmentType, regime);
      const gross = code === "PL" ? 255600 : 100000;
      const partial: EligibilityProfile = { yearsResident: 0 };
      const verdict = checkEligibility(r, input(gross, employmentType), partial);
      if (verdict.checks.some((c) => c.status === "unknown")) {
        expect(verdict.status).not.toBe("eligible");
      }
    }
  });
});
