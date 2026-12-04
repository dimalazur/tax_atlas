import { describe, expect, it } from "vitest";
import {
  STALE_AFTER_DAYS,
  ageInDays,
  buildSeedDocuments,
  isStale,
  toRuleDoc,
  toRuleDocs,
} from "./provenance";
import { RULES_TRANSCRIBED_AT, costOfLiving, countries, exchangeRates, rules } from "./data";
import { PRIOR_TAX_YEAR, priorYear } from "./countries/history";
import type { RuleSeed, TaxRuleDoc } from "./types";

const seed = (over: Partial<RuleSeed> = {}): RuleSeed => ({
  countryCode: "XX",
  taxYear: 2025,
  employmentType: "employee",
  regimeName: "General",
  params: { rate: 0.2 },
  sourceName: "Ministry of Examples",
  sourceUrl: "https://example.gov/tax",
  assumptions: [],
  ...over,
});

const build = (over: Partial<RuleSeed> = {}) =>
  buildSeedDocuments({
    countries: [],
    rules: [seed(over)],
    costOfLiving: [],
    exchangeRates: [],
    defaultVerifiedAt: "2026-08-17",
  }).rules[0];

describe("seed status defaulting", () => {
  it("treats an unstated status as a draft", () => {
    expect(build().status).toBe("draft");
  });

  it("keeps a status the seed states", () => {
    expect(build({ status: "verified" }).status).toBe("verified");
    expect(build({ status: "draft" }).status).toBe("draft");
  });

  it("carries the seed's own fields through untouched", () => {
    const doc = build({ regime: "beckham", assumptions: ["one"] });
    expect(doc.regime).toBe("beckham");
    expect(doc.assumptions).toEqual(["one"]);
    expect(doc.sourceUrl).toBe("https://example.gov/tax");
  });
});

describe("verification dates", () => {
  it("falls back to the seed run's date when the rule states none", () => {
    expect(build().verifiedAt).toBe("2026-08-17");
  });

  it("keeps the date a rule states for itself", () => {
    expect(build({ verifiedAt: "2026-02-03" }).verifiedAt).toBe("2026-02-03");
  });

  it("keeps that date whatever the rule's standing is", () => {
    expect(build({ status: "verified", verifiedAt: "2026-02-03" }).verifiedAt).toBe("2026-02-03");
  });
});

describe("a reconstructed prior year", () => {
  it("is dated from the seed run, never from its source rule", () => {
    const [reconstructed] = buildSeedDocuments({
      countries: [],
      rules: priorYear([seed({ status: "verified", verifiedAt: "2026-02-03" })], { "": {} }),
      costOfLiving: [],
      exchangeRates: [],
      defaultVerifiedAt: RULES_TRANSCRIBED_AT,
    }).rules;
    expect(reconstructed.taxYear).toBe(PRIOR_TAX_YEAR);
    expect(reconstructed.status).toBe("draft");
    expect(reconstructed.verifiedAt).toBe(RULES_TRANSCRIBED_AT);
  });
});

