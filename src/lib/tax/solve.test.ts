import { describe, expect, it } from "vitest";
import { calculate } from "./engine";
import { grossForNet } from "./solve";
import { countries, exchangeRates, rules, type RuleSeed } from "./data";
import { rateFor } from "./currency";
import type { HouseholdInput, TaxRuleDoc } from "./types";

// Seventeen tax systems, none of them algebraically invertible in general —
// bracket scales, ceilings, credits and regional add-ons compose into a
// function with no closed form. So the question "what gross yields this net"
// is answered by searching the engine itself, and what these tests hold it to
// is the round trip: the gross it returns must actually produce the net asked
// for, in every country and at every income the product offers.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: "draft",
});

const allRules = rules.map(asDoc);

/** one country to reason about in detail, where the property holds everywhere */
const german = allRules.find((r) => r.countryCode === "DE" && r.employmentType === "employee")!;

/** rules are written in local currency, so test figures are scaled the same way */
const scale = (code: string) =>
  rateFor(exchangeRates, countries.find((c) => c.code === code)?.currency ?? "EUR");

const single = (gross: number, rule: TaxRuleDoc): HouseholdInput => ({
  grossAnnual: gross,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType: rule.employmentType,
});

const netAt = (rule: TaxRuleDoc, input: HouseholdInput, gross: number) =>
  calculate(rule, { ...input, grossAnnual: gross }).netAnnual;

describe("solving for the gross that yields a net", () => {
  it("hits the target in every country, at every income the product samples", () => {
    for (const rule of allRules) {
      const k = scale(rule.countryCode);
      const input = single(0, rule);
      for (const target of [15000, 30000, 50000, 90000]) {
        const where = `${rule.countryCode} ${rule.taxYear} ${rule.employmentType} @ ${target}`;
        const gross = grossForNet(rule, input, target * k);
        expect(gross, where).not.toBeNull();
        expect(netAt(rule, input, gross!), where).toBeCloseTo(target * k, 2);
      }
    }
  });

  it("always asks for more gross than the net it buys", () => {
    for (const rule of allRules) {
      const k = scale(rule.countryCode);
      const gross = grossForNet(rule, single(0, rule), 40000 * k)!;
      expect(gross, rule.countryCode).toBeGreaterThan(40000 * k);
    }
  });

  it("asks for more gross as the target rises, in every country", () => {
    for (const rule of allRules) {
      const k = scale(rule.countryCode);
      const input = single(0, rule);
      const asked = [20000, 40000, 60000, 80000].map((t) => grossForNet(rule, input, t * k)!);
      for (let i = 1; i < asked.length; i++) {
        expect(asked[i], `${rule.countryCode} ${rule.employmentType}`).toBeGreaterThan(asked[i - 1]);
      }
    }
  });

  it("answers in the country's own currency, not in euro", () => {
    const pl = allRules.find((r) => r.countryCode === "PL" && r.employmentType === "employee")!;
    const zloty = rateFor(exchangeRates, "PLN");
    const gross = grossForNet(pl, single(0, pl), 100000)!;
    expect(gross).toBeGreaterThan(100000);
    expect(gross).toBeLessThan(100000 * zloty);
  });

  it("counts a spouse's income towards the target, since the target is the household's", () => {
    for (const rule of allRules) {
      const k = scale(rule.countryCode);
      const married: HouseholdInput = {
        ...single(0, rule),
        maritalStatus: "married",
        spouseGrossAnnual: 30000 * k,
      };
      const where = `${rule.countryCode} ${rule.employmentType}`;
      const alone = grossForNet(rule, single(0, rule), 60000 * k)!;
      const together = grossForNet(rule, married, 60000 * k)!;
      expect(together, where).toBeLessThan(alone);
      expect(netAt(rule, married, together), where).toBeCloseTo(60000 * k, 2);
    }
  });

  // The search has to end whatever it is asked, and the number it ends on has
  // to be the answer: returning the top of its own search range would be a
  // figure that does not do what it claims.
  it("answers exactly even at a target no salary has, rather than giving up mid-search", () => {
    const absurd = 1e12;
    const gross = grossForNet(german, single(0, german), absurd)!;
    expect(gross).toBeGreaterThan(absurd);
    expect(netAt(german, single(0, german), gross) / absurd).toBeCloseTo(1, 6);
  });

  it("reports no answer for a target of nothing or less", () => {
    for (const target of [0, -1]) expect(grossForNet(german, single(0, german), target)).toBeNull();
  });

  it("reports no answer where the household already nets more without earning", () => {
    const married: HouseholdInput = {
      ...single(0, german),
      maritalStatus: "married",
      spouseGrossAnnual: 80000,
    };
    const alreadyNet = netAt(german, married, 0);
    expect(alreadyNet).toBeGreaterThan(0);
    expect(grossForNet(german, married, alreadyNet / 2)).toBeNull();
  });
});
