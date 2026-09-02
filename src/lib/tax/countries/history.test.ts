import { describe, expect, it } from "vitest";
import { PRIOR_TAX_YEAR, bothTypes, priorYearVerified, type CheckedPriorYear } from "./history";
import type { RuleSeed } from "../types";

// These helpers are what turn one country module into two years of rules, so no
// country writes its 2024 out by hand. They are exercised through an invented
// country rather than a real one: what the next prior year inherits is decided
// here, and a real country's 2024 has already been checked either way.

const seed = (over: Partial<RuleSeed> = {}): RuleSeed => ({
  countryCode: "XX",
  taxYear: 2025,
  employmentType: "employee",
  regimeName: "General",
  params: { rate: 0.2 },
  sourceName: "Ministry of Examples — rates for 2025",
  sourceUrl: "https://example.gov/rates/2025",
  status: "verified",
  verifiedAt: "2026-01-01",
  assumptions: ["Everything is simple here."],
  ...over,
});

const bothSides = [seed(), seed({ employmentType: "self_employed" })];

const derive = (checked: CheckedPriorYear) =>
  priorYearVerified(bothSides, { "": { rate: 0.19 } }, checked);

const citationOf = (rules: RuleSeed[], employmentType: RuleSeed["employmentType"]) => {
  const rule = rules.find((r) => r.employmentType === employmentType);
  return { url: rule?.sourceUrl, name: rule?.sourceName };
};

// A citation is one thing: a link, and what the link reaches. Splitting it in
// two is what let a 2024 rule wear a name written for 2025's document while
// pointing at 2024's — the link was repointed and the name was left where it
// was, because nothing required them to move together.
describe("what a checked prior year cites", () => {
  it("keeps the rule's own citation where the year is published on the same page", () => {
    const rules = derive({ verifiedAt: "2026-08-31" });
    expect(rules.map((r) => r.taxYear)).toEqual([PRIOR_TAX_YEAR, PRIOR_TAX_YEAR]);
    expect(citationOf(rules, "employee")).toEqual({
      url: "https://example.gov/rates/2025",
      name: "Ministry of Examples — rates for 2025",
    });
  });

  it("moves the link and the name together when the year is published elsewhere", () => {
    const rules = derive({
      verifiedAt: "2026-08-31",
      source: bothTypes({
        url: "https://example.gov/rates/2024",
        name: "Ministry of Examples — rates for 2024",
      }),
    });
    expect(citationOf(rules, "employee")).toEqual({
      url: "https://example.gov/rates/2024",
      name: "Ministry of Examples — rates for 2024",
    });
    expect(citationOf(rules, "self_employed")).toEqual(citationOf(rules, "employee"));
  });

  // The usual case is one side reaching back and the other not: an employee's
  // scale and a trade's contributions are two documents, and it is normally the
  // second that stops publishing the older year.
  it("leaves a side the country did not repoint on its own citation", () => {
    const rules = derive({
      verifiedAt: "2026-08-31",
      source: {
        self_employed: {
          url: "https://example.gov/contributions/2024",
          name: "Insurance Board — contribution rates 2024",
        },
      },
    });
    expect(citationOf(rules, "self_employed")).toEqual({
      url: "https://example.gov/contributions/2024",
      name: "Insurance Board — contribution rates 2024",
    });
    expect(citationOf(rules, "employee")).toEqual({
      url: "https://example.gov/rates/2025",
      name: "Ministry of Examples — rates for 2025",
    });
  });

  it("lets a special regime cite its own document over the year's", () => {
    const rules = priorYearVerified(
      [seed(), seed({ regime: "special", regimeName: "Special" })],
      { "": { rate: 0.19 }, special: { rate: 0.1 } },
      {
        verifiedAt: "2026-08-31",
        source: bothTypes({
          url: "https://example.gov/rates/2024",
          name: "Ministry of Examples — rates for 2024",
        }),
        regimeSource: {
          special: {
            url: "https://example.gov/special/2024",
            name: "Ministry of Examples — the special regime in 2024",
          },
        },
      },
    );
    const special = rules.find((r) => r.regime === "special");
    expect(special?.sourceUrl).toBe("https://example.gov/special/2024");
    expect(special?.sourceName).toBe("Ministry of Examples — the special regime in 2024");
    expect(citationOf(rules, "employee").url).toBe("https://example.gov/rates/2024");
  });

  // The guarantee is the type's rather than this assertion's. If a citation
  // ever splits back into two independent halves, this directive stops
  // suppressing anything and `tsc` fails on the unused expectation — which is
  // what makes the typechecker the test here, and vitest only the messenger.
  it("will not take a citation that is only a link", () => {
    const half = {
      verifiedAt: "2026-08-31",
      source: {
        // @ts-expect-error — half a citation: a link repointed at 2024 with
        // nothing said about what it now reaches
        employee: { url: "https://example.gov/rates/2024" },
      },
    } satisfies CheckedPriorYear;
    expect(half.source.employee.url).toContain("2024");
  });
});