describe("buildSeedDocuments over the real seed data", () => {
  const docs = buildSeedDocuments({
    countries,
    rules,
    costOfLiving,
    exchangeRates,
    defaultVerifiedAt: RULES_TRANSCRIBED_AT,
  });

  it("produces one complete rule document per seeded rule", () => {
    expect(docs.rules).toHaveLength(rules.length);
    for (const r of docs.rules) {
      const where = `${r.countryCode} ${r.employmentType}`;
      expect(Number.isFinite(Date.parse(r.verifiedAt)), where).toBe(true);
      expect(["draft", "verified", "stale", "unreviewed"]).toContain(r.status);
      expect(r.sourceUrl.length).toBeGreaterThan(0);
    }
  });

  it("cites a document for every rule, never an authority's front door", () => {
    const frontDoors = docs.rules
      .filter((r) => new URL(r.sourceUrl).pathname === "/")
      .map(
        (r) =>
          `${r.countryCode}${r.regime ? `:${r.regime}` : ""} ${r.taxYear} ${r.employmentType}: ${r.sourceUrl}`,
      );
    expect(frontDoors).toEqual([]);
  });

  const DATED_BY_SOMETHING_ELSE: Record<string, string> = {
    "AT::employee": "the 2025 edition of the Steuerbuch, for the 2024 assessment — it says Veranlagung 2024",
    "BE::employee": "aanslagjaar 2025 is Belgium's name for income year 2024, which is this rule's year",
  };

  it("never lets a prior year carry a name dated later than the year it describes", () => {
    const key = (r: TaxRuleDoc) => `${r.countryCode}:${r.regime ?? ""}:${r.employmentType}`;
    const borrowed = docs.rules
      .filter((r) => r.taxYear === PRIOR_TAX_YEAR && !DATED_BY_SOMETHING_ELSE[key(r)])
      .filter((r) =>
        [...r.sourceName.matchAll(/\b(20\d{2})\b/g)].some((m) => Number(m[1]) > r.taxYear),
      )
      .map((r) => `${key(r)} — ${r.sourceName}`);
    expect(borrowed).toEqual([]);
  });

  it("makes a verified rule name the day it was checked instead of inheriting one", () => {
    const verified = rules.filter((r) => r.status === "verified");
    expect(verified.length).toBeGreaterThan(0);
    for (const r of verified) {
      const where = `${r.countryCode} ${r.employmentType}`;
      expect(Number.isFinite(Date.parse(r.verifiedAt ?? "")), where).toBe(true);
    }
  });

  it("leaves no prior year still standing as a draft", () => {
    expect(docs.rules.filter((r) => r.taxYear === PRIOR_TAX_YEAR && r.status === "draft")).toEqual(
      [],
    );
  });

  it("lets a checked prior year name the day it was checked", () => {
    const checked = docs.rules.filter(
      (r) => r.taxYear === PRIOR_TAX_YEAR && r.status === "verified",
    );
    expect(checked.length).toBeGreaterThan(0);
    for (const r of checked) {
      const where = `${r.countryCode} ${r.employmentType}`;
      expect(Date.parse(r.verifiedAt), where).toBeGreaterThan(Date.parse(RULES_TRANSCRIBED_AT));
    }
  });

  it("marks a rule verified only where a fixture in fixtures.test.ts backs it", () => {
    const verified = docs.rules
      .filter((r) => r.status === "verified")
      .map(
        (r) =>
          `${r.countryCode}${r.regime ? `:${r.regime}` : ""} ${r.taxYear} ${r.employmentType}`,
      )
      .sort();
    expect(verified).toEqual([
      "AT 2024 employee",
      "AT 2024 self_employed",
      "AT 2025 employee",
      "AT 2025 self_employed",
      "BE 2024 employee",
      "BE 2024 self_employed",
      "BE 2025 employee",
      "BE 2025 self_employed",
      "BG 2024 employee",
      "BG 2024 self_employed",
      "BG 2025 employee",
      "BG 2025 self_employed",
      "CH 2024 employee",
      "CH 2024 self_employed",
      "CH 2025 employee",
      "CH 2025 self_employed",
      "CY 2024 employee",
      "CY 2024 self_employed",
      "CY 2025 employee",
      "CY 2025 self_employed",
      "CZ 2024 employee",
      "CZ 2024 self_employed",
      "CZ 2025 employee",
      "CZ 2025 self_employed",
      "DE 2024 employee",
      "DE 2024 self_employed",
      "DE 2025 employee",
      "DE 2025 self_employed",
      "DK 2024 employee",
      "DK 2024 self_employed",
      "DK 2025 employee",
      "DK 2025 self_employed",
      "EE 2024 employee",
      "EE 2024 self_employed",
      "EE 2025 employee",
      "EE 2025 self_employed",
      "ES 2024 employee",
      "ES 2024 self_employed",
      "ES 2025 employee",
      "ES 2025 self_employed",
      "ES:beckham 2024 employee",
      "ES:beckham 2025 employee",
      "FI 2024 employee",
      "FI 2024 self_employed",
      "FI 2025 employee",
      "FI 2025 self_employed",
      "FR 2024 employee",
      "FR 2024 self_employed",
      "FR 2025 employee",
      "FR 2025 self_employed",
      "GB 2024 employee",
      "GB 2024 self_employed",
      "GB 2025 employee",
      "GB 2025 self_employed",
      "GR 2024 employee",
      "GR 2024 self_employed",
      "GR 2025 employee",
      "GR 2025 self_employed",
      "HR 2024 employee",
      "HR 2024 self_employed",
      "HR 2025 employee",
      "HR 2025 self_employed",
      "HU 2024 employee",
      "HU 2024 self_employed",
      "HU 2025 employee",
      "HU 2025 self_employed",
      "IE 2024 employee",
      "IE 2024 self_employed",
      "IE 2025 employee",
      "IE 2025 self_employed",
      "IS 2024 employee",
      "IS 2024 self_employed",
      "IS 2025 employee",
      "IS 2025 self_employed",
      "IT 2024 employee",
      "IT 2024 self_employed",
      "IT 2025 employee",
      "IT 2025 self_employed",
      "LT 2024 employee",
      "LT 2024 self_employed",
      "LT 2025 employee",
      "LT 2025 self_employed",
      "LU 2024 employee",
      "LU 2024 self_employed",
      "LU 2025 employee",
      "LU 2025 self_employed",
      "LV 2024 employee",
      "LV 2024 self_employed",
      "LV 2025 employee",
      "LV 2025 self_employed",
      "MT 2024 employee",
      "MT 2024 self_employed",
      "MT 2025 employee",
      "MT 2025 self_employed",
      "NL 2024 employee",
      "NL 2024 self_employed",
      "NL 2025 employee",
      "NL 2025 self_employed",
      "NL:ruling30 2024 employee",
      "NL:ruling30 2025 employee",
      "NO 2024 employee",
      "NO 2024 self_employed",
      "NO 2025 employee",
      "NO 2025 self_employed",
      "PL 2024 employee",
      "PL 2024 self_employed",
      "PL 2025 employee",
      "PL 2025 self_employed",
      "PL:ryczalt 2024 self_employed",
      "PL:ryczalt 2025 self_employed",
      "PT 2024 employee",
      "PT 2024 self_employed",
      "PT 2025 employee",
      "PT 2025 self_employed",
      "PT:ifici 2024 employee",
      "PT:ifici 2025 employee",
      "RO 2024 employee",
      "RO 2024 self_employed",
      "RO 2025 employee",
      "RO 2025 self_employed",
      "SE 2024 employee",
      "SE 2024 self_employed",
      "SE 2025 employee",
      "SE 2025 self_employed",
      "SI 2024 employee",
      "SI 2024 self_employed",
      "SI 2025 employee",
      "SI 2025 self_employed",
      "SK 2024 employee",
      "SK 2024 self_employed",
      "SK 2025 employee",
      "SK 2025 self_employed",
    ]);
  });

  it("seeds cost-of-living rows as drafts — they are estimates, not verified law", () => {
    expect(docs.costOfLiving).toHaveLength(costOfLiving.length);
    for (const c of docs.costOfLiving) expect(c.status).toBe("draft");
  });

  it("passes countries and exchange rates through as they are written", () => {
    expect(docs.countries).toEqual(countries);
    expect(docs.exchangeRates).toEqual(exchangeRates);
  });
});

