import { adjustForPrices } from "./cost";
import { rankCountries, type RankedCountry, type RankingFailure, type Ruleset } from "./ranking";
import type { HouseholdSnapshot } from "./snapshot";
import { buildSweepSeries, sweepHouseholdFor, type ModelSeries } from "./sweep";

export const pairSlug = (a: string, b: string) => `${a}-vs-${b}`.toLowerCase();

export function parsePairSlug(slug: string): [string, string] | null {
  const m = /^([A-Za-z]{2})-vs-([A-Za-z]{2})$/.exec(slug);
  if (!m) return null;
  const [a, b] = [m[1].toUpperCase(), m[2].toUpperCase()];
  return a === b ? null : [a, b];
}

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
  a: number | null;
  b: number | null;
}

export interface PairModel {
  a: RankedCountry;
  b: RankedCountry;
  rows: PairRow[];
  deltaEUR: number;
  deltaMonthlyEUR: number;
  series: ModelSeries[];
  crossings: number[];
}

export interface PairView {
  model: PairModel | null;
  unknown: string[];
  failed: RankingFailure[];
}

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

function alignRows(a: RankedCountry, b: RankedCountry, adjustPrices: boolean): PairRow[] {
  const amount = (side: RankedCountry, name: string) =>
    side.contributionsEUR.find((c) => c.name === name)?.amount ?? null;
  const total = (side: RankedCountry) =>
    side.contributionsEUR.reduce((sum, c) => sum + c.amount, 0);

  const names = [
    ...a.contributionsEUR.map((c) => c.name),
    ...b.contributionsEUR.map((c) => c.name).filter((n) => amount(a, n) === null),
  ];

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

export function buildPairView(
  ruleset: Ruleset,
  snapshot: HouseholdSnapshot,
  codes: [string, string],
): PairView {
  const unknown = codes.filter((code) => !ruleset.countries.some((c) => c.code === code));
  if (unknown.length > 0) return { model: null, unknown, failed: [] };

  const sides = codes.map((code) => ruleset.countries.find((c) => c.code === code)!);
  const { ranked, failed } = rankCountries(
    { ...ruleset, countries: sides },
    { ...snapshot, view: "net" },
  );

  const [a, b] = codes.map((code) => ranked.find((r) => r.country.code === code));
  if (!a || !b) return { model: null, unknown: [], failed };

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
