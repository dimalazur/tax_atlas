"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { availableTaxYears } from "@/lib/tax/engine";
import { buildPairView, pairSlug, parsePairSlug, type PairRow } from "@/lib/tax/pairModel";
import { toEUR } from "@/lib/tax/currency";
import { toRuleDocs } from "@/lib/tax/provenance";
import type { RankedCountry } from "@/lib/tax/ranking";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MiniLineChart, NEAREST_INCOME } from "@/components/tax/MiniLineChart";
import {
  AdjustmentControls,
  HouseholdForm,
  comparedFigure,
  useHouseholdState,
} from "@/components/tax/household";
import { RuleProvenance, RuleStatusBadge } from "@/components/tax/RuleProvenance";
import { signedDeduction } from "@/lib/utils";
import type { CountryDoc } from "@/lib/tax/types";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);

/** the rows that come off the gross as the column is read downwards */
const DEDUCTIONS: PairRow["kind"][] = ["tax", "subtotal", "rent"];

/** the rows that close a section, and are drawn as its total */
const TOTALS: PairRow["kind"][] = ["net", "afterRent", "compared"];

/** the salary points the chart labels, in euro */
const X_TICKS = [10000, 50000, 100000, 150000, 200000];

const k = (n: number) => (n >= 1000 ? `€${Math.round(n / 1000)}k` : `€${Math.round(n)}`);

