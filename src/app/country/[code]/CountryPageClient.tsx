"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import {
  availableRegimes,
  availableRegions,
  availableTaxYears,
  calculate,
  marginalRate,
  selectRule,
} from "@/lib/tax/engine";
import { countryContent, regimeContent } from "@/lib/tax/countryContent";
import { rateFor } from "@/lib/tax/currency";
import type { ExchangeRateDoc, HouseholdInput, TaxRuleDoc } from "@/lib/tax/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { HouseholdForm, useHouseholdState } from "@/components/tax/household";
import { RegimeEligibility } from "@/components/tax/RegimeEligibility";
import { MiniLineChart, type MiniSeries } from "@/components/tax/MiniLineChart";

const GROSS_MIN_EUR = 10000;
const GROSS_MAX_EUR = 200000;
const STEP_EUR = 5000;

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

export function CountryPageClient({ code }: { code: string }) {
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
    search,
  } = household;

  const country = ruleset?.countries.find((c) => c.code === code);
  const allRules = useMemo(
    () => (ruleset?.rules ?? []) as unknown as TaxRuleDoc[],
    [ruleset],
  );
  const years = ruleset ? availableTaxYears(allRules) : [];
  const taxYear = taxYearStr ? Number(taxYearStr) : years[0];
  const otherType = employmentType === "employee" ? "self_employed" : "employee";
  const regimeOptions = availableRegimes(allRules, code, employmentType, taxYear);
  const regimeId = regimes[code];
  const rule =
    selectRule(allRules, code, employmentType, taxYear, regimeId) ??
    selectRule(allRules, code, employmentType, taxYear);
  const otherRule = selectRule(allRules, code, otherType, taxYear);
  const regionOptions = rule ? availableRegions(rule) : [];
  const regionCode = regions[code];

  const rates = (ruleset?.exchangeRates ?? []) as unknown as ExchangeRateDoc[];

  const model = useMemo(() => {
    if (!country || !rule) return null;

    const localFactor = rateFor(rates, country.currency);
    const inputFactor = localFactor / rateFor(rates, inputCurrency);

    const grossLocal = (Number(incomeStr) || 0) * inputFactor;
    const spouseLocal =
      maritalStatus === "married" ? (Number(spouseIncomeStr) || 0) * inputFactor : 0;
    if (grossLocal <= 0) return null;

    const input: HouseholdInput = {
      grossAnnual: grossLocal,
      spouseGrossAnnual: spouseLocal,
      maritalStatus,
      children: Number(children),
      employmentType,
      region: regionCode,
    };
    const result = calculate(rule, input);
    const grossTotal = grossLocal + spouseLocal;

    const prevRule = selectRule(allRules, code, employmentType, rule.taxYear - 1, rule.regime);
    const priorYear =
      prevRule && prevRule.taxYear === rule.taxYear - 1
        ? { year: prevRule.taxYear, net: calculate(prevRule, input).netAnnual }
        : null;

    const grossValues: number[] = [];
    for (let g = GROSS_MIN_EUR; g <= GROSS_MAX_EUR; g += STEP_EUR) {
      grossValues.push(g * localFactor);
    }

    const sweep = (r: TaxRuleDoc, et: HouseholdInput["employmentType"]) =>
      grossValues.map((g) => {
        const inp: HouseholdInput = { ...input, grossAnnual: g, employmentType: et };
        return { gross: g, result: calculate(r, inp), inp, rule: r };
      });

    const currentSweep = sweep(rule, employmentType);
    const rateSeries: MiniSeries[] = [
      {
        key: "effective",
        label: "Effective rate",
        colorSlot: 0,
        points: currentSweep.map((p) => ({
          x: p.gross,
          y:
            (p.gross + spouseLocal) > 0
              ? 1 - p.result.netAnnual / (p.gross + spouseLocal)
              : 0,
        })),
      },
      {
        key: "marginal",
        label: "Marginal rate",
        colorSlot: 1,
        dashed: true,
        points: grossValues.map((g) => ({
          x: g,
          y: marginalRate(rule, { ...input, grossAnnual: g }, 1000 * localFactor),
        })),
      },
    ];

    const regimeSeries: MiniSeries[] = [rule, otherRule]
      .filter((r): r is TaxRuleDoc => !!r)
      .map((r) => ({
        key: r.employmentType,
        label: r.employmentType === "employee" ? "Employee" : "Self-employed",
        colorSlot: r.employmentType === "employee" ? 2 : 3,
        points: sweep(r, r.employmentType).map((p) => ({
          x: p.gross,
          y: p.result.netAnnual,
        })),
      }));

    return {
      localFactor,
      grossLocal,
      grossTotal,
      input,
      result,
      effectiveRate: grossTotal > 0 ? 1 - result.netAnnual / grossTotal : 0,
      marginal: marginalRate(rule, input, 1000 * localFactor),
      rateSeries,
      regimeSeries,
      priorYear,
    };
  }, [
    country,
    rule,
    otherRule,
    allRules,
    code,
    rates,
    inputCurrency,
    incomeStr,
    spouseIncomeStr,
    maritalStatus,
    children,
    employmentType,
    regionCode,
  ]);

  if (ruleset && !country) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <p className="text-sm text-muted-foreground">
          Unknown country “{code}”.{" "}
          <Link href="/" className="underline underline-offset-4">
            Back to the comparison
          </Link>
        </p>
      </main>
    );
  }

  const currency = country?.currency ?? "EUR";
  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(n);
  const fmtEUR = (n: number) =>
    new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(n);
  const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`);

  const content = countryContent[code];
  // a special regime replaces the general explanation, bracket table and parameters
  const regimeInfo = rule?.regime ? regimeContent[rule.regime] : undefined;
  const mechanism = regimeInfo?.mechanism ?? content?.mechanism[employmentType];
  const bracketTable = !rule
    ? null
    : regimeInfo
      ? regimeInfo.bracketTable(rule.params)
      : (content?.bracketTable(rule.params, employmentType, regionCode) ?? null);
  const parameterRows = !rule
    ? []
    : regimeInfo
      ? regimeInfo.parameters(rule.params)
      : (content?.parameters(rule.params, employmentType, regionCode) ?? []);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-8">
        <div className="flex items-baseline justify-between gap-4">
          <Link
            href={`/${search}`}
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
        <h1 className="mt-3 flex items-center gap-3 text-3xl font-bold tracking-tight">
          {country && (
            <span className="text-4xl" aria-hidden>
              {country.flag}
            </span>
          )}
          {country ? `${country.name} salary & tax` : "Loading…"}
        </h1>
        {rule && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant={rule.regime ? "default" : "secondary"} className="font-normal">
              {rule.regime ? `special regime · ${rule.regimeName}` : rule.regimeName}
            </Badge>
            <Badge variant="secondary" className="font-normal">
              tax year {rule.taxYear}
            </Badge>
            {rule.status !== "verified" && (
              <Badge
                variant="outline"
                className="border-amber-500 font-normal text-amber-600 dark:text-amber-400"
              >
                {rule.status === "draft" ? "draft — unverified" : "needs re-verification"}
              </Badge>
            )}
          </div>
        )}
      </header>

      <HouseholdForm
        state={household}
        years={years}
        currencies={ruleset ? [...new Set(ruleset.countries.map((c) => c.currency))] : undefined}
        eligibility={regimeOptions.length > 0}
        regime={
          regimeOptions.length > 0 ? { countryCode: code, options: regimeOptions } : undefined
        }
        region={
          regionOptions.length > 1
            ? {
                countryCode: code,
                options: regionOptions,
                label: content?.regionLabel ?? "Region",
              }
            : undefined
        }
      />

      {!ruleset && <p className="text-sm text-muted-foreground">Loading tax rules…</p>}

      {model && (
        <RegimeEligibility regimes={regimeOptions} input={model.input} state={household} />
      )}

      {model && country && rule && (
        <>
          <Card className="mb-8 py-4">
            <CardContent className="px-4 sm:px-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <div className="text-sm text-muted-foreground">Net per year</div>
                  <div className="text-2xl font-bold tabular-nums">
                    {fmt(model.result.netAnnual)}
                  </div>
                  {currency !== "EUR" && (
                    <div className="text-xs text-muted-foreground">
                      ≈ {fmtEUR(model.result.netAnnual / model.localFactor)}
                    </div>
                  )}
                  {model.priorYear && (
                    <div className="text-xs text-muted-foreground">
                      vs {model.priorYear.year}:{" "}
                      {model.result.netAnnual >= model.priorYear.net ? "+" : "−"}
                      {fmt(Math.abs(model.result.netAnnual - model.priorYear.net))} (
                      {model.result.netAnnual >= model.priorYear.net ? "+" : "−"}
                      {(
                        (Math.abs(model.result.netAnnual - model.priorYear.net) /
                          model.priorYear.net) *
                        100
                      ).toFixed(1)}
                      %)
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Net per month</div>
                  <div className="text-2xl font-bold tabular-nums">
                    {fmt(model.result.netAnnual / 12)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Effective rate</div>
                  <div className="text-2xl font-bold tabular-nums">
                    {pct(model.effectiveRate)}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    marginal {pct(model.marginal)}
                  </div>
                </div>
              </div>

              {model.result.steps && (
                <>
                  <Separator className="my-4" />
                  <h2 className="mb-2 text-sm font-semibold">Step by step</h2>
                  <div className="grid gap-1.5 text-sm">
                    {model.result.steps.map((s, i) => {
                      const last = i === model.result.steps!.length - 1;
                      return (
                        <div
                          key={`${s.label}-${i}`}
                          className="flex items-baseline justify-between gap-4"
                        >
                          <span className={last ? "font-medium" : "text-muted-foreground"}>
                            {s.label}
                          </span>
                          <span className={`tabular-nums ${last ? "font-semibold" : ""}`}>
                            {s.kind === "deduction" || s.amount < 0
                              ? `− ${fmt(Math.abs(s.amount))}`
                              : fmt(s.amount)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {model.result.employerCostAnnual !== null && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Total employer cost: {fmt(model.result.employerCostAnnual)}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="mb-8 py-4">
            <CardContent className="px-4 sm:px-6">
              <h2 className="mb-1 font-semibold">Effective vs marginal rate</h2>
              <p className="mb-4 text-xs text-muted-foreground">
                How the tax burden grows with the primary gross income ({currency}),
                other inputs held fixed. The dashed vertical line marks your income.
              </p>
              <MiniLineChart
                series={model.rateSeries}
                formatX={(x) => k(x)}
                formatY={(y) => `${Math.round(y * 100)}%`}
                yMax={Math.max(0.55, ...model.rateSeries.flatMap((s) => s.points.map((p) => p.y)))}
                currentX={model.grossLocal}
                ariaLabel={`Effective and marginal tax rate by gross income in ${country.name}`}
              />
            </CardContent>
          </Card>

          {model.regimeSeries.length === 2 && (
            <Card className="mb-8 py-4">
              <CardContent className="px-4 sm:px-6">
                <h2 className="mb-1 font-semibold">Employee vs self-employed</h2>
                <p className="mb-4 text-xs text-muted-foreground">
                  Net income ({currency}) under each regime across the salary range,
                  with your household inputs held fixed.
                </p>
                <MiniLineChart
                  series={model.regimeSeries}
                  formatX={(x) => k(x)}
                  formatY={(y) => k(y)}
                  currentX={model.grossLocal}
                  ariaLabel={`Net income for employees and self-employed by gross income in ${country.name}`}
                />
              </CardContent>
            </Card>
          )}
        </>
      )}

      {country && rule && mechanism && (
        <>
          <section className="mb-8">
            <h2 className="mb-2 text-lg font-semibold">
              {regimeInfo ? `How the ${rule.regimeName} works` : "How it works"}
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              {mechanism.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          <div className="mb-8 grid gap-4 sm:grid-cols-2">
            {bracketTable && (
              <Card className="py-4">
                <CardContent className="px-4 sm:px-6">
                  <h3 className="mb-2 text-sm font-semibold">{bracketTable.title}</h3>
                  <table className="w-full text-sm">
                    <tbody>
                      {bracketTable.rows.map((row) => (
                        <tr key={row.range} className="border-b last:border-b-0">
                          <td className="py-1.5 pr-2 text-muted-foreground">{row.range}</td>
                          <td className="py-1.5 text-right tabular-nums">{row.rate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {bracketTable.note && (
                    <p className="mt-2 text-xs text-muted-foreground">{bracketTable.note}</p>
                  )}
                </CardContent>
              </Card>
            )}

            <Card className="py-4">
              <CardContent className="px-4 sm:px-6">
                <h3 className="mb-2 text-sm font-semibold">Key parameters</h3>
                <table className="w-full text-sm">
                  <tbody>
                    {parameterRows.map((row) => (
                      <tr key={row.label} className="border-b last:border-b-0">
                        <td className="py-1.5 pr-2 text-muted-foreground">{row.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {country && rule && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg font-semibold">Sources &amp; assumptions</h2>
          <p className="text-sm text-muted-foreground">
            Tax year {rule.taxYear} · last verified {rule.verifiedAt} ·{" "}
            <a
              href={rule.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              {rule.sourceName}
            </a>
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            {(model?.result.notes ?? rule.assumptions).map((a: string) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Estimates for orientation only — not tax advice. See the{" "}
            <Link href="/methodology" className="underline underline-offset-4">
              methodology page
            </Link>{" "}
            for what is and isn&apos;t modeled.
          </p>
        </section>
      )}
    </main>
  );
}
