import { describe, expect, it } from "vitest";
import {
  availableRegions,
  calculate,
  combineBrackets,
  marginalRate,
  progressiveTax,
  selectRegion,
  selectRule,
} from "./engine";
import { rules, type RuleSeed } from "./data";
import type { Bracket, HouseholdInput, TaxRuleDoc } from "./types";

// Regions are params-as-data: a rule either offers region options or it does
// not. Picking none must reproduce the country's verified national numbers,
// and picking one must move net in the direction the region's rules imply.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: "verified",
});

const docs = rules.map(asDoc);
const ruleFor = (code: string, et: "employee" | "self_employed" = "employee") =>
  selectRule(docs, code, et, 2025)!;

const single = (grossAnnual: number, region?: string): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType: "employee",
  region,
});

describe("combineBrackets", () => {
  const stateScale: Bracket[] = [
    { upTo: 12450, rate: 0.095 },
    { upTo: 20200, rate: 0.12 },
    { upTo: null, rate: 0.225 },
  ];
  const regionScale: Bracket[] = [
    { upTo: 13362, rate: 0.085 },
    { upTo: 19004, rate: 0.107 },
    { upTo: null, rate: 0.205 },
  ];

  it("taxes the same as applying each scale separately", () => {
    for (const income of [0, 5000, 12450, 13000, 19500, 25000, 60000, 250000]) {
      expect(progressiveTax(combineBrackets(stateScale, regionScale), income)).toBeCloseTo(
        progressiveTax(stateScale, income) + progressiveTax(regionScale, income),
        6,
      );
    }
  });

  it("keeps the threshold list when both scales share thresholds", () => {
    expect(combineBrackets(stateScale, stateScale)).toEqual([
      { upTo: 12450, rate: 0.19 },
      { upTo: 20200, rate: 0.24 },
      { upTo: null, rate: 0.45 },
    ]);
  });

  it("merges the thresholds of both scales", () => {
    expect(combineBrackets(stateScale, regionScale).map((b) => b.upTo)).toEqual([
      12450, 13362, 19004, 20200, null,
    ]);
  });
});

describe("availableRegions", () => {
  it("offers autonomous communities for Spain and a church-tax choice for Germany", () => {
    for (const code of ["ES", "DE"]) {
      const regions = availableRegions(ruleFor(code));
      expect(regions.length).toBeGreaterThan(1);
      expect(regions.filter((r) => r.default)).toHaveLength(1);
    }
  });

  it("offers nothing for countries with no modeled regional variation", () => {
    for (const code of ["FR", "PT", "NL", "PL"]) {
      expect(availableRegions(ruleFor(code))).toEqual([]);
    }
  });

  it("names every region and keeps codes unique", () => {
    for (const code of ["ES", "DE"]) {
      const regions = availableRegions(ruleFor(code));
      expect(new Set(regions.map((r) => r.code)).size).toBe(regions.length);
      for (const r of regions) expect(r.name.length).toBeGreaterThan(0);
    }
  });

  it("states verification standing on every non-default region", () => {
    for (const code of ["ES", "DE"]) {
      for (const r of availableRegions(ruleFor(code)).filter((r) => !r.default)) {
        expect(r.note).toBeTruthy();
      }
    }
  });

  it("offers the same regions for historical years", () => {
    for (const code of ["ES", "DE"]) {
      expect(availableRegions(selectRule(docs, code, "employee", 2024)!).map((r) => r.code)).toEqual(
        availableRegions(ruleFor(code)).map((r) => r.code),
      );
    }
  });
});

describe("selectRegion", () => {
  const regions = [
    { code: "AVG", name: "Average", default: true },
    { code: "MD", name: "Madrid" },
  ];

  it("returns the requested region", () => {
    expect(selectRegion(regions, "MD")?.code).toBe("MD");
  });

  it("falls back to the default region for an unknown or absent code", () => {
    expect(selectRegion(regions, "ZZ")?.code).toBe("AVG");
    expect(selectRegion(regions)?.code).toBe("AVG");
  });

  it("returns undefined when a rule has no regions", () => {
    expect(selectRegion([], "MD")).toBeUndefined();
  });
});

