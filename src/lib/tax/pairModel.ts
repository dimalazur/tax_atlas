import { adjustForPrices } from "./cost";
import { rankCountries, type RankedCountry, type RankingFailure, type Ruleset } from "./ranking";
import type { HouseholdSnapshot } from "./snapshot";
import { buildSweepSeries, sweepHouseholdFor, type ModelSeries } from "./sweep";

/** the URL form of a pair — "de-vs-fr" — which doubles as the SEO surface */
export const pairSlug = (a: string, b: string) => `${a}-vs-${b}`.toLowerCase();

/** the two countries a slug names, or null for anything that is not a pair of them */
export function parsePairSlug(slug: string): [string, string] | null {
  const m = /^([A-Za-z]{2})-vs-([A-Za-z]{2})$/.exec(slug);
  if (!m) return null;
  const [a, b] = [m[1].toUpperCase(), m[2].toUpperCase()];
  return a === b ? null : [a, b];
}

/**
 * What one row of the side-by-side table is, which decides how it is drawn and
 * what it may be summed with. `compared` is the figure the ranking sorts on
 * once the price adjustment restates it.
 */
export type PairRowKind =
  | "gross"
  | "tax"
  | "contribution"
  | "subtotal"
  | "net"
  | "rent"
  | "afterRent"
  | "compared"
  | "employerCost";

export interface PairRow {
  label: string;
  kind: PairRowKind;
  /** the amount in euro on each side; null where that country has no such line */
  a: number | null;
  b: number | null;
}

export interface PairModel {
  /** the left side, which is the country the slug names first */
  a: RankedCountry;
  b: RankedCountry;
  rows: PairRow[];
  /** the left side's compared figure less the right's — positive when the left keeps more */
  deltaEUR: number;
  /** the same difference per month, which is how a salary decision is usually felt */
  deltaMonthlyEUR: number;
  /** one line per country, of the same figure the difference above is taken on */
  series: ModelSeries[];
  /** the gross incomes, in euro, where those two lines swap places */
  crossings: number[];
}

export interface PairView {
  /** null unless both sides computed: half a comparison is not a comparison */
  model: PairModel | null;
  /** the codes the ruleset has no country for */
  unknown: string[];
  /** countries whose rules could not be computed, named rather than dropped */
  failed: RankingFailure[];
}

/**
 * Where two lines swap places, by linear interpolation between the samples
 * that bracket each swap. A touch that leaves the lead where it was is not a
 * crossing: the claim the page makes is that the ranking flips here.
 */
export function crossings(a: { x: number; y: number }[], b: { x: number; y: number }[]): number[] {
  const gap = (i: number) => a[i].y - b[i].y;
  const found: number[] = [];
  let lead = Math.sign(gap(0));

  for (let i = 1; i < Math.min(a.length, b.length); i++) {
    const side = Math.sign(gap(i));
    if (side === 0 || side === lead) continue;
    if (lead !== 0) {
      const [d0, d1] = [gap(i - 1), gap(i)];
      found.push(a[i - 1].x + (d0 / (d0 - d1)) * (a[i].x - a[i - 1].x));
    }
    lead = side;
  }

  return found;
}

