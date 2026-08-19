import { describe, expect, it } from "vitest";
import { buildPairView, crossings, pairSlug, parsePairSlug } from "./pairModel";
import { sweepGrossValues } from "./sweep";
import { DEFAULT_SNAPSHOT, type HouseholdSnapshot } from "./snapshot";
import { costOfLiving, countries, exchangeRates, rules, type RuleSeed } from "./data";
import type { Ruleset } from "./ranking";
import type { TaxRuleDoc } from "./types";

// Two countries side by side, as a function of the pair slug and the household
// snapshot. The page keeps the selectors and the layout; the alignment, the
// difference and the crossing points are all here.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "draft",
});

const allRules = rules.map(asDoc);
const ruleset: Ruleset = {
  countries,
  rules: allRules,
  exchangeRates,
  costOfLiving: costOfLiving.map((c) => ({ ...c, status: "draft" as const })),
};

const viewFor = (a: string, b: string, over: Partial<HouseholdSnapshot> = {}) =>
  buildPairView(ruleset, { ...DEFAULT_SNAPSHOT, ...over }, [a, b]);

const modelFor = (a: string, b: string, over: Partial<HouseholdSnapshot> = {}) =>
  viewFor(a, b, over).model!;

/** every ordered pair the product can route to, which is what the slugs enumerate */
const PAIRS = countries.flatMap((a) =>
  countries.filter((b) => b.code !== a.code).map((b) => [a.code, b.code] as const),
);

describe("the pair a URL names", () => {
  it("reads the two countries out of the slug", () => {
    expect(parsePairSlug("de-vs-fr")).toEqual(["DE", "FR"]);
  });

  it("round-trips whatever slug it writes", () => {
    for (const [a, b] of PAIRS) expect(parsePairSlug(pairSlug(a, b))).toEqual([a, b]);
  });

  // The slug doubles as the SEO surface, so it is written lowercase and read
  // case-insensitively rather than being two different URLs for one pair.
  it("writes the slug lowercase and reads it either way", () => {
    expect(pairSlug("DE", "FR")).toBe("de-vs-fr");
    expect(parsePairSlug("DE-vs-FR")).toEqual(["DE", "FR"]);
  });

  it("refuses a pair that is one country twice", () => {
    expect(parsePairSlug("de-vs-de")).toBeNull();
  });

  it("refuses anything that is not two country codes", () => {
    for (const slug of ["de-fr", "de-vs-", "germany-vs-france", "de-vs-fr-vs-es", ""]) {
      expect(parsePairSlug(slug), slug).toBeNull();
    }
  });
});

