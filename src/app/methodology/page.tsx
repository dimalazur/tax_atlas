"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RuleProvenance, RuleStatusBadge, rateStanding } from "@/components/tax/RuleProvenance";

export default function MethodologyPage() {
  const ruleset = useQuery(api.calculator.getRuleset);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-8">
        <Link
          href="/"
          className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          ← Back to calculator
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Methodology &amp; sources</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Every tax rule in TaxAtlas carries its tax year, official source, and the
          date it was last verified. Rules whose verification is older than six
          months are automatically flagged for re-verification. Calculations are
          simplified models — the assumptions for each country are listed below.
          See the{" "}
          <Link href="/data-health" className="underline underline-offset-4">
            data health page
          </Link>{" "}
          for the current verification status of every rule.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          A number reaches this site by one of two paths, and they do not carry the
          same weight. A person reading the official source and writing the number
          down is the only path to the{" "}
          <span className="font-medium">verified</span> badge. Automation may also
          move a number that an official source publishes in machine-readable form,
          but only within a parameter set a person already approved, only from that
          same source, only by a plausible amount, and only if the result still
          produces a plausible household — and what it writes is badged{" "}
          <span className="font-medium">auto-updated — unreviewed</span> until a
          person checks it. Automation can never mark anything verified, and every
          automated change keeps the value it replaced so it can be put back. The{" "}
          <Link href="/data-health" className="underline underline-offset-4">
            data health page
          </Link>{" "}
          lists what automation has changed lately and what it was refused.
        </p>
      </header>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">What the calculator models</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Personal income tax on employment or business income, including household mechanisms (joint taxation, family quotients, child allowances/credits) where the country has them.</li>
          <li>Mandatory employee or self-employed social contributions.</li>
          <li>Total employer cost for employees, as an approximation.</li>
        </ul>
        <h2 className="mb-2 mt-6 text-lg font-semibold">What it does not model (yet)</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Expat regimes beyond the four modeled (Beckham, IFICI, 30% ruling, ryczałt) — and for those four, only the conditions a short questionnaire can settle.</li>
          <li>Deductions beyond the standard ones: mortgage, pensions, donations, professional expenses above flat allowances.</li>
          <li>Capital, rental, or foreign income; wealth taxes; VAT and consumption taxes.</li>
          <li>Cost of living beyond the price-level index and the rent table — utilities, transport, childcare and healthcare are not counted.</li>
          <li>Tax residency rules and treaties — results assume full-year residency in each country.</li>
        </ul>
      </section>

      <h2 className="mb-3 text-lg font-semibold">Rules &amp; sources by country</h2>

      {!ruleset && <p className="text-sm text-muted-foreground">Loading…</p>}

      <div className="flex flex-col gap-4">
        {ruleset?.countries.map((country) => {
          const rules = ruleset.rules.filter((r) => r.countryCode === country.code);
          return (
            <Card key={country.code} className="py-4">
              <CardHeader className="px-4 sm:px-6">
                <CardTitle className="flex items-center gap-2 text-base">
                  <span className="text-xl" aria-hidden>{country.flag}</span>
                  {country.name}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({country.currency})
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 sm:px-6">
                <div className="flex flex-col gap-4">
                  {rules.map((rule) => (
                    <div
                      key={`${rule.countryCode}-${rule.employmentType}-${rule.taxYear}-${rule.regime ?? "general"}`}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">
                          {rule.employmentType === "employee" ? "Employee" : "Self-employed"}
                        </span>
                        <Badge variant="secondary" className="font-normal">
                          {rule.regimeName}
                        </Badge>
                        <RuleStatusBadge status={rule.status} compact />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        <RuleProvenance rule={rule} />
                      </p>
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                        {rule.assumptions.map((a: string) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {ruleset && ruleset.costOfLiving?.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-semibold">Price levels</h2>
          <p className="mb-2 text-sm text-muted-foreground">
            Used only by the optional purchasing-power adjustment on the comparison —
            net income is divided by the country&apos;s comparative price level, where the
            EU27 average is 100. Reference year {ruleset.costOfLiving[0].referenceYear} ·{" "}
            <a
              href={ruleset.costOfLiving[0].sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              {ruleset.costOfLiving[0].sourceName}
            </a>
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
            {ruleset.costOfLiving.map((c) => (
              <li key={c.countryCode}>
                {ruleset.countries.find((x) => x.code === c.countryCode)?.name ??
                  c.countryCode}
                : {c.priceLevel} ({c.status})
              </li>
            ))}
          </ul>
        </section>
      )}

      {ruleset && ruleset.costOfLiving?.some((c) => c.rents) && (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-semibold">Rents</h2>
          <p className="mb-2 text-sm text-muted-foreground">
            Used only by the optional &ldquo;subtract rent&rdquo; comparison. These are
            market estimates for a typical furnished flat, not quotes — a real lease can
            differ widely by district, condition and timing. Monthly EUR ·{" "}
            <a
              href={ruleset.costOfLiving.find((c) => c.rents)!.rents.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
            >
              {ruleset.costOfLiving.find((c) => c.rents)!.rents.sourceName}
            </a>
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Country</th>
                  <th className="px-3 py-2 font-medium">Capital</th>
                  <th className="px-3 py-2 font-medium">1 / 2 / 3-bed, capital</th>
                  <th className="px-3 py-2 font-medium">1 / 2 / 3-bed, national</th>
                </tr>
              </thead>
              <tbody>
                {ruleset.costOfLiving
                  .filter((c) => c.rents)
                  .map((c) => (
                    <tr key={c.countryCode} className="border-b last:border-b-0">
                      <td className="px-3 py-2">
                        {ruleset.countries.find((x) => x.code === c.countryCode)?.name ??
                          c.countryCode}
                      </td>
                      <td className="px-3 py-2">{c.rents.capitalName}</td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                        {[1, 2, 3].map((b) => c.rents.capital[b]).join(" / ")}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                        {[1, 2, 3].map((b) => c.rents.national[b]).join(" / ")}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {ruleset && (
        <section className="mt-8">
          <h2 className="mb-2 text-lg font-semibold">Exchange rates</h2>
          {ruleset.exchangeRates.map((fx) => (
            <p key={`${fx.base}${fx.quote}`} className="text-sm text-muted-foreground">
              1 {fx.base} = {fx.rate} {fx.quote} · {rateStanding(fx)} ·{" "}
              <a href={fx.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                {fx.sourceName}
              </a>
            </p>
          ))}
        </section>
      )}

      <p className="mt-10 text-xs text-muted-foreground">
        TaxAtlas provides estimates for orientation, not tax advice. Always confirm
        with the official sources linked above or a qualified adviser.
      </p>
    </main>
  );
}