/** the itemised table, aligned line by line, that the two columns are drawn from */
function alignRows(a: RankedCountry, b: RankedCountry, adjustPrices: boolean): PairRow[] {
  const amount = (side: RankedCountry, name: string) =>
    side.contributionsEUR.find((c) => c.name === name)?.amount ?? null;
  const total = (side: RankedCountry) =>
    side.contributionsEUR.reduce((sum, c) => sum + c.amount, 0);

  // Contribution names are each country's own — a German pension line and a
  // French CSG are not the same thing — so lines pair up only where the names
  // do, and an unmatched line states that the other country has none rather
  // than being set opposite something it does not correspond to.
  const names = [
    ...a.contributionsEUR.map((c) => c.name),
    ...b.contributionsEUR.map((c) => c.name).filter((n) => amount(a, n) === null),
  ];

  // The subtotal comes before the lines it is made of, so that reading the
  // column downwards subtracts each amount exactly once: the named lines are
  // what the total is composed of, not further deductions after it.
  const rows: PairRow[] = [
    { label: "Gross household income", kind: "gross", a: a.grossEUR, b: b.grossEUR },
    { label: "Income tax", kind: "tax", a: a.incomeTaxEUR, b: b.incomeTaxEUR },
    { label: "Social contributions", kind: "subtotal", a: total(a), b: total(b) },
    ...names.map(
      (name): PairRow => ({
        label: name,
        kind: "contribution",
        a: amount(a, name),
        b: amount(b, name),
      }),
    ),
    { label: "Net take-home", kind: "net", a: a.netEUR, b: b.netEUR },
  ];

  if (a.rentEUR !== undefined || b.rentEUR !== undefined) {
    rows.push(
      { label: "Rent", kind: "rent", a: a.rentEUR ?? null, b: b.rentEUR ?? null },
      {
        label: "Left after housing",
        kind: "afterRent",
        a: a.netEUR - (a.rentEUR ?? 0),
        b: b.netEUR - (b.rentEUR ?? 0),
      },
    );
  }

  if (adjustPrices) {
    rows.push({
      label: "In EU-average prices",
      kind: "compared",
      a: a.comparedEUR,
      b: b.comparedEUR,
    });
  }

  if (a.employerCostEUR !== null || b.employerCostEUR !== null) {
    rows.push({
      label: "Total employer cost",
      kind: "employerCost",
      a: a.employerCostEUR,
      b: b.employerCostEUR,
    });
  }

  return rows;
}

/**
 * One pair page's whole content for one household. The ranking does the per
 * country arithmetic, so the two sides are computed exactly as their cards on
 * the comparison page are; what is added here is the alignment between them,
 * the difference, and where along the salary range it changes sign.
 */
export function buildPairView(
  ruleset: Ruleset,
  snapshot: HouseholdSnapshot,
  codes: [string, string],
): PairView {
  const unknown = codes.filter((code) => !ruleset.countries.some((c) => c.code === code));
  if (unknown.length > 0) return { model: null, unknown, failed: [] };

  const sides = codes.map((code) => ruleset.countries.find((c) => c.code === code)!);
  // The pair view asks one question — what each of two countries leaves this
  // household — and offers no switch to ask another, so it states which of the
  // ranking's views it is rather than inheriting whichever one a shared URL
  // happened to be written in.
  const { ranked, failed } = rankCountries(
    { ...ruleset, countries: sides },
    { ...snapshot, view: "net" },
  );

  const [a, b] = codes.map((code) => ranked.find((r) => r.country.code === code));
  if (!a || !b) return { model: null, unknown: [], failed };

  // The curves carry the same adjustments the headline does. Drawn on nominal
  // net while the difference above them is taken on purchasing power, the chart
  // would contradict the sentence it sits under, and the income where the
  // ranking flips would be the income where some other ranking flips.
  const compare = (side: RankedCountry) => (net: number) =>
    adjustForPrices(
      net - (side.rentEUR ?? 0),
      snapshot.adjustPrices ? side.priceLevel : undefined,
    );

  const series = buildSweepSeries(
    [a.country, b.country],
    ruleset.rules,
    ruleset.exchangeRates,
    sweepHouseholdFor(snapshot, ruleset.exchangeRates),
  ).map((s): ModelSeries => {
    const restate = compare(s.index === 0 ? a : b);
    return {
      key: s.country.code,
      label: s.country.name,
      badge: s.country.flag,
      colorSlot: s.index,
      points: s.points.map((p) => ({ x: p.x, y: restate(p.y) })),
    };
  });

  return {
    model: {
      a,
      b,
      rows: alignRows(a, b, snapshot.adjustPrices),
      deltaEUR: a.comparedEUR - b.comparedEUR,
      deltaMonthlyEUR: (a.comparedEUR - b.comparedEUR) / 12,
      series,
      crossings: series.length === 2 ? crossings(series[0].points, series[1].points) : [],
    },
    unknown: [],
    failed,
  };
}