describe("comparing two countries", () => {
  it("computes both sides for every pair the product can route to", () => {
    for (const [a, b] of PAIRS) {
      const { model, unknown, failed } = viewFor(a, b);
      expect(unknown, `${a} vs ${b}`).toEqual([]);
      expect(failed, `${a} vs ${b}`).toEqual([]);
      expect(model, `${a} vs ${b}`).not.toBeNull();
      expect(model!.a.country.code, `${a} vs ${b}`).toBe(a);
      expect(model!.b.country.code, `${a} vs ${b}`).toBe(b);
    }
  });

  it("keeps the pair in the order the URL asked for, not in ranked order", () => {
    const forward = modelFor("DE", "FR");
    const back = modelFor("FR", "DE");
    expect([forward.a.country.code, forward.b.country.code]).toEqual(["DE", "FR"]);
    expect([back.a.country.code, back.b.country.code]).toEqual(["FR", "DE"]);
  });

  it("states the difference annually and monthly, from the left side's point of view", () => {
    const m = modelFor("DE", "FR");
    expect(m.deltaEUR).toBeCloseTo(m.a.comparedEUR - m.b.comparedEUR, 6);
    expect(m.deltaMonthlyEUR).toBeCloseTo(m.deltaEUR / 12, 6);
    expect(modelFor("FR", "DE").deltaEUR).toBeCloseTo(-m.deltaEUR, 6);
  });

  it("has nothing to compare until an income is entered", () => {
    expect(viewFor("DE", "FR", { income: "0" }).model).toBeNull();
    expect(viewFor("DE", "FR", { income: "" }).model).toBeNull();
  });

  // The page has no view switch, so a URL written in one of the ranking's other
  // views must not quietly turn its two columns into something else.
  it("answers the take-home question whatever view the URL was written in", () => {
    const asked = modelFor("DE", "FR");
    for (const view of ["cost", "gross"] as const) {
      const arrived = modelFor("DE", "FR", { view, targetNet: "20000" });
      expect(arrived.a.netEUR, view).toBeCloseTo(asked.a.netEUR, 6);
      expect(arrived.deltaEUR, view).toBeCloseTo(asked.deltaEUR, 6);
    }
  });

  it("names a country the ruleset does not have rather than showing an empty page", () => {
    const view = viewFor("DE", "XX");
    expect(view.unknown).toEqual(["XX"]);
    expect(view.model).toBeNull();
  });

  // A country whose rule throws is reported by the ranking rather than dropped,
  // and the pair view inherits that: half a comparison is not a comparison, so
  // there is no model, but the reason is still named.
  it("reports a side whose rule cannot be computed", () => {
    const broken: TaxRuleDoc[] = allRules.map((r) =>
      r.countryCode === "FR" ? { ...r, params: {} } : r,
    );
    const view = buildPairView({ ...ruleset, rules: broken }, DEFAULT_SNAPSHOT, ["DE", "FR"]);
    expect(view.model).toBeNull();
    expect(view.failed.map((f) => f.country.code)).toEqual(["FR"]);
    expect(view.failed[0].reason.length).toBeGreaterThan(0);
  });
});