describe("Spain — autonomous communities", () => {
  const rule = ruleFor("ES");

  it("defaults to the national average, unchanged by naming it explicitly", () => {
    const implicit = calculate(rule, single(60000));
    const explicit = calculate(rule, single(60000, "AVG"));
    expect(explicit.netAnnual).toBeCloseTo(implicit.netAnnual, 6);
  });

  it("ignores an unknown community rather than throwing", () => {
    expect(calculate(rule, single(60000, "ZZ")).netAnnual).toBeCloseTo(
      calculate(rule, single(60000)).netAnnual,
      6,
    );
  });

  it("leaves more net in Madrid than under the average scale", () => {
    expect(calculate(rule, single(60000, "MD")).netAnnual).toBeGreaterThan(
      calculate(rule, single(60000)).netAnnual,
    );
  });

  it("leaves less net in Catalonia than in Madrid", () => {
    expect(calculate(rule, single(60000, "CT")).netAnnual).toBeLessThan(
      calculate(rule, single(60000, "MD")).netAnnual,
    );
  });

  it("keeps every community within a plausible band of the average", () => {
    const base = calculate(rule, single(60000)).netAnnual;
    for (const r of availableRegions(rule)) {
      const net = calculate(rule, single(60000, r.code)).netAnnual;
      expect(Math.abs(net - base)).toBeLessThan(base * 0.1);
    }
  });

  it("applies the community scale to the self-employed too", () => {
    const se = ruleFor("ES", "self_employed");
    const madrid = calculate(se, { ...single(60000, "MD"), employmentType: "self_employed" });
    const average = calculate(se, { ...single(60000), employmentType: "self_employed" });
    expect(madrid.netAnnual).toBeGreaterThan(average.netAnnual);
  });

  it("states the chosen community and its verification standing in the notes", () => {
    const notes = calculate(rule, single(60000, "MD")).notes.join(" ");
    expect(notes).toContain("Madrid");
    expect(calculate(rule, single(60000)).notes.join(" ")).not.toContain("Madrid");
  });

  it("states the foral systems it does not model", () => {
    expect(calculate(rule, single(60000)).notes.join(" ")).toMatch(/foral|Basque|Navarr/i);
  });
});

describe("Germany — church tax", () => {
  const rule = ruleFor("DE");

  it("charges no church tax by default", () => {
    const r = calculate(rule, single(60000));
    expect(r.steps?.some((s) => /church/i.test(s.label))).toBe(false);
  });

  it("reduces net for a church member", () => {
    expect(calculate(rule, single(60000, "CH9")).netAnnual).toBeLessThan(
      calculate(rule, single(60000)).netAnnual,
    );
  });

  it("charges 8% in Bavaria against 9% elsewhere", () => {
    const base = calculate(rule, single(60000)).incomeTax;
    const at8 = calculate(rule, single(60000, "CH8")).incomeTax;
    const at9 = calculate(rule, single(60000, "CH9")).incomeTax;
    expect(at8 - base).toBeCloseTo(base * 0.08, 0);
    expect(at9 - base).toBeCloseTo(base * 0.09, 0);
  });

  it("shows church tax as its own deduction step", () => {
    const r = calculate(rule, single(60000, "CH9"));
    const step = r.steps?.find((s) => /church/i.test(s.label));
    expect(step?.kind).toBe("deduction");
    expect(step?.amount).toBeGreaterThan(0);
  });

  it("keeps gross minus all deductions equal to net", () => {
    for (const code of ["CH8", "CH9", undefined]) {
      const r = calculate(rule, single(60000, code));
      const deductions = (r.steps ?? [])
        .filter((s) => s.kind === "deduction")
        .reduce((a, s) => a + s.amount, 0);
      expect(60000 - deductions).toBeCloseTo(r.netAnnual, 6);
    }
  });

  it("charges church tax to the self-employed on the same basis", () => {
    const se = ruleFor("DE", "self_employed");
    const member = calculate(se, { ...single(60000, "CH9"), employmentType: "self_employed" });
    const none = calculate(se, { ...single(60000), employmentType: "self_employed" });
    expect(member.netAnnual).toBeLessThan(none.netAnnual);
  });

  it("states the chosen church-tax option in the notes", () => {
    expect(calculate(rule, single(60000, "CH9")).notes.join(" ")).toMatch(/church/i);
  });
});

