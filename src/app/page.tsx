"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { availableTaxYears } from "@/lib/tax/engine";
import { countryContent } from "@/lib/tax/countries";
import { pairSlug } from "@/lib/tax/pairModel";
import { snapshotToQuery, type ComparisonView } from "@/lib/tax/snapshot";
import { rankCountries, type RankedCountry } from "@/lib/tax/ranking";
import { toEUR } from "@/lib/tax/currency";
import { toRuleDocs } from "@/lib/tax/provenance";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import { SweepChart } from "@/components/tax/SweepChart";
import { SERIES_SLOTS } from "@/components/tax/chartTheme";
import { sweepHouseholdFor, type SweepHousehold } from "@/lib/tax/sweep";
import { RegimeEligibility } from "@/components/tax/RegimeEligibility";
import { SaveComparison } from "@/components/tax/SaveComparison";
import { signedDeduction } from "@/lib/utils";
import { RuleProvenance, RuleStatusBadge } from "@/components/tax/RuleProvenance";
import {
  AdjustmentControls,
  HouseholdForm,
  ViewSwitch,
  RegimeSelect,
  RegionSelect,
  useHouseholdState,
} from "@/components/tax/household";

const fmt = (n: number, currency: string) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/** the sweep chart has one distinct colour per series and never cycles them */
const SWEEP_COUNTRIES = SERIES_SLOTS;

