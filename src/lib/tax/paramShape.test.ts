import { describe, expect, it } from "vitest";
import {
  buildParams,
  compareParams,
  describeRule,
  driftedRules,
  unreadableReason,
  unreadableRules,
} from "./paramShape";
import { rules } from "./data";
import { PRIOR_TAX_YEAR } from "./countries/history";
import type { TaxRuleDoc } from "./types";

// Parameters live in the database and the calculators that read them live in
// the build, so the two can disagree — and until now the only thing that
// noticed was a TypeError halfway down a country page. These are the checks
// that let a page say which rule is stale, and how.

const approved = {
  rate: 0.2,
  allowance: 12000,
  brackets: [
    { upTo: 10000, rate: 0.1 },
    { upTo: null, rate: 0.4 },
  ],
  social: { pensionRate: 0.093, ceiling: 90600 },
  regions: [{ name: "Bayern", rate: 0.08 }],
};

const candidate = (edit: (p: Record<string, unknown>) => void) => {
  const copy = structuredClone(approved) as Record<string, unknown>;
  edit(copy);
  return copy;
};

describe("comparing one parameter object against another", () => {
  it("finds nothing to report when the two agree", () => {
    const seen = compareParams(approved, structuredClone(approved));
    expect(seen.shape).toBeNull();
    expect(seen.rewritten).toEqual([]);
    expect(seen.changes).toEqual([]);
  });

  it("names every number that moved, at the path it sits on", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        (p.social as Record<string, number>).pensionRate = 0.1;
        (p.brackets as { upTo: number | null }[])[0].upTo = 11000;
      }),
    );
    expect(seen.shape).toBeNull();
    expect(seen.changes).toEqual([
      { path: "brackets.0.upTo", from: 10000, to: 11000 },
      { path: "social.pensionRate", from: 0.093, to: 0.1 },
    ]);
  });

  it("reports a missing parameter as a departure of shape", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        delete (p.social as Record<string, unknown>).ceiling;
      }),
    );
    expect(seen.shape).toContain("social.ceiling");
  });

  it("reports a parameter nothing in the build reads", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        p.solidaritySurcharge = 0.055;
      }),
    );
    expect(seen.shape).toContain("solidaritySurcharge");
  });

  it("reports a number that arrives as something else", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        p.rate = "0.2";
      }),
    );
    expect(seen.shape).toContain("rate");
  });

  it("reports a list that gained or lost an entry", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        (p.brackets as unknown[]).pop();
      }),
    );
    expect(seen.shape).toContain("brackets");
  });

  // An open-ended band and a bounded one are different shapes, not different
  // numbers: read the wrong way round, the top band silently stops.
  it("reports an open-ended bound that arrived bounded", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        (p.brackets as { upTo: number | null }[])[1].upTo = 500000;
      }),
    );
    expect(seen.shape).toContain("brackets.1.upTo");
  });

  // A rewritten word is a real disagreement, but not one that stops a
  // calculator reading the object, so it is reported apart from the shape.
  it("keeps a rewritten word apart from a departure of shape", () => {
    const seen = compareParams(
      approved,
      candidate((p) => {
        (p.regions as { name: string }[])[0].name = "Bayern (alt)";
      }),
    );
    expect(seen.shape).toBeNull();
    expect(seen.rewritten).toEqual(["regions.0.name"]);
  });

  it("stops at the first departure of shape rather than guessing past it", () => {
    const seen = compareParams(approved, { rate: 0.2 });
    expect(seen.shape).not.toBeNull();
  });
});

const storedFrom = (countryCode: string, employmentType: "employee" | "self_employed") => {
  const seed = rules.find(
    (r) =>
      r.countryCode === countryCode &&
      r.employmentType === employmentType &&
      !r.regime &&
      r.taxYear !== PRIOR_TAX_YEAR,
  )!;
  return {
    ...seed,
    params: structuredClone(seed.params) as Record<string, unknown>,
    verifiedAt: "2026-08-27",
    status: seed.status ?? "draft",
  } as TaxRuleDoc;
};

