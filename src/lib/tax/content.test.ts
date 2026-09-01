import { describe, expect, it } from "vitest";
import { countries, rules, type RuleSeed } from "./data";
import { countryContent, explainRule } from "./countries";
import type { TaxRuleDoc } from "./types";

// A country module now holds its own calculator, params and content, so the
// compiler polices most of what this suite used to. What is left is what types
// cannot say: that the prose is actually written — for both kinds of worker,
// and for every year, now that a year's prose may be computed from its params.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "verified",
});

describe("country page content", () => {
  it("explains every rule of every year, whichever regime and kind of worker", () => {
    for (const rule of rules) {
      const label = [rule.countryCode, rule.taxYear, rule.employmentType, rule.regime]
        .filter(Boolean)
        .join(" ");
      expect(explainRule(asDoc(rule)).mechanism.length, label).toBeGreaterThan(0);
    }
  });

  // The countries whose two years work differently — a relief one year had and
  // the other replaced, a band that did not exist yet, an allowance shaped
  // another way — must say so in prose, not only in the arithmetic beside it.
  // Pinned here so a fork cannot quietly regress to one shared text.
  const forked: [string, RuleSeed["employmentType"]][] = [
    ["IT", "employee"],
    ["IT", "self_employed"],
    ["FI", "employee"],
    ["FI", "self_employed"],
    ["NL", "employee"],
    ["LV", "employee"],
    ["SI", "employee"],
    ["SI", "self_employed"],
    ["MT", "self_employed"],
    ["SK", "employee"],
    ["NO", "employee"],
    ["NO", "self_employed"],
    ["HR", "employee"],
    ["HR", "self_employed"],
    ["AT", "employee"],
  ];
  for (const [code, et] of forked) {
    it(`${code} ${et}: each year describes its own law`, () => {
      const years = rules.filter(
        (r) => r.countryCode === code && r.employmentType === et && !r.regime,
      );
      expect(years.length).toBe(2);
      const [a, b] = years.map((r) => explainRule(asDoc(r)).mechanism);
      expect(a).not.toEqual(b);
    });
  }

  it("Italy's 2024 prose describes the payslip relief its 2025 prose must not", () => {
    const year = (y: number) =>
      explainRule(
        asDoc(
          rules.find(
            (r) =>
              r.countryCode === "IT" && r.employmentType === "employee" && r.taxYear === y,
          )!,
        ),
      ).mechanism.join(" ");
    expect(year(2024)).toMatch(/esonero/i);
    expect(year(2024)).toMatch(/trattamento integrativo/i);
    expect(year(2025)).not.toMatch(/esonero/i);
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

// A rule's label sits directly above the rate table its parameters render, so a
// percentage written into the label is a second copy of a number the params
// already hold — and a copy that stops being true the year the number moves.
// Estonia's did: "Töötaja (22% tulumaks)" headed a 2024 page whose own table
// said 20%. Prose below can carry a year ("22% from 2025, 20% before"); a title
// has no room to, so it may quote only a figure that holds in every year.
const numbersIn = (value: unknown, out: Set<number> = new Set()): Set<number> => {
  if (typeof value === "number") out.add(value);
  else if (Array.isArray(value)) value.forEach((v) => numbersIn(v, out));
  else if (value !== null && typeof value === "object")
    Object.values(value).forEach((v) => numbersIn(v, out));
  return out;
};

/**
 * Whether a set of parameters holds a figure a label quotes. Compared with a
 * tolerance because reading "32.41%" out of a label and dividing by 100 does
 * not land on the same float as writing 0.3241 — an exact test quietly skips
 * every label whose figure has more than two decimal places.
 */
const carries = (numbers: Set<number>, quoted: number) =>
  [...numbers].some((n) => Math.abs(n - quoted) < 1e-9);

const percentagesIn = (label: string) =>
  [...label.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => Number(m[1].replace(",", ".")) / 100);

/** a region the visitor can pick, as far as a title needs to know */
interface NamedRegion {
  code: string;
  name: string;
}
const regionsOf = (rule: RuleSeed) =>
  ((rule.params as { regions?: NamedRegion[] }).regions ?? []) as NamedRegion[];

/**
 * Every title a rule puts on screen, next to the parameters it is a second copy
 * of. A region's name is the same hazard as the rule's own — "Antwerp (8%)"
 * stops being true the year Antwerp charges 7 — so both are held to it, each
 * against its own slice of the parameters.
 */
const titlesOf = (rule: RuleSeed) => [
  {
    where: `"${rule.regimeName}"`,
    label: rule.regimeName,
    at: (r: RuleSeed) => r.params,
    labelIn: (r: RuleSeed) => r.regimeName,
  },
  ...regionsOf(rule).map((region) => ({
    where: `region ${region.code} "${region.name}"`,
    label: region.name,
    at: (r: RuleSeed) => regionsOf(r).find((x) => x.code === region.code),
    labelIn: (r: RuleSeed) => regionsOf(r).find((x) => x.code === region.code)?.name,
  })),
];

describe("a label against the parameters underneath it", () => {
  const titled = rules.flatMap((rule) =>
    titlesOf(rule)
      .filter((title) => percentagesIn(title.label).length > 0)
      .map((title) => ({ rule, title })),
  );

  it("has labels worth checking", () => {
    expect(titled.length).toBeGreaterThan(0);
  });

  for (const { rule, title } of titled) {
    const otherYears = rules.filter(
      (r) =>
        r.countryCode === rule.countryCode &&
        r.employmentType === rule.employmentType &&
        (r.regime ?? "") === (rule.regime ?? "") &&
        r.taxYear !== rule.taxYear,
    );
    if (otherYears.length === 0) continue;

    it(`${rule.countryCode} ${rule.taxYear} ${rule.employmentType}: ${title.where} quotes only figures every year carries`, () => {
      const mine = numbersIn(title.at(rule));
      for (const quoted of percentagesIn(title.label)) {
        // a figure the label's own parameters do not hold is prose, not a
        // second copy of anything, and nothing here can check it
        if (!carries(mine, quoted)) continue;
        for (const other of otherYears) {
          // only a label that is literally the same words in the other year is
          // claiming that year's figure too. Where each year writes its own —
          // as the regional averages do — it answers for itself, and it is a
          // label carried across years unchanged that goes stale in silence.
          if (title.labelIn(other) !== title.label) continue;
          expect(
            carries(numbersIn(title.at(other)), quoted),
            `${title.label} quotes ${quoted * 100}%, which ${other.taxYear} does not carry`,
          ).toBe(true);
        }
      }
    });
  }
});