describe("the aligned breakdown", () => {
  it("opens with both gross incomes and closes on both nets", () => {
    const { rows } = modelFor("DE", "FR");
    expect(rows[0].kind).toBe("gross");
    expect(rows.filter((r) => r.kind === "net")).toHaveLength(1);
    for (const row of rows) expect(row.a !== null || row.b !== null, row.label).toBe(true);
  });

  it("gives every contribution its own row, blank where the other country has no such line", () => {
    const { a, b, rows } = modelFor("DE", "FR");
    const lines = rows.filter((r) => r.kind === "contribution");
    expect(lines.map((r) => r.label)).toEqual([
      ...a.contributionsEUR.map((c) => c.name),
      ...b.contributionsEUR
        .map((c) => c.name)
        .filter((n) => !a.contributionsEUR.some((c) => c.name === n)),
    ]);
    // the two countries name their contributions differently, which is the
    // point: an unmatched line is stated as absent rather than paired off
    // against something that isn't the same thing
    expect(lines.some((r) => r.a !== null && r.b === null)).toBe(true);
    expect(lines.some((r) => r.a === null && r.b !== null)).toBe(true);
  });

  // A column is read downwards, so each amount in it has to be subtracted
  // exactly once: the itemised contributions are what the subtotal above them
  // is made of, never a further deduction after it.
  it("reconciles down each column: gross less tax and contributions is net", () => {
    for (const [a, b] of PAIRS) {
      const { rows } = modelFor(a, b);
      const at = (kind: string, side: "a" | "b") =>
        rows.filter((r) => r.kind === kind).reduce((sum, r) => sum + (r[side] ?? 0), 0);
      for (const side of ["a", "b"] as const) {
        const where = `${a} vs ${b} (${side})`;
        expect(at("gross", side) - at("tax", side) - at("subtotal", side), where).toBeCloseTo(
          at("net", side),
          6,
        );
      }
    }
  });

  it("itemises the contributions after the total they add up to, never before it", () => {
    const { rows } = modelFor("DE", "FR");
    const subtotal = rows.findIndex((r) => r.kind === "subtotal");
    const first = rows.findIndex((r) => r.kind === "contribution");
    expect(subtotal).toBeLessThan(first);
    expect(rows.findIndex((r) => r.kind === "net")).toBeGreaterThan(first);
  });

  it("counts each side's own contributions into one comparable total", () => {
    const { a, b, rows } = modelFor("DE", "FR");
    const total = rows.find((r) => r.kind === "subtotal")!;
    const sum = (lines: { amount: number }[]) => lines.reduce((s, c) => s + c.amount, 0);
    expect(total.a).toBeCloseTo(sum(a.contributionsEUR), 6);
    expect(total.b).toBeCloseTo(sum(b.contributionsEUR), 6);
  });

  it("lines up what an employer pays, where either country models it", () => {
    const employee = modelFor("DE", "FR").rows.find((r) => r.kind === "employerCost")!;
    expect(employee.a!).toBeGreaterThan(0);
    expect(employee.b!).toBeGreaterThan(0);
    // a sole trader has no employer, so the line is not invented for them
    const selfEmployed = modelFor("DE", "FR", { employmentType: "self_employed" });
    expect(selfEmployed.rows.some((r) => r.kind === "employerCost")).toBe(false);
  });

  it("adds the rent lines only once a dwelling is chosen", () => {
    expect(modelFor("DE", "FR").rows.some((r) => r.kind === "rent")).toBe(false);
    const housed = modelFor("DE", "FR", { housing: "capital-2" });
    const rent = housed.rows.find((r) => r.kind === "rent")!;
    expect(rent.a).toBeCloseTo(housed.a.rentEUR!, 6);
    expect(rent.b).toBeCloseTo(housed.b.rentEUR!, 6);
    expect(housed.deltaEUR).toBeCloseTo(housed.a.comparedEUR - housed.b.comparedEUR, 6);
  });

  it("restates both sides in EU-average prices only when that is switched on", () => {
    expect(modelFor("DE", "FR").rows.some((r) => r.kind === "compared")).toBe(false);
    const adjusted = modelFor("DE", "PL", { adjustPrices: true });
    const row = adjusted.rows.find((r) => r.kind === "compared")!;
    expect(row.a).toBeCloseTo(adjusted.a.comparedEUR, 6);
    expect(row.b).toBeCloseTo(adjusted.b.comparedEUR, 6);
    // Poland's prices are below the EU average, so its net buys more than its
    // nominal figure says — the whole point of the adjustment
    expect(row.b! / adjusted.b.netEUR).toBeGreaterThan(1);
  });
});

// The chart sits under a sentence naming a leader. Drawn on nominal net while
// that sentence compares purchasing power, it would contradict the sentence,
// and "the income where the ranking flips" would be the income where some
// other ranking flips.
describe("the curves under the headline", () => {
  const ADJUSTED = { adjustPrices: true, housing: "capital-2" } as const;

  it("draws the very figure the difference is taken on", () => {
    for (const over of [{}, { adjustPrices: true }, { housing: "capital-2" }, ADJUSTED]) {
      const m = modelFor("DE", "FR", over);
      const where = JSON.stringify(over);
      for (const [side, series] of [
        [m.a, m.series[0]],
        [m.b, m.series[1]],
      ] as const) {
        const atMyIncome = series.points.find((p) => p.x === Number(DEFAULT_SNAPSHOT.income))!;
        expect(atMyIncome.y, `${series.label} ${where}`).toBeCloseTo(side.comparedEUR, 6);
      }
    }
  });

  it("never names a leader the curves put second", () => {
    for (const [a, b] of PAIRS) {
      const m = modelFor(a, b, ADJUSTED);
      const [sa, sb] = m.series;
      const i = sa.points.findIndex((p) => p.x === Number(DEFAULT_SNAPSHOT.income));
      expect(Math.sign(sa.points[i].y - sb.points[i].y), `${a} vs ${b}`).toBe(
        Math.sign(m.deltaEUR),
      );

      // and with no crossing to change it, that lead holds across the range
      if (m.crossings.length === 0) {
        for (const [j, p] of sa.points.entries()) {
          const lead = Math.sign(p.y - sb.points[j].y);
          expect(lead === 0 || lead === Math.sign(m.deltaEUR), `${a} vs ${b} at ${p.x}`).toBe(true);
        }
      }
    }
  });

  it("gives the left column's country the left column's colour", () => {
    const forward = modelFor("DE", "FR").series;
    const back = modelFor("FR", "DE").series;
    expect(forward.map((s) => [s.key, s.colorSlot])).toEqual([
      ["DE", 0],
      ["FR", 1],
    ]);
    expect(back.map((s) => [s.key, s.colorSlot])).toEqual([
      ["FR", 0],
      ["DE", 1],
    ]);
    for (const s of forward) expect(s.badge, s.key).toBeTruthy();
  });
});