describe("the parameters this build holds for a stored rule", () => {
  it("finds them by the rule's own identity", () => {
    const rule = storedFrom("CZ", "employee");
    expect(buildParams(rule)).toBeDefined();
  });

  // One calculator reads every year of a country's parameters, so the years
  // share a shape — which is what lets a year the build no longer carries still
  // be checked against the year it does.
  it("falls back to another year of the same rule, since one calculator reads them all", () => {
    const rule = { ...storedFrom("CZ", "employee"), taxYear: 1999 };
    expect(buildParams(rule)).toBeDefined();
  });

  it("has none for a rule this build does not carry", () => {
    const rule = { ...storedFrom("CZ", "employee"), countryCode: "XX" };
    expect(buildParams(rule)).toBeUndefined();
  });
});

describe("reading a stored rule against the build", () => {
  it("passes every rule this build seeded, which is the state after a seed run", () => {
    const stored = rules.map(
      (r) => ({ ...r, verifiedAt: "2026-08-27", status: r.status ?? "draft" }) as TaxRuleDoc,
    );
    expect(unreadableRules(stored)).toEqual([]);
  });

  it("names the parameter a stale row is missing", () => {
    const rule = storedFrom("CZ", "self_employed");
    delete (rule.params.selfEmployed as Record<string, unknown>).healthFloor;
    expect(unreadableReason(rule)).toContain("selfEmployed.healthFloor");
  });

  it("says nothing about a row whose numbers merely differ", () => {
    const rule = storedFrom("CZ", "employee");
    rule.params.personalCredit = 29840;
    expect(unreadableReason(rule)).toBeNull();
  });

  it("reports a row for a rule this build no longer carries", () => {
    const rule = { ...storedFrom("CZ", "employee"), countryCode: "XX" };
    expect(unreadableReason(rule)).toContain("XX");
  });

  it("labels a departure by the rule it belongs to", () => {
    const rule = storedFrom("CZ", "employee");
    delete rule.params.personalCredit;
    const [departure] = unreadableRules([rule]);
    expect(departure.label).toBe("CZ 2025 employee");
    expect(departure.problem).toContain("personalCredit");
  });

  it("names a special regime in the label, since a country has more than one rule", () => {
    const seed = rules.find((r) => r.regime)!;
    expect(describeRule(seed as unknown as TaxRuleDoc)).toContain(seed.regime!);
  });
});

// A number in the database that differs from the number in the build is a
// legitimate state — the update gate writes them, and dates the write. With no
// such date the difference has no explanation, and the likeliest one is a
// parameter edited in the build and never seeded, which no page would otherwise
// mention: the old figure just keeps being shown as though it were current.
describe("stored numbers that have drifted from the build", () => {
  it("says nothing where the build and the database agree", () => {
    const stored = rules.map(
      (r) => ({ ...r, verifiedAt: "2026-08-27", status: r.status ?? "draft" }) as TaxRuleDoc,
    );
    expect(driftedRules(stored)).toEqual([]);
  });

  it("reports a number that differs with nothing to explain it", () => {
    const rule = storedFrom("CZ", "employee");
    rule.params.personalCredit = 29840;
    const [drift] = driftedRules([rule]);
    expect(drift.label).toBe("CZ 2025 employee");
    expect(drift.problem).toContain("personalCredit");
    expect(drift.problem).toContain("29840");
  });

  it("accepts a difference an automated update accounts for", () => {
    const rule = storedFrom("CZ", "employee");
    rule.params.personalCredit = 29840;
    rule.autoUpdatedAt = "2026-08-20";
    expect(driftedRules([rule])).toEqual([]);
  });

  it("leaves a row it cannot read to the readability check", () => {
    const rule = storedFrom("CZ", "employee");
    delete rule.params.personalCredit;
    expect(driftedRules([rule])).toEqual([]);
  });
});