describe("Iceland — municipalities", () => {
  const rule = () => ruleFor("IS");
  // an ordinary Icelandic salary, and one well into the top state band
  const ORDINARY = 8_500_000;
  const HIGH = 20_000_000;

  it("offers a national average and named municipalities", () => {
    const regions = availableRegions(rule());
    expect(regions.length).toBeGreaterThan(1);
    expect(regions.filter((r) => r.default)).toHaveLength(1);
    for (const r of regions.filter((r) => !r.default)) expect(r.note).toBeTruthy();
  });

  it("leaves less net in the highest-rate municipality than under the average", () => {
    expect(calculate(rule(), single(ORDINARY, "RVK")).netAnnual).toBeLessThan(
      calculate(rule(), single(ORDINARY)).netAnnual,
    );
  });

  it("leaves more net in the lowest-rate municipality", () => {
    expect(calculate(rule(), single(ORDINARY, "LOW")).netAnnual).toBeGreaterThan(
      calculate(rule(), single(ORDINARY)).netAnnual,
    );
  });

  it("charges útsvar flat while the state band rises, so only the state part changes", () => {
    // one income inside the bottom state band, one well into the top
    const spread = (region?: string) =>
      marginalRate(rule(), single(HIGH, region), 100000) -
      marginalRate(rule(), single(4_000_000, region), 100000);
    // the gap between the bottom and top marginal rate is the state bands' gap,
    // identical in every municipality because the municipal rate is flat
    expect(spread("RVK")).toBeCloseTo(spread("LOW"), 6);
    expect(spread()).toBeGreaterThan(0.1);
  });

  it("states the chosen municipality and its standing in the notes", () => {
    const notes = calculate(rule(), single(ORDINARY, "RVK")).notes.join(" ");
    expect(notes).toMatch(/Reykjav/i);
  });
});

describe("United Kingdom — Scotland", () => {
  const rule = () => ruleFor("GB");

  it("offers the rest of the UK as the default and Scotland as the alternative", () => {
    const regions = availableRegions(rule());
    expect(regions.map((r) => r.code)).toEqual(["RUK", "SCO"]);
    expect(regions.find((r) => r.default)?.code).toBe("RUK");
    expect(regions.find((r) => r.code === "SCO")?.note).toBeTruthy();
  });

  it("defaults to the rUK scale, unchanged by naming it explicitly", () => {
    expect(calculate(rule(), single(60000, "RUK")).netAnnual).toBeCloseTo(
      calculate(rule(), single(60000)).netAnnual,
      6,
    );
  });

  it("taxes £60,000 more heavily in Scotland and £30,000 less", () => {
    // the Scottish higher rate starts at £43,662 of income, the rUK one at
    // £50,270 — but below the crossover the 19% starter band wins
    expect(calculate(rule(), single(60000, "SCO")).netAnnual).toBeLessThan(
      calculate(rule(), single(60000)).netAnnual,
    );
    expect(calculate(rule(), single(30000, "SCO")).netAnnual).toBeGreaterThan(
      calculate(rule(), single(30000)).netAnnual,
    );
  });

  it("keeps National Insurance UK-wide: only income tax moves with the border", () => {
    const ruk = calculate(rule(), single(60000));
    const sco = calculate(rule(), single(60000, "SCO"));
    expect(sco.contributions[0].amount).toBeCloseTo(ruk.contributions[0].amount, 6);
    expect(sco.incomeTax).not.toBeCloseTo(ruk.incomeTax, 0);
  });

  it("applies the Scottish scale to a sole trader's profit too", () => {
    const se = ruleFor("GB", "self_employed");
    const sco = calculate(se, { ...single(60000, "SCO"), employmentType: "self_employed" });
    const ruk = calculate(se, { ...single(60000), employmentType: "self_employed" });
    expect(sco.netAnnual).toBeLessThan(ruk.netAnnual);
  });

  it("states the Scottish standing in the notes", () => {
    expect(calculate(rule(), single(60000, "SCO")).notes.join(" ")).toMatch(/Scottish/);
    expect(calculate(rule(), single(60000)).notes.join(" ")).not.toMatch(/transcribed from the 2025\/26 Scottish Budget/);
  });

  it("offers the same regions for the 2024 reconstruction", () => {
    expect(availableRegions(selectRule(docs, "GB", "employee", 2024)!).map((r) => r.code)).toEqual([
      "RUK",
      "SCO",
    ]);
  });
});