export function ComparePairClient({ slug }: { slug: string }) {
  const codes = useMemo(() => parsePairSlug(slug), [slug]);
  const ruleset = useQuery(api.calculator.getRuleset);
  const household = useHouseholdState();
  const { incomeStr, inputCurrency, search } = household;

  const allRules = useMemo(() => toRuleDocs(ruleset?.rules ?? []), [ruleset]);

  const view = useMemo(
    () =>
      ruleset && codes
        ? buildPairView(
            {
              countries: ruleset.countries,
              rules: allRules,
              exchangeRates: ruleset.exchangeRates,
              costOfLiving: ruleset.costOfLiving,
            },
            household.snapshot,
            codes,
          )
        : null,
    [ruleset, allRules, household.snapshot, codes],
  );
  const model = view?.model ?? null;

  if (!codes) {
    return (
      <Shell>
        <p className="text-sm text-muted-foreground">
          “{slug}” does not name a pair of countries. A comparison URL looks like{" "}
          <code>/compare/de-vs-fr</code>.{" "}
          <Link href="/" className="underline underline-offset-4">
            Back to the comparison
          </Link>
        </p>
      </Shell>
    );
  }

  const compared = comparedFigure(household);
  const leader = model && (model.deltaEUR >= 0 ? model.a : model.b);
  const gap = model ? Math.abs(model.deltaEUR) : 0;

  return (
    <Shell>
      <h1 className="mt-3 flex flex-wrap items-center gap-3 text-3xl font-bold tracking-tight">
        {model ? (
          <>
            <span aria-hidden>{model.a.country.flag}</span> {model.a.country.name}
            <span className="text-muted-foreground">vs</span>
            <span aria-hidden>{model.b.country.flag}</span> {model.b.country.name}
          </>
        ) : (
          `${codes[0]} vs ${codes[1]}`
        )}
      </h1>

      {ruleset && (
        <div className="mt-4 grid max-w-lg gap-4 sm:grid-cols-2">
          {([0, 1] as const).map((side) => (
            <SideSelect
              key={side}
              side={side}
              codes={codes}
              countries={ruleset.countries}
              search={search}
            />
          ))}
        </div>
      )}

      <div className="mt-8">
        <HouseholdForm
          state={household}
          years={availableTaxYears(allRules)}
          currencies={ruleset ? [...new Set(ruleset.countries.map((c) => c.currency))] : undefined}
        />
      </div>

      {!ruleset && <p className="text-sm text-muted-foreground">Loading tax rules…</p>}

      {view && view.unknown.length > 0 && (
        <p className="text-sm text-muted-foreground">
          No country is modeled for “{view.unknown.join("” or “")}”.{" "}
          <Link href="/" className="underline underline-offset-4">
            See the countries there are
          </Link>
        </p>
      )}

      {view && view.failed.length > 0 && (
        <Card className="mb-8 border-red-300 py-4 dark:border-red-900">
          <CardContent className="px-4 sm:px-6">
            <h2 className="text-sm font-semibold text-red-600 dark:text-red-400">
              This pair cannot be compared
            </h2>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {view.failed.map((f) => (
                <li key={f.country.code}>
                  <span aria-hidden>{f.country.flag}</span> {f.country.name} — {f.reason}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {ruleset && view && !model && view.unknown.length === 0 && view.failed.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Enter a gross income above to compare the two.
        </p>
      )}

      {model && <AdjustmentControls state={household} lead="Compared on" />}

      {model && leader && (
        <>
          <Card className="mb-8 py-4">
            <CardContent className="px-4 sm:px-6">
              <p className="text-lg">
                {gap === 0 ? (
                  <>
                    The two leave you with the same <strong>{compared}</strong>.
                  </>
                ) : (
                  <>
                    <span aria-hidden>{leader.country.flag}</span>{" "}
                    <strong>{leader.country.name}</strong> leaves you{" "}
                    <strong className="tabular-nums">{fmt(gap)}</strong> more a year —{" "}
                    <strong className="tabular-nums">{fmt(gap / 12)}</strong> a month.
                  </>
                )}
              </p>
              {/* with an adjustment on, the controls above already say this */}
              {!household.adjustPrices && !household.housingStr && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Compared on {compared}, for the household above.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="mb-8 py-4">
            <CardContent className="px-4 sm:px-6">
              <h2 className="mb-4 font-semibold">Line by line</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="w-full py-2 text-left font-medium">Per year, in euro</th>
                    {[model.a, model.b].map((side) => (
                      <th
                        key={side.country.code}
                        className="whitespace-nowrap py-2 pl-4 text-right font-semibold"
                      >
                        <span aria-hidden>{side.country.flag}</span> {side.country.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {model.rows.map((row) => (
                    <AlignedRow key={`${row.kind}-${row.label}`} row={row} />
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                Contributions are each country&apos;s own — a line one country levies and the
                other does not shows as —, rather than being set opposite something it is not
                the same as.
              </p>
            </CardContent>
          </Card>

          <Card className="mb-8 py-4">
            <CardContent className="px-4 sm:px-6">
              <h2 className="mb-1 font-semibold">Across the salary range</h2>
              <p className="mb-4 text-xs text-muted-foreground">
                Household {compared} (EUR) as the primary gross income varies, with your other
                inputs held fixed. The dashed line marks your current income.{" "}
                {model.crossings.length === 0 ? (
                  <>
                    <span aria-hidden>{leader.country.flag}</span> {leader.country.name} leads
                    across the whole range — the ranking never flips.
                  </>
                ) : (
                  <>The ranking flips at {model.crossings.map(fmt).join(" and ")}.</>
                )}
              </p>
              <MiniLineChart
                series={model.series}
                formatX={k}
                formatY={k}
                xTicks={X_TICKS}
                height={340}
                currentX={toEUR(Number(incomeStr) || 0, inputCurrency, ruleset!.exchangeRates)}
                formatReadoutX={(x) => `Gross ${k(x)}`}
                restCaption={NEAREST_INCOME}
                markers={model.crossings.map((x) => ({
                  x,
                  label: `flips €${Math.round(x / 1000)}k`,
                }))}
                ariaLabel={`${compared} by gross salary in ${model.a.country.name} and ${model.b.country.name}`}
              />
            </CardContent>
          </Card>

          <section className="mb-8 grid gap-6 sm:grid-cols-2">
            {[model.a, model.b].map((side) => (
              <SideProvenance key={side.country.code} side={side} search={search} />
            ))}
          </section>

          <p className="text-xs text-muted-foreground">
            Estimates for orientation only — not tax advice. Rules are simplified; see the{" "}
            <Link href="/methodology" className="underline underline-offset-4">
              methodology page
            </Link>
            .
          </p>
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-4">
        <div className="flex items-baseline justify-between gap-4">
          <Link
            href="/"
            className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            ← All countries
          </Link>
          <nav className="flex gap-4">
            <Link
              href="/methodology"
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Methodology
            </Link>
            <Link
              href="/data-health"
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Data health
            </Link>
          </nav>
        </div>
      </header>
      {children}
    </main>
  );
}

/** one half of the pair, changed without leaving the comparison the visitor built */
function SideSelect({
  side,
  codes,
  countries,
  search,
}: {
  side: 0 | 1;
  codes: [string, string];
  countries: CountryDoc[];
  search: string;
}) {
  const router = useRouter();
  const other = codes[side === 0 ? 1 : 0];
  const id = side === 0 ? "pair-left" : "pair-right";

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{side === 0 ? "Left" : "Right"}</Label>
      <Select
        value={codes[side]}
        onValueChange={(code) =>
          router.push(
            `/compare/${side === 0 ? pairSlug(code, other) : pairSlug(other, code)}${search}`,
          )
        }
      >
        <SelectTrigger id={id}>
          <SelectValue placeholder={codes[side]} />
        </SelectTrigger>
        <SelectContent>
          {countries
            .filter((c) => c.code !== other)
            .map((c) => (
              <SelectItem key={c.code} value={c.code}>
                {c.flag} {c.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SideProvenance({ side, search }: { side: RankedCountry; search: string }) {
  return (
    <div>
      <h2 className="mb-1 flex flex-wrap items-center gap-2 font-semibold">
        <span aria-hidden>{side.country.flag}</span> {side.country.name}
        {side.rule.status !== "verified" && <RuleStatusBadge status={side.rule.status} />}
      </h2>
      <p className="text-xs text-muted-foreground">
        <RuleProvenance rule={side.rule} />
      </p>
      <p className="mt-2 text-sm">
        <Link
          href={`/country/${side.country.code.toLowerCase()}${search}`}
          className="font-medium underline underline-offset-4"
        >
          Full {side.country.name} breakdown →
        </Link>
      </p>
    </div>
  );
}

/**
 * One line of the two-column breakdown. A contribution is drawn as part of the
 * total above it rather than as a further deduction — indented, unsigned — so
 * that reading a column downwards subtracts each amount exactly once.
 */
function AlignedRow({ row }: { row: PairRow }) {
  const total = TOTALS.includes(row.kind);
  const itemised = row.kind === "contribution";
  const cell = (amount: number | null) => {
    if (amount === null) return <span className="text-muted-foreground">—</span>;
    return DEDUCTIONS.includes(row.kind) ? signedDeduction(amount, fmt) : fmt(amount);
  };

  return (
    <tr className={total ? "border-t" : undefined}>
      <td
        className={`py-1.5 pr-4 ${total ? "font-medium" : "text-muted-foreground"} ${
          itemised ? "pl-4 text-xs" : ""
        }`}
      >
        {row.label}
      </td>
      {[row.a, row.b].map((amount, i) => (
        <td
          key={i}
          className={`whitespace-nowrap py-1.5 pl-4 text-right tabular-nums ${
            total ? "font-semibold" : ""
          } ${itemised ? "text-xs text-muted-foreground" : ""}`}
        >
          {cell(amount)}
        </td>
      ))}
    </tr>
  );
}
