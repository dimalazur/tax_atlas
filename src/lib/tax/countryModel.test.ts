import { describe, expect, it } from "vitest";
import { buildCountryModel, readCountryModel } from "./countryModel";
import { explainRule } from "./countries";
import { selectRule } from "./engine";
import { DEFAULT_SNAPSHOT, type HouseholdSnapshot } from "./snapshot";
import { SWEEP_GROSS_MAX, SWEEP_GROSS_MIN, SWEEP_STEP } from "./sweep";
import { countries, exchangeRates, rules, type RuleSeed } from "./data";
import type { TaxRuleDoc } from "./types";

// One country page's whole content, as a function of the rule and the household
// snapshot. The page keeps state and rendering; everything numeric is here.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "draft",
});

const allRules = rules.map(asDoc);
const countryOf = (code: string) => countries.find((c) => c.code === code)!;

const modelFor = (code: string, over: Partial<HouseholdSnapshot> = {}) => {
  const snapshot = { ...DEFAULT_SNAPSHOT, ...over };
  const country = countryOf(code);
  const rule =
    selectRule(
      allRules,
      code,
      snapshot.employmentType,
      snapshot.taxYear ? Number(snapshot.taxYear) : undefined,
      snapshot.regimes[code],
    ) ?? selectRule(allRules, code, snapshot.employmentType);
  return buildCountryModel({ country, rule: rule!, rules: allRules, rates: exchangeRates, snapshot });
};

const SAMPLES = Math.floor((SWEEP_GROSS_MAX - SWEEP_GROSS_MIN) / SWEEP_STEP) + 1;

describe("building a country page", () => {
  it("computes a model for every country the product lists", () => {
    for (const c of countries) {
      const model = modelFor(c.code);
      expect(model, c.code).not.toBeNull();
      expect(model!.result.netAnnual, c.code).toBeGreaterThan(0);
      expect(model!.effectiveRate, c.code).toBeGreaterThan(0);
      expect(model!.effectiveRate, c.code).toBeLessThan(1);
    }
  });

  it("has nothing to compute until an income is entered", () => {
    expect(modelFor("DE", { income: "0" })).toBeNull();
    expect(modelFor("DE", { income: "" })).toBeNull();
  });

  it("narrates the computation from gross to net", () => {
    const model = modelFor("DE")!;
    const steps = model.result.steps!;
    expect(steps[0].amount).toBeCloseTo(model.grossTotal, 6);
    expect(steps.at(-1)!.amount).toBeCloseTo(model.result.netAnnual, 6);
    const deducted = steps.filter((s) => s.kind === "deduction").reduce((a, s) => a + s.amount, 0);
    expect(model.grossTotal - deducted).toBeCloseTo(model.result.netAnnual, 6);
  });

  it("works in the country's own currency, whatever the visitor typed", () => {
    const pln = modelFor("PL")!;
    expect(pln.localFactor).toBeGreaterThan(1);
    expect(pln.grossLocal).toBeCloseTo(60000 * pln.localFactor, 6);

    const typedInZloty = modelFor("PL", { currency: "PLN" })!;
    expect(typedInZloty.grossLocal).toBeCloseTo(60000, 6);
  });

  it("counts a spouse's income into the household total only once married", () => {
    expect(modelFor("DE", { spouseIncome: "30000" })!.grossTotal).toBeCloseTo(60000, 6);
    expect(
      modelFor("DE", { spouseIncome: "30000", maritalStatus: "married" })!.grossTotal,
    ).toBeCloseTo(90000, 6);
  });
});

describe("the charts a country page draws", () => {
  it("samples the whole salary range for both rate lines", () => {
    const { rateSeries } = modelFor("DE")!;
    expect(rateSeries.map((s) => s.key)).toEqual(["effective", "marginal"]);
    for (const s of rateSeries) {
      expect(s.points).toHaveLength(SAMPLES);
      expect(s.points.every((p, i) => i === 0 || p.x > s.points[i - 1].x)).toBe(true);
    }
  });

  it("scales the sampled range into the country's currency", () => {
    const de = modelFor("DE")!;
    const pl = modelFor("PL")!;
    expect(de.rateSeries[0].points[0].x).toBeCloseTo(SWEEP_GROSS_MIN, 6);
    expect(pl.rateSeries[0].points[0].x).toBeCloseTo(SWEEP_GROSS_MIN * pl.localFactor, 6);
  });

  it("gives each country an employee line and a self-employed line", () => {
    for (const c of countries) {
      const { regimeSeries } = modelFor(c.code)!;
      expect(regimeSeries.map((s) => s.key).sort(), c.code).toEqual([
        "employee",
        "self_employed",
      ]);
      for (const s of regimeSeries) expect(s.points, c.code).toHaveLength(SAMPLES);
    }
  });

  it("keeps a series' colour with the thing it means, not with its position", () => {
    const asEmployee = modelFor("DE")!.regimeSeries;
    const asSelfEmployed = modelFor("DE", { employmentType: "self_employed" })!.regimeSeries;
    const slotOf = (series: typeof asEmployee, key: string) =>
      series.find((s) => s.key === key)!.colorSlot;
    expect(slotOf(asEmployee, "employee")).toBe(slotOf(asSelfEmployed, "employee"));
    expect(slotOf(asEmployee, "self_employed")).toBe(slotOf(asSelfEmployed, "self_employed"));
  });

  it("draws a rising effective rate that never overtakes the marginal one at the top", () => {
    const [effective, marginal] = modelFor("DE")!.rateSeries;
    expect(effective.points.at(-1)!.y).toBeGreaterThan(effective.points[0].y);
    expect(effective.points.at(-1)!.y).toBeLessThanOrEqual(marginal.points.at(-1)!.y + 0.000001);
  });
});