describe("where the ranking flips", () => {
  const line = (ys: number[]) => ys.map((y, i) => ({ x: i * 10, y }));

  it("finds the gross income where one curve overtakes the other", () => {
    expect(crossings(line([1, 2, 3]), line([3, 2, 1]))).toEqual([10]);
  });

  it("lands the crossing between the two samples that bracket it", () => {
    // the lines are one apart at x=0 and three apart the other way at x=10,
    // so they meet a quarter of the way along
    expect(crossings(line([0, 4]), line([1, 1]))).toEqual([2.5]);
  });

  it("reports nothing where one country leads across the whole range", () => {
    expect(crossings(line([5, 6, 7]), line([1, 2, 3]))).toEqual([]);
  });

  it("reports nothing for two curves that never part", () => {
    expect(crossings(line([1, 2, 3]), line([1, 2, 3]))).toEqual([]);
  });

  it("finds every crossing when the lead changes hands more than once", () => {
    expect(crossings(line([0, 2, 0, 2]), line([1, 1, 1, 1]))).toEqual([5, 15, 25]);
  });

  it("does not call it a crossing where the curves touch and part the same way", () => {
    expect(crossings(line([2, 1, 2]), line([1, 1, 1]))).toEqual([]);
  });

  it("puts every crossing inside the sampled range, in ascending order", () => {
    const xs = sweepGrossValues();
    for (const [a, b] of PAIRS) {
      const { crossings: xsFound } = modelFor(a, b);
      for (const x of xsFound) {
        expect(x, `${a} vs ${b}`).toBeGreaterThanOrEqual(xs[0]);
        expect(x, `${a} vs ${b}`).toBeLessThanOrEqual(xs[xs.length - 1]);
      }
      expect([...xsFound].sort((p, q) => p - q), `${a} vs ${b}`).toEqual(xsFound);
    }
  });

  // The claim a crossing makes on the page is "the ranking flips here", so the
  // test is that it does: the country ahead just before is behind just after.
  it("has the lead actually change hands at each crossing it reports", () => {
    const found = PAIRS.map(([a, b]) => ({ a, b, model: modelFor(a, b) })).filter(
      (p) => p.model.crossings.length > 0,
    );
    expect(found.length).toBeGreaterThan(0);

    for (const { a, b, model } of found) {
      const [sa, sb] = model.series;
      // read off the drawn line rather than the nearest sample: the samples are
      // €5,000 apart, and a crossing sits between two of them
      const at = (points: { x: number; y: number }[], x: number) => {
        const i = Math.max(1, points.findIndex((p) => p.x >= x));
        const [p0, p1] = [points[i - 1], points[i]];
        return p0.y + ((x - p0.x) / (p1.x - p0.x)) * (p1.y - p0.y);
      };
      const leadAt = (x: number) => Math.sign(at(sa.points, x) - at(sb.points, x));
      for (const x of model.crossings) {
        const where = `${a} vs ${b} at ${Math.round(x)}`;
        expect(leadAt(x - 1), where).not.toBe(leadAt(x + 1));
      }
    }
  });
});