export default function Home() {
  const ruleset = useQuery(api.calculator.getRuleset);

  const household = useHouseholdState();
  const { incomeStr, inputCurrency, adjustPrices, view, search } = household;

  const allRules = useMemo(() => toRuleDocs(ruleset?.rules ?? []), [ruleset]);
  const years = availableTaxYears(allRules);
  const currencies = ruleset ? [...new Set(ruleset.countries.map((c) => c.currency))] : ["EUR"];

  const ranking = useMemo(
    () =>
      ruleset
        ? rankCountries(
            {
              countries: ruleset.countries,
              rules: allRules,
              exchangeRates: ruleset.exchangeRates,
              costOfLiving: ruleset.costOfLiving,
            },
            household.snapshot,
          )
        : null,
    [ruleset, allRules, household.snapshot],
  );
  const results = ranking?.ranked ?? null;

  const sweepCountries = useMemo(
    () => (results ?? []).slice(0, SWEEP_COUNTRIES).map((r) => r.country),
    [results],
  );

  const sweepHousehold: SweepHousehold = useMemo(
    () => sweepHouseholdFor(household.snapshot, ruleset?.exchangeRates ?? []),
    [household.snapshot, ruleset],
  );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-8">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight">TaxAtlas</h1>
          <nav className="flex gap-4">
            <Link href="/methodology" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Methodology &amp; sources
            </Link>
            <Link href="/data-health" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Data health
            </Link>
            <Link href="/saved" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Saved
            </Link>
          </nav>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare net take-home pay across European countries — with sources and
          verification dates for every number.
        </p>
      </header>

      <ViewSwitch state={household} />

      <HouseholdForm
        state={household}
        years={years}
        currencies={currencies}
        eligibility={results?.some((r) => r.regimeOptions.length > 0)}
        incomeField={view === "gross" ? "target" : "gross"}
      />

      <SaveComparison search={household.search} />

      {view === "net" && results !== null && results.length > 0 && (
        <AdjustmentControls state={household} />
      )}

      {results === null && (
        <p className="text-sm text-muted-foreground">Loading tax rules…</p>
      )}
      {results !== null && results.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Enter {view === "gross" ? "the net you want" : "a gross income"} above to compare
          countries.
        </p>
      )}

      {view === "net" && results && results.length > 1 && (
        <p className="mb-4 text-sm">
          <Link
            href={`/compare/${pairSlug(results[0].country.code, results[1].country.code)}${search}`}
            className="font-medium underline underline-offset-4"
          >
            Put {results[0].country.name} and {results[1].country.name} side by side →
          </Link>
        </p>
      )}

      <div className="flex flex-col gap-3">
        {results?.map((r, i) => (
          <CountryCard
            key={r.country.code}
            rank={i + 1}
            r={r}
            search={search}
            household={household}
            adjustPrices={adjustPrices}
            view={view}
          />
        ))}
      </div>

      {ranking && ranking.failed.length > 0 && (
        <Card className="mt-4 border-red-300 py-4 dark:border-red-900">
          <CardContent className="px-4 sm:px-6">
            <h2 className="text-sm font-semibold text-red-600 dark:text-red-400">
              {ranking.failed.length}{" "}
              {ranking.failed.length === 1 ? "country is" : "countries are"} missing from
              this ranking
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              They could not be placed, so they are reported rather than dropped. The
              ranking above is otherwise complete.
            </p>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {ranking.failed.map((f) => (
                <li key={f.country.code}>
                  <span aria-hidden>{f.country.flag}</span> {f.country.name} — {f.reason}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {ruleset && results && results.length > 0 && (
        <Card className="mt-8 py-4">
          <CardContent className="px-4 sm:px-6">
            <h2 className="mb-1 font-semibold">Net income across the salary range</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Household net (EUR) as the primary gross income varies, with your other
              inputs held fixed.
              {/* in the gross-for-net view there is no gross to mark: finding it is the question */}
              {view !== "gross" && " The dashed line marks your current income."}
              {results.length > SWEEP_COUNTRIES &&
                ` Showing the ${SWEEP_COUNTRIES} highest-ranked countries — open a country page for the rest.`}
            </p>
            <SweepChart
              countries={sweepCountries}
              rules={allRules}
              rates={ruleset.exchangeRates}
              household={sweepHousehold}
              currentIncomeEUR={
                view === "gross"
                  ? 0
                  : toEUR(Number(incomeStr) || 0, inputCurrency, ruleset.exchangeRates)
              }
            />
          </CardContent>
        </Card>
      )}

      {results && results.length > 0 && (
        <p className="mt-8 text-xs text-muted-foreground">
          Estimates for orientation only — not tax advice. Rules are simplified;
          see each country&apos;s assumptions and the{" "}
          <Link href="/methodology" className="underline underline-offset-4">methodology page</Link>.
        </p>
      )}
    </main>
  );
}

function CountryCard({
  rank,
  r,
  search,
  household,
  adjustPrices,
  view,
}: {
  rank: number;
  r: RankedCountry;
  search: string;
  household: ReturnType<typeof useHouseholdState>;
  adjustPrices: boolean;
  view: ComparisonView;
}) {
  const [open, setOpen] = useState(false);
  const kept = Math.max(0, Math.min(1, r.keptShare));
  const isLocalCurrency = r.country.currency !== "EUR";

  // A country page answers only the take-home question, so a link out of the
  // other two views says so rather than arriving somewhere that would read the
  // household's own figures under a heading it never asked for.
  const breakdownSearch =
    view === "net" ? search : snapshotToQuery({ ...household.snapshot, view: "net" });

  return (
    <Card className="py-4">
      <CardContent className="px-4 sm:px-6">
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger className="w-full text-left">
            <div className="flex items-center gap-3">
              <span className="w-5 text-sm tabular-nums text-muted-foreground">{rank}</span>
              <span className="text-2xl" aria-hidden>{r.country.flag}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{r.country.name}</span>
                  <Badge
                    variant={r.rule.regime ? "default" : "secondary"}
                    className="font-normal"
                  >
                    {r.rule.regime ? `special regime · ${r.rule.regimeName}` : r.rule.regimeName}
                  </Badge>
                  {r.rule.status !== "verified" && <RuleStatusBadge status={r.rule.status} />}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {view === "gross" ? (
                    <>
                      {fmt(r.grossEUR / 12, "EUR")}/month gross
                      {isLocalCurrency && <> · {fmt(r.netLocal, r.country.currency)}/year net</>}
                      {" · "}effective rate {pct(r.effectiveRate)}
                    </>
                  ) : (
                    <>
                      net {fmt(r.netEUR / 12, "EUR")}/month
                      {isLocalCurrency && <> · {fmt(r.netLocal, r.country.currency)}/year</>}
                      {" · "}effective rate {pct(r.effectiveRate)}
                    </>
                  )}
                  {/* which year produced this number, on the card itself rather
                      than behind a click: with only some countries' prior years
                      transcribed, a past-year comparison is a mixture, and a
                      mixture that does not say so reads as one year */}
                  {" · "}
                  {r.rule.taxYear} rules
                  {r.missingYear !== null && ` — no ${r.missingYear} table yet`}
                </div>
              </div>
              <div className="text-right">
                {/* the figure the ranking sorted on, under the name it sorted it
                    by: a card that named its own headline could label one
                    number and print another */}
                <div className="text-lg font-semibold tabular-nums">
                  {fmt(r.headline.amount, "EUR")}
                </div>
                <div className="text-xs text-muted-foreground">{r.headline.caption}</div>
                {view === "net" && (adjustPrices || r.rentEUR !== undefined) && (
                  <div className="text-xs text-muted-foreground">
                    {fmt(r.netEUR, "EUR")} nominal
                    {r.rentEUR !== undefined && <> · rent {fmt(r.rentEUR, "EUR")}</>}
                    {adjustPrices && r.priceLevel !== undefined && (
                      <> · prices {r.priceLevel}</>
                    )}
                  </div>
                )}
                {view !== "net" && (
                  <div className="text-xs text-muted-foreground">
                    keeps {fmt(r.netEUR, "EUR")} · wedge {fmt(r.wedgeEUR, "EUR")}
                  </div>
                )}
                {r.otherWay && (
                  <div className="text-xs text-muted-foreground">
                    {r.otherWay.employmentType === "self_employed"
                      ? `as a contractor: invoice ${fmt(r.otherWay.grossEUR, "EUR")}`
                      : `as an employee: gross ${fmt(r.otherWay.grossEUR, "EUR")}, costing ${fmt(r.otherWay.payerCostEUR, "EUR")}`}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-l-full bg-emerald-500" style={{ width: `${kept * 100}%` }} />
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              the worker keeps {pct(r.keptShare)} of what {r.employerCostEUR === null ? "a client" : "an employer"} spends
            </div>
          </CollapsibleTrigger>

          <CollapsibleContent>
            <Separator className="my-4" />
            <RegimeEligibility
              regimes={r.regimeOptions}
              input={r.input}
              state={household}
            />
            {(r.regimeOptions.length > 0 || r.regionOptions.length > 1) && (
              <div className="mb-4 grid max-w-md gap-4 sm:grid-cols-2">
                {r.regimeOptions.length > 0 && (
                  <RegimeSelect
                    countryCode={r.country.code}
                    options={r.regimeOptions}
                    state={household}
                  />
                )}
                {r.regionOptions.length > 1 && (
                  <RegionSelect
                    countryCode={r.country.code}
                    options={r.regionOptions}
                    label={countryContent[r.country.code]?.regionLabel ?? "Region"}
                    state={household}
                  />
                )}
              </div>
            )}
            <div className="grid gap-1.5 text-sm">
              <BreakdownRow
                label="Gross household income"
                value={fmt(r.grossEUR, "EUR")}
              />
              <BreakdownRow
                label="Income tax"
                value={signedDeduction(r.incomeTaxEUR, (n: number) => fmt(n, "EUR"))}
              />
              {r.contributionsEUR.map((c) => (
                <BreakdownRow key={c.name} label={c.name} value={`− ${fmt(c.amount, "EUR")}`} />
              ))}
              <Separator className="my-1" />
              <BreakdownRow label="Net take-home" value={fmt(r.netEUR, "EUR")} strong />
              {r.rentEUR !== undefined && (
                <>
                  <BreakdownRow
                    label={`Rent — ${r.rentLabel} (${fmt(r.rentEUR / 12, "EUR")}/month)`}
                    value={`− ${fmt(r.rentEUR, "EUR")}`}
                  />
                  <BreakdownRow
                    label="Left after housing"
                    value={fmt(r.netEUR - r.rentEUR, "EUR")}
                    strong
                  />
                </>
              )}
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
                <span>Marginal rate: {pct(r.marginal)}</span>
                {r.employerCostEUR !== null && (
                  <span>Total employer cost: {fmt(r.employerCostEUR, "EUR")}</span>
                )}
                {r.priorYear && (
                  <span>
                    vs {r.priorYear.year}: {r.priorYear.delta >= 0 ? "+" : "−"}
                    {fmt(Math.abs(r.priorYear.delta), "EUR")} net
                    {r.priorYear.share !== null && (
                      <>
                        {" ("}
                        {r.priorYear.share >= 0 ? "+" : "−"}
                        {(Math.abs(r.priorYear.share) * 100).toFixed(1)}%)
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>

            {r.result.notes.length > 0 && (
              <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {r.result.notes.map((n: string) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}

            <p className="mt-4 text-xs text-muted-foreground">
              <RuleProvenance rule={r.rule} />
            </p>

            <p className="mt-3 text-sm">
              <Link
                href={`/country/${r.country.code.toLowerCase()}${breakdownSearch}`}
                className="font-medium underline underline-offset-4"
              >
                Full {r.country.name} breakdown →
              </Link>
            </p>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}

function BreakdownRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={strong ? "font-medium" : "text-muted-foreground"}>{label}</span>
      <span className={`tabular-nums ${strong ? "font-semibold" : ""}`}>{value}</span>
    </div>
  );
}