describe("last year beside this year", () => {
  it("states the difference in the country's own currency", () => {
    const priored = countries
      .map((c) => modelFor(c.code)!)
      .filter((m) => m.priorYear);
    expect(priored.length).toBeGreaterThan(0);
    for (const m of priored) {
      expect(m.priorYear!.delta).toBeCloseTo(m.result.netAnnual - m.priorYear!.net, 6);
    }
  });

  it("offers no percentage where last year's net was nothing", () => {
    for (const c of countries) {
      const { priorYear } = modelFor(c.code)!;
      if (!priorYear) continue;
      if (priorYear.net === 0) expect(priorYear.share, c.code).toBeNull();
      else expect(priorYear.share, c.code).toBeCloseTo(priorYear.delta / priorYear.net, 6);
    }
  });

  it("compares against the year before, or against nothing at all", () => {
    for (const c of countries) {
      const model = modelFor(c.code)!;
      const rule = selectRule(allRules, c.code, "employee")!;
      if (model.priorYear) expect(model.priorYear.year, c.code).toBe(rule.taxYear - 1);
    }
  });
});

describe("explaining one rule", () => {
  it("explains every country's general system for both kinds of worker", () => {
    for (const c of countries) {
      for (const et of ["employee", "self_employed"] as const) {
        const rule = selectRule(allRules, c.code, et)!;
        const explanation = explainRule(rule);
        expect(explanation.regimeSpecific, `${c.code} ${et}`).toBe(false);
        expect(explanation.mechanism.length, `${c.code} ${et}`).toBeGreaterThan(0);
        expect(explanation.parameters.length, `${c.code} ${et}`).toBeGreaterThan(0);
      }
    }
  });

  it("lets a special regime replace the explanation, table and parameters together", () => {
    const regimeRules = allRules.filter((r) => r.regime);
    expect(regimeRules.length).toBeGreaterThan(0);
    for (const rule of regimeRules) {
      const regime = explainRule(rule);
      const general = explainRule(selectRule(allRules, rule.countryCode, rule.employmentType)!);
      expect(regime.regimeSpecific, rule.regimeName).toBe(true);
      expect(regime.mechanism, rule.regimeName).not.toEqual(general.mechanism);
      expect(regime.parameters, rule.regimeName).not.toEqual(general.parameters);
    }
  });

  it("passes the chosen region through to the country's own rate table", () => {
    // Sweden's rate table names the municipality, so its region reaches the content
    const rule = selectRule(allRules, "SE", "employee")!;
    const regions = (rule.params as { regions: { code: string; name: string }[] }).regions;
    for (const region of regions) {
      const table = explainRule(rule, region.code).bracketTable!;
      expect(table.rows.some((row) => row.range.includes(region.name))).toBe(true);
    }
    expect(explainRule(rule, "nowhere").bracketTable).toEqual(
      explainRule(rule, regions.find((r) => r.code === "AVG")!.code).bracketTable,
    );
  });
});

// A country page that throws takes the whole page with it — a white screen
// where a stale parameter should have been named. So the page asks for the
// model through a reader that contains the failure and explains it.
describe("a country page whose rule cannot be computed", () => {
  const inputFor = (rule: TaxRuleDoc) => ({
    country: countryOf(rule.countryCode),
    rule,
    rules: allRules,
    rates: exchangeRates,
    snapshot: DEFAULT_SNAPSHOT,
  });

  it("hands back a model and no problem where the rule computes", () => {
    const rule = selectRule(allRules, "DE", "employee")!;
    const outcome = readCountryModel(inputFor(rule));
    expect(outcome.problem).toBeNull();
    expect(outcome.model!.result.netAnnual).toBeGreaterThan(0);
  });

  it("names the missing parameter rather than throwing", () => {
    const stale = structuredClone(selectRule(allRules, "DE", "employee")!);
    delete (stale.params as Record<string, unknown>).zones;
    const outcome = readCountryModel(inputFor(stale));
    expect(outcome.model).toBeNull();
    expect(outcome.problem).toContain("zones");
    expect(outcome.problem).toContain("this build");
  });

  // Not every mismatch throws. A parameter the build has dropped is read by
  // nobody, so the arithmetic completes and returns a figure computed from a
  // parameter set the calculator was not written for — which is worse than a
  // crash, because nothing about it looks wrong.
  it("refuses a mismatch that would have computed anyway", () => {
    const stale = structuredClone(selectRule(allRules, "DE", "employee")!);
    (stale.params as Record<string, unknown>).abolishedSurcharge = 0.055;
    const outcome = readCountryModel(inputFor(stale));
    expect(outcome.model).toBeNull();
    expect(outcome.problem).toContain("abolishedSurcharge");
  });

  it("still reports a failure it cannot explain, rather than swallowing it", () => {
    const rule = selectRule(allRules, "DE", "employee")!;
    const outcome = readCountryModel({
      ...inputFor(rule),
      rule: { ...rule, countryCode: "ZZ" },
    });
    expect(outcome.model).toBeNull();
    expect(outcome.problem).not.toBeNull();
  });

  it("reports no problem where there is simply nothing to compute yet", () => {
    const rule = selectRule(allRules, "DE", "employee")!;
    const outcome = readCountryModel({
      ...inputFor(rule),
      snapshot: { ...DEFAULT_SNAPSHOT, income: "0" },
    });
    expect(outcome.model).toBeNull();
    expect(outcome.problem).toBeNull();
  });
});