describe("Switzerland — three cantons and their capital communes", () => {
  const rule = () => ruleFor("CH");
  const household = (grossAnnual: number, region?: string): HouseholdInput => ({
    ...single(grossAnnual, region),
    maritalStatus: "married",
    spouseGrossAnnual: 0,
  });

  it("offers Zurich as the default, with Zug and Geneva alongside", () => {
    const regions = availableRegions(rule());
    expect(regions.map((r) => r.code)).toEqual(["ZH", "ZG", "GE"]);
    expect(regions.find((r) => r.default)?.code).toBe("ZH");
    for (const r of regions) expect(r.note, r.code).toBeTruthy();
  });

  it("defaults to Zurich, unchanged by naming it explicitly", () => {
    expect(calculate(rule(), single(120000, "ZH")).netAnnual).toBeCloseTo(
      calculate(rule(), single(120000)).netAnnual,
      6,
    );
  });

  // The spread the country is famous for: the same salary keeps thousands more
  // in Zug than in Zurich, and thousands less in Geneva.
  it("ranks Zug above Zurich and Zurich above Geneva on the same salary", () => {
    const zg = calculate(rule(), single(120000, "ZG")).netAnnual;
    const zh = calculate(rule(), single(120000, "ZH")).netAnnual;
    const ge = calculate(rule(), single(120000, "GE")).netAnnual;
    expect(zg).toBeGreaterThan(zh);
    expect(zh).toBeGreaterThan(ge);
  });

  it("moves the income tax with the canton and leaves the contributions alone", () => {
    const zh = calculate(rule(), single(120000));
    const ge = calculate(rule(), single(120000, "GE"));
    expect(ge.contributions[0].amount).toBeCloseTo(zh.contributions[0].amount, 6);
    expect(ge.incomeTax).toBeGreaterThan(zh.incomeTax);
  });

  it("gives a married household the relief its canton writes, whichever way round", () => {
    for (const code of ["ZH", "ZG", "GE"]) {
      expect(
        calculate(rule(), household(120000, code)).netAnnual,
        code,
      ).toBeGreaterThan(calculate(rule(), single(120000, code)).netAnnual);
    }
  });

  it("applies the cantonal scale to a sole trader's profit too", () => {
    const se = ruleFor("CH", "self_employed");
    const zg = calculate(se, { ...single(120000, "ZG"), employmentType: "self_employed" });
    const ge = calculate(se, { ...single(120000, "GE"), employmentType: "self_employed" });
    expect(zg.netAnnual).toBeGreaterThan(ge.netAnnual);
  });

  it("states the commune whose multiplier stands in, in the notes", () => {
    expect(calculate(rule(), single(120000, "ZG")).notes.join(" ")).toMatch(/city of Zug/);
    expect(calculate(rule(), single(120000)).notes.join(" ")).not.toMatch(/city of Zug/);
  });

  it("narrates the three governments apart rather than as one line", () => {
    const steps = calculate(rule(), single(120000, "GE")).steps!.map((s) => s.label);
    expect(steps).toContain("Direct federal tax");
    expect(steps).toContain("Cantonal tax (Geneva)");
    expect(steps).toContain("Communal tax (Ville de Genève)");
  });

  it("offers the same cantons for the 2024 reconstruction", () => {
    expect(availableRegions(selectRule(docs, "CH", "employee", 2024)!).map((r) => r.code)).toEqual([
      "ZH",
      "ZG",
      "GE",
    ]);
  });
});

describe("regions leave region-free countries alone", () => {
  for (const code of ["FR", "PT", "NL", "PL"]) {
    it(`${code}: a region code changes nothing`, () => {
      const rule = ruleFor(code);
      const scale = code === "PL" ? 4.26 : 1;
      expect(calculate(rule, single(60000 * scale, "MD")).netAnnual).toBeCloseTo(
        calculate(rule, single(60000 * scale)).netAnnual,
        6,
      );
    });
  }
});
