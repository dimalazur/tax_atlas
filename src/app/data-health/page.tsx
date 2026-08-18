"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const STALE_AFTER_DAYS = 180;

const DAY_MS = 24 * 60 * 60 * 1000;

function ageInDays(verifiedAt: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(verifiedAt).getTime()) / DAY_MS));
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    verified: "border-emerald-500 text-emerald-600 dark:text-emerald-400",
    draft: "border-amber-500 text-amber-600 dark:text-amber-400",
    stale: "border-red-500 text-red-600 dark:text-red-400",
  };
  return (
    <Badge variant="outline" className={`font-normal ${styles[status] ?? ""}`}>
      {status}
    </Badge>
  );
}

export default function DataHealthPage() {
  const ruleset = useQuery(api.calculator.getRuleset);

  const rules = ruleset?.rules ?? [];
  const counts = {
    verified: rules.filter((r) => r.status === "verified").length,
    draft: rules.filter((r) => r.status === "draft").length,
    stale: rules.filter((r) => r.status === "stale").length,
  };
  const total = rules.length;
  const verifiedShare = total > 0 ? counts.verified / total : 0;

  const byAge = [...rules].sort(
    (a, b) => new Date(a.verifiedAt).getTime() - new Date(b.verifiedAt).getTime(),
  );
  const oldest = byAge[0];

  const countryOf = (code: string) => ruleset?.countries.find((c) => c.code === code);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-8">
        <Link
          href="/"
          className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          ← Back to calculator
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Data health</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Every tax rule is verified against its official source by a human before
          it is marked <span className="font-medium">verified</span>. A monthly
          check flags any rule whose verification is older than {STALE_AFTER_DAYS}{" "}
          days as <span className="font-medium">stale</span> until it is
          re-verified. This page shows where that process stands right now.
        </p>
      </header>

      {!ruleset && <p className="text-sm text-muted-foreground">Loading…</p>}

      {ruleset && (
        <>
          <section className="mb-8 grid gap-4 sm:grid-cols-3">
            <Card className="py-4">
              <CardHeader className="px-4">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Verified
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {counts.verified}
                  <span className="text-base font-normal text-muted-foreground">
                    {" "}/ {total}
                  </span>
                </p>
              </CardContent>
            </Card>
            <Card className="py-4">
              <CardHeader className="px-4">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Draft
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-3xl font-bold text-amber-600 dark:text-amber-400">
                  {counts.draft}
                </p>
              </CardContent>
            </Card>
            <Card className="py-4">
              <CardHeader className="px-4">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Stale
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-3xl font-bold text-red-600 dark:text-red-400">
                  {counts.stale}
                </p>
              </CardContent>
            </Card>
          </section>

          <section className="mb-8">
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium">Verified share</span>
              <span className="text-muted-foreground">
                {Math.round(verifiedShare * 100)}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${verifiedShare * 100}%` }}
              />
            </div>
            {oldest && (
              <p className="mt-2 text-sm text-muted-foreground">
                Oldest verification: {oldest.verifiedAt} (
                {ageInDays(oldest.verifiedAt)} days ago) —{" "}
                {countryOf(oldest.countryCode)?.name},{" "}
                {oldest.employmentType === "employee" ? "employee" : "self-employed"}.
                Rules are flagged stale after {STALE_AFTER_DAYS} days.
              </p>
            )}
          </section>

          <section className="mb-8">
            <h2 className="mb-3 text-lg font-semibold">
              All rules, oldest verification first
            </h2>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Country</th>
                    <th className="px-3 py-2 font-medium">Rule</th>
                    <th className="px-3 py-2 font-medium">Tax year</th>
                    <th className="px-3 py-2 font-medium">Verified</th>
                    <th className="px-3 py-2 font-medium">Age</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {byAge.map((rule) => {
                    const country = countryOf(rule.countryCode);
                    return (
                      <tr
                        key={`${rule.countryCode}-${rule.employmentType}-${rule.taxYear}-${rule.regime ?? "general"}`}
                        className="border-b last:border-b-0"
                      >
                        <td className="whitespace-nowrap px-3 py-2">
                          <span aria-hidden>{country?.flag}</span> {country?.name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {rule.employmentType === "employee"
                            ? "Employee"
                            : "Self-employed"}
                        </td>
                        <td className="px-3 py-2">{rule.taxYear}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <a
                            href={rule.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline underline-offset-4"
                          >
                            {rule.verifiedAt}
                          </a>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {ageInDays(rule.verifiedAt)} d
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={rule.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {ruleset.costOfLiving?.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-lg font-semibold">Price levels</h2>
              {ruleset.costOfLiving.map((c) => (
                <p key={c.countryCode} className="text-sm text-muted-foreground">
                  {countryOf(c.countryCode)?.name ?? c.countryCode}: {c.priceLevel} (EU27 = 100,{" "}
                  {c.referenceYear}) · verified {c.verifiedAt} ({ageInDays(c.verifiedAt)} days
                  ago) · <StatusBadge status={c.status} /> ·{" "}
                  <a
                    href={c.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {c.sourceName}
                  </a>
                </p>
              ))}
              {ruleset.costOfLiving.some((c) => c.rents) && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Rent estimates for {ruleset.costOfLiving.filter((c) => c.rents).length}{" "}
                  countries share the same status and verification date ·{" "}
                  <a
                    href={ruleset.costOfLiving.find((c) => c.rents)!.rents.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {ruleset.costOfLiving.find((c) => c.rents)!.rents.sourceName}
                  </a>{" "}
                  — market estimates, not quotes; see the{" "}
                  <Link href="/methodology" className="underline underline-offset-4">
                    methodology page
                  </Link>{" "}
                  for the table.
                </p>
              )}
            </section>
          )}

          <section className="mb-8">
            <h2 className="mb-2 text-lg font-semibold">Exchange rates</h2>
            {ruleset.exchangeRates.map((fx) => (
              <p
                key={`${fx.base}${fx.quote}`}
                className="text-sm text-muted-foreground"
              >
                1 {fx.base} = {fx.rate} {fx.quote} · verified {fx.verifiedAt} (
                {ageInDays(fx.verifiedAt)} days ago) ·{" "}
                <a
                  href={fx.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  {fx.sourceName}
                </a>
              </p>
            ))}
          </section>

          <section>
            <h2 className="mb-2 text-lg font-semibold">How rules are kept fresh</h2>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>
                Every rule stores its tax year, official source, verification date,
                and assumptions — shown on the{" "}
                <Link href="/methodology" className="underline underline-offset-4">
                  methodology page
                </Link>
                .
              </li>
              <li>
                A scheduled job runs monthly and marks any verified rule older than{" "}
                {STALE_AFTER_DAYS} days as stale.
              </li>
              <li>
                Stale and draft rules are re-checked against official sources by a
                human before returning to verified — updates are never applied
                automatically.
              </li>
            </ol>
          </section>
        </>
      )}
    </main>
  );
}
