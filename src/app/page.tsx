"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { calculate, marginalRate } from "@/lib/tax/engine";
import type {
  CountryResult,
  EmploymentType,
  HouseholdInput,
  MaritalStatus,
  TaxRuleDoc,
} from "@/lib/tax/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { SweepChart } from "@/components/tax/SweepChart";

const fmt = (n: number, currency: string) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

interface RankedResult {
  country: { code: string; name: string; currency: string; flag: string };
  rule: TaxRuleDoc;
  result: CountryResult;
  grossEUR: number;
  netEUR: number;
  netLocal: number;
  effectiveRate: number;
  marginal: number;
  toEUR: (n: number) => number;
}

export default function Home() {
  const ruleset = useQuery(api.calculator.getRuleset);

  const [incomeStr, setIncomeStr] = useState("60000");
  const [inputCurrency, setInputCurrency] = useState("EUR");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("employee");
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>("single");
  const [spouseIncomeStr, setSpouseIncomeStr] = useState("0");
  const [children, setChildren] = useState("0");
  const [urlReady, setUrlReady] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const num = (v: string | null) => (v && /^\d+$/.test(v) ? v : null);
    const income = num(q.get("income"));
    if (income) setIncomeStr(income);
    if (q.get("currency") === "PLN") setInputCurrency("PLN");
    if (q.get("type") === "self_employed") setEmploymentType("self_employed");
    if (q.get("marital") === "married") setMaritalStatus("married");
    const spouse = num(q.get("spouse"));
    if (spouse) setSpouseIncomeStr(spouse);
    const kids = num(q.get("children"));
    if (kids && Number(kids) <= 5) setChildren(kids);
    setUrlReady(true);
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const q = new URLSearchParams();
    q.set("income", incomeStr || "0");
    if (inputCurrency !== "EUR") q.set("currency", inputCurrency);
    if (employmentType !== "employee") q.set("type", employmentType);
    if (maritalStatus !== "single") {
      q.set("marital", maritalStatus);
      q.set("spouse", spouseIncomeStr || "0");
    }
    if (children !== "0") q.set("children", children);
    window.history.replaceState(null, "", `?${q.toString()}`);
  }, [urlReady, incomeStr, inputCurrency, employmentType, maritalStatus, spouseIncomeStr, children]);

  const results: RankedResult[] | null = useMemo(() => {
    if (!ruleset) return null;
    const income = Number(incomeStr) || 0;
    const spouseIncome = maritalStatus === "married" ? Number(spouseIncomeStr) || 0 : 0;
    if (income <= 0) return [];

    const eurPln =
      ruleset.exchangeRates.find((r) => r.base === "EUR" && r.quote === "PLN")?.rate ?? 4.26;
    const toEURFactor: Record<string, number> = { EUR: 1, PLN: 1 / eurPln };
    const fromEURFactor: Record<string, number> = { EUR: 1, PLN: eurPln };

    const incomeEUR = income * (toEURFactor[inputCurrency] ?? 1);
    const spouseEUR = spouseIncome * (toEURFactor[inputCurrency] ?? 1);

    const out: RankedResult[] = [];
    for (const country of ruleset.countries) {
      const rule = ruleset.rules.find(
        (r) => r.countryCode === country.code && r.employmentType === employmentType,
      ) as TaxRuleDoc | undefined;
      if (!rule) continue;

      const localFactor = fromEURFactor[country.currency] ?? 1;
      const input: HouseholdInput = {
        grossAnnual: incomeEUR * localFactor,
        spouseGrossAnnual: spouseEUR * localFactor,
        maritalStatus,
        children: Number(children),
        employmentType,
      };

      try {
        const result = calculate(rule, input);
        const grossLocal = input.grossAnnual + input.spouseGrossAnnual;
        const toEUR = (n: number) => n / localFactor;
        out.push({
          country,
          rule,
          result,
          grossEUR: toEUR(grossLocal),
          netEUR: toEUR(result.netAnnual),
          netLocal: result.netAnnual,
          effectiveRate: grossLocal > 0 ? 1 - result.netAnnual / grossLocal : 0,
          marginal: marginalRate(rule, input, 1000 * localFactor),
          toEUR,
        });
      } catch {
        // country without a working calculator is skipped
      }
    }
    return out.sort((a, b) => b.netEUR - a.netEUR);
  }, [ruleset, incomeStr, inputCurrency, employmentType, maritalStatus, spouseIncomeStr, children]);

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
          </nav>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare net take-home pay across European countries — with sources and
          verification dates for every number.
        </p>
      </header>

      <Card className="mb-8">
        <CardContent className="grid gap-6 pt-2 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="income">Gross annual income</Label>
            <div className="flex gap-2">
              <Input
                id="income"
                inputMode="numeric"
                value={incomeStr}
                onChange={(e) => setIncomeStr(e.target.value.replace(/[^0-9]/g, ""))}
              />
              <Select value={inputCurrency} onValueChange={setInputCurrency}>
                <SelectTrigger className="w-24">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="PLN">PLN</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label>Employment type</Label>
            <RadioGroup
              value={employmentType}
              onValueChange={(v) => setEmploymentType(v as EmploymentType)}
              className="flex gap-4 pt-1"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="employee" id="emp" />
                <Label htmlFor="emp" className="font-normal">Employee</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="self_employed" id="se" />
                <Label htmlFor="se" className="font-normal">Self-employed</Label>
              </div>
            </RadioGroup>
          </div>

          <div className="grid gap-2">
            <Label>Marital status</Label>
            <RadioGroup
              value={maritalStatus}
              onValueChange={(v) => setMaritalStatus(v as MaritalStatus)}
              className="flex gap-4 pt-1"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="single" id="single" />
                <Label htmlFor="single" className="font-normal">Single</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="married" id="married" />
                <Label htmlFor="married" className="font-normal">Married</Label>
              </div>
            </RadioGroup>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="children">Children</Label>
            <Select value={children} onValueChange={setChildren}>
              <SelectTrigger id="children">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["0", "1", "2", "3", "4", "5"].map((n) => (
                  <SelectItem key={n} value={n}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {maritalStatus === "married" && (
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="spouse">Spouse gross annual income ({inputCurrency})</Label>
              <Input
                id="spouse"
                inputMode="numeric"
                value={spouseIncomeStr}
                onChange={(e) => setSpouseIncomeStr(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </div>
          )}
        </CardContent>
      </Card>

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
          <CountryCard key={r.country.code} rank={i + 1} r={r} />
        ))}
      </div>

      {ruleset && results && results.length > 0 && (
        <Card className="mt-8 py-4">
          <CardContent className="px-4 sm:px-6">
            <h2 className="mb-1 font-semibold">Net income across the salary range</h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Household net (EUR) as the primary gross income varies, with your other
              inputs held fixed. The dashed line marks your current income.
            </p>
            <SweepChart
              countries={ruleset.countries}
              rules={ruleset.rules as unknown as TaxRuleDoc[]}
              employmentType={employmentType}
              maritalStatus={maritalStatus}
              spouseGrossEUR={
                maritalStatus === "married"
                  ? (Number(spouseIncomeStr) || 0) *
                    (inputCurrency === "PLN"
                      ? 1 /
                        (ruleset.exchangeRates.find(
                          (fx) => fx.base === "EUR" && fx.quote === "PLN",
                        )?.rate ?? 4.26)
                      : 1)
                  : 0
              }
              children={Number(children)}
              eurPln={
                ruleset.exchangeRates.find((fx) => fx.base === "EUR" && fx.quote === "PLN")
                  ?.rate ?? 4.26
              }
              currentIncomeEUR={
                (Number(incomeStr) || 0) *
                (inputCurrency === "PLN"
                  ? 1 /
                    (ruleset.exchangeRates.find(
                      (fx) => fx.base === "EUR" && fx.quote === "PLN",
                    )?.rate ?? 4.26)
                  : 1)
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

function CountryCard({ rank, r }: { rank: number; r: RankedResult }) {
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
                  <Badge variant="secondary" className="font-normal">{r.rule.regimeName}</Badge>
                  {r.rule.status !== "verified" && (
                    <Badge
                      variant="outline"
                      className="border-amber-500 font-normal text-amber-600 dark:text-amber-400"
                    >
                      {r.rule.status === "draft" ? "draft — unverified" : "needs re-verification"}
                    </Badge>
                  )}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  net {fmt(r.netEUR / 12, "EUR")}/month
                  {isLocalCurrency && <> · {fmt(r.netLocal, r.country.currency)}/year</>}
                  {" · "}effective rate {pct(r.effectiveRate)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold tabular-nums">{fmt(r.netEUR, "EUR")}</div>
                <div className="text-xs text-muted-foreground">net / year</div>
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
            <div className="grid gap-1.5 text-sm">
              <BreakdownRow
                label="Gross household income"
                value={fmt(r.grossEUR, "EUR")}
              />
              <BreakdownRow
                label="Income tax"
                value={`− ${fmt(r.toEUR(r.result.incomeTax), "EUR")}`}
              />
              {r.result.contributions.map((c) => (
                <BreakdownRow
                  key={c.name}
                  label={c.name}
                  value={`− ${fmt(r.toEUR(c.amount), "EUR")}`}
                />
              ))}
              <Separator className="my-1" />
              <BreakdownRow label="Net take-home" value={fmt(r.netEUR, "EUR")} strong />
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
                <span>Marginal rate: {pct(r.marginal)}</span>
                {r.result.employerCostAnnual !== null && (
                  <span>
                    Total employer cost: {fmt(r.toEUR(r.result.employerCostAnnual), "EUR")}
                  </span>
                )}
              </div>
            </div>

            {r.result.notes.length > 0 && (
              <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                {r.result.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}

            <p className="mt-4 text-xs text-muted-foreground">
              Tax year {r.rule.taxYear} · last verified {r.rule.verifiedAt} ·{" "}
              <a
                href={r.rule.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                {r.rule.sourceName}
              </a>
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