describe("staleness policy", () => {
  const now = Date.parse("2026-08-18");
  const daysAgo = (n: number) => new Date(now - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  it("is the six-month window the product documents", () => {
    expect(STALE_AFTER_DAYS).toBe(180);
  });

  it("counts a rule's age from the day a person last checked it", () => {
    expect(ageInDays(daysAgo(30), now)).toBe(30);
    expect(ageInDays(daysAgo(0), now)).toBe(0);
  });

  it("never reports a negative age for a date in the future", () => {
    expect(ageInDays(daysAgo(-5), now)).toBe(0);
  });

  it("flags a verified rule checked longer ago than the window", () => {
    expect(isStale({ status: "verified", verifiedAt: daysAgo(200) }, now)).toBe(true);
  });

  it("leaves a verified rule inside the window alone", () => {
    expect(isStale({ status: "verified", verifiedAt: daysAgo(179) }, now)).toBe(false);
  });

  it("gives the last day of the window to the rule, not to the job", () => {
    expect(isStale({ status: "verified", verifiedAt: daysAgo(180) }, now)).toBe(false);
  });

  it("only verification goes stale — a draft was never a claim to begin with", () => {
    for (const status of ["draft", "stale", "unreviewed"] as const) {
      expect(isStale({ status, verifiedAt: daysAgo(400) }, now)).toBe(false);
    }
  });

  it("ignores a verification date it cannot read", () => {
    expect(isStale({ status: "verified", verifiedAt: "not a date" }, now)).toBe(false);
  });
});

describe("stored rules crossing back out of the database", () => {
  const stored = {
    _id: "abc123",
    _creationTime: 1_700_000_000_000,
    countryCode: "DE",
    taxYear: 2025,
    employmentType: "employee" as const,
    regimeName: "Angestellt",
    params: { zones: [] },
    sourceName: "BMF",
    sourceUrl: "https://bmf.de",
    verifiedAt: "2026-08-17",
    status: "verified" as const,
    assumptions: [],
  };

  it("becomes a rule document the engine accepts", () => {
    const doc: TaxRuleDoc = toRuleDoc(stored);
    expect(doc.countryCode).toBe("DE");
    expect(doc.status).toBe("verified");
  });

  it("leaves the database's own bookkeeping fields behind", () => {
    expect(toRuleDoc(stored)).not.toHaveProperty("_id");
    expect(toRuleDoc(stored)).not.toHaveProperty("_creationTime");
  });

  it("converts a whole collection", () => {
    expect(toRuleDocs([stored, { ...stored, countryCode: "FR" }]).map((r) => r.countryCode)).toEqual(
      ["DE", "FR"],
    );
  });
});
