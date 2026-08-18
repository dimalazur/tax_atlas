"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { availableTaxYears } from "@/lib/tax/engine";
import { HOUSING_CHOICES, parseHousing } from "@/lib/tax/cost";
import { countryContent } from "@/lib/tax/countries";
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
import type { SweepHousehold } from "@/lib/tax/sweep";
import { RegimeEligibility } from "@/components/tax/RegimeEligibility";
import { SaveComparison } from "@/components/tax/SaveComparison";
import { RuleProvenance, RuleStatusBadge } from "@/components/tax/RuleProvenance";
import {
  HouseholdForm,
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
  const {
    incomeStr,
    inputCurrency,
    employmentType,
    maritalStatus,
    spouseIncomeStr,
    children,
    taxYearStr,
    regions,
    regimes,
    adjustPrices,
    setAdjustPrices,
    housingStr,
    setHousingStr,
    search,
  } = household;

  const allRules = useMemo(() => toRuleDocs(ruleset?.rules ?? []), [ruleset]);
  const years = availableTaxYears(allRules);
  const currencies = ruleset ? [...new Set(ruleset.countries.map((c) => c.currency))] : ["EUR"];
  const taxYear = taxYearStr ? Number(taxYearStr) : years[0];
  const housing = parseHousing(housingStr);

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
    () => ({
      employmentType,
      maritalStatus,
      spouseGrossEUR:
        maritalStatus === "married" && ruleset
          ? toEUR(Number(spouseIncomeStr) || 0, inputCurrency, ruleset.exchangeRates)
          : 0,
      children: Number(children),
      taxYear,
      regions,
      regimes,
    }),
    [ruleset, employmentType, maritalStatus, spouseIncomeStr, inputCurrency, children, taxYear, regions, regimes],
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

      <HouseholdForm
        state={household}
        years={years}
        currencies={currencies}
        eligibility={results?.some((r) => r.regimeOptions.length > 0)}
      />

      <SaveComparison search={household.search} />

      {results !== null && results.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-emerald-600"
              checked={adjustPrices}
              onChange={(e) => setAdjustPrices(e.target.checked)}
            />
            <span>Adjust for local prices (purchasing power)</span>
          </label>
          <label className="flex items-center gap-2">
            <span>Subtract rent for</span>
            <select
              className="rounded-md border bg-background px-2 py-1 text-sm"
              value={housingStr}
              onChange={(e) => setHousingStr(e.target.value)}
            >
              <option value="">no housing</option>
              {HOUSING_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          {(adjustPrices || housing) && (
            <span className="w-full text-xs text-muted-foreground">
              Ranked by {housing ? "net income after rent" : "net income"}
              {adjustPrices && " restated in EU-average prices"}.
              {adjustPrices && housing && (
                <>
                  {" "}
                  The price index already includes housing, so the two adjustments overlap.
                </>
              )}
            </span>
          )}
        </div>
      )}

      {results === null && (
        <p className="text-sm text-muted-foreground">Loading tax rules…</p>
      )}
      {results !== null && results.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Enter a gross income above to compare countries.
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
              Their rules could not be computed, so they are reported rather than
              dropped. The ranking above is otherwise complete.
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
              inputs held fixed. The dashed line marks your current income.
              {results.length > SWEEP_COUNTRIES &&
                ` Showing the ${SWEEP_COUNTRIES} highest-ranked countries at your income — open a country page for the rest.`}
            </p>
            <SweepChart
              countries={sweepCountries}
              rules={allRules}
              rates={ruleset.exchangeRates}
              household={sweepHousehold}
              currentIncomeEUR={toEUR(
                Number(incomeStr) || 0,
                inputCurrency,
                ruleset.exchangeRates,
              )}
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
}: {
  rank: number;
  r: RankedCountry;
  search: string;
  household: ReturnType<typeof useHouseholdState>;
  adjustPrices: boolean;
}) {
  const [open, setOpen] = useState(false);
  const netShare = r.grossEUR > 0 ? Math.max(0, Math.min(1, r.netEUR / r.grossEUR)) : 0;
  const isLocalCurrency = r.country.currency !== "EUR";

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
                  net {fmt(r.netEUR / 12, "EUR")}/month
                  {isLocalCurrency && <> · {fmt(r.netLocal, r.country.currency)}/year</>}
                  {" · "}effective rate {pct(r.effectiveRate)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold tabular-nums">
                  {fmt(r.comparedEUR, "EUR")}
                </div>
                <div className="text-xs text-muted-foreground">
                  {r.rentEUR !== undefined ? "after rent" : "net"}
                  {adjustPrices ? ", EU-average prices" : " / year"}
                </div>
                {(adjustPrices || r.rentEUR !== undefined) && (
                  <div className="text-xs text-muted-foreground">
                    {fmt(r.netEUR, "EUR")} nominal
                    {r.rentEUR !== undefined && <> · rent {fmt(r.rentEUR, "EUR")}</>}
                    {adjustPrices && r.priceLevel !== undefined && (
                      <> · prices {r.priceLevel}</>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${netShare * 100}%` }}
              />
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
              <BreakdownRow label="Income tax" value={`− ${fmt(r.incomeTaxEUR, "EUR")}`} />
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
                    vs {r.priorYear.year}: {r.priorYear.deltaEUR >= 0 ? "+" : "−"}
                    {fmt(Math.abs(r.priorYear.deltaEUR), "EUR")} net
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
                href={`/country/${r.country.code.toLowerCase()}${search}`}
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
