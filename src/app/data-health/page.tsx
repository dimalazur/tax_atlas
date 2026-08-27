"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RuleStatusBadge, rateStanding } from "@/components/tax/RuleProvenance";
import { describeChange } from "@/lib/tax/updates";
import { STALE_AFTER_DAYS, ageInDays, toRuleDocs } from "@/lib/tax/provenance";
import { driftedRules, unreadableRules } from "@/lib/tax/paramShape";
import { rankCountries } from "@/lib/tax/ranking";
import { DEFAULT_SNAPSHOT } from "@/lib/tax/snapshot";

export default function DataHealthPage() {
  const ruleset = useQuery(api.calculator.getRuleset);
  const revisions = useQuery(api.updates.reviewQueue, {});

  const rules = ruleset?.rules ?? [];
  // whether every seeded rule actually computes, asked of a typical household
  const broken = ruleset
    ? rankCountries(
        {
          countries: ruleset.countries,
          rules: toRuleDocs(ruleset.rules),
          exchangeRates: ruleset.exchangeRates,
          costOfLiving: ruleset.costOfLiving,
        },
        DEFAULT_SNAPSHOT,
      ).failed
    : [];
  // The ranking above only exercises the rules a standard household reaches —
  // one year, one employment type, no special regimes. These two ask every
  // stored row whether this build can still read it, and whether it still says
  // what the build says, which is the pair of questions a stale seed answers no
  // to long before anyone notices a wrong figure on a page.
  const storedRules = ruleset ? toRuleDocs(ruleset.rules) : [];
  const unreadable = unreadableRules(storedRules);
  const drifted = driftedRules(storedRules);
  const counts = {
    verified: rules.filter((r) => r.status === "verified").length,
    draft: rules.filter((r) => r.status === "draft").length,
    stale: rules.filter((r) => r.status === "stale").length,
    unreviewed: rules.filter((r) => r.status === "unreviewed").length,
  };
  const total = rules.length;
  const verifiedShare = total > 0 ? counts.verified / total : 0;

  const byAge = [...rules].sort(
    (a, b) => new Date(a.verifiedAt).getTime() - new Date(b.verifiedAt).getTime(),
  );
  // A draft's date is the day its parameters were transcribed, not a day anyone
  // checked them — and a draft can never go stale. So the headline age comes
  // from the rules that actually claim verification, or the number underneath
  // the stale window would describe the seed run.
  const oldest = byAge.find((r) => r.status === "verified" || r.status === "stale");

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
          re-verified. Automation can also move a published number through the
          update gate, but what it writes stays{" "}
          <span className="font-medium">unreviewed</span> until a person checks it,
          and it can never mark anything verified. This page shows where that
          process stands right now.
        </p>
      </header>

      {!ruleset && <p className="text-sm text-muted-foreground">Loading…</p>}

      {ruleset && (
        <>
          <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <Card className="py-4">
              <CardHeader className="px-4">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Auto-updated, unreviewed
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4">
                <p className="text-3xl font-bold text-sky-600 dark:text-sky-400">
                  {counts.unreviewed}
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
            <h2 className="mb-2 text-lg font-semibold">Rules that compute</h2>
            {broken.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                All {ruleset.countries.length} countries produce a result for a
                standard household. A rule that threw would be named here and would
                appear on the comparison page as missing, rather than quietly
                shortening the ranking.
              </p>
            ) : (
              <div className="rounded-lg border border-red-300 p-3 dark:border-red-900">
                <p className="text-sm font-medium text-red-600 dark:text-red-400">
                  {broken.length} of {ruleset.countries.length} countries fail to
                  compute for a standard household.
                </p>
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                  {broken.map((f) => (
                    <li key={f.country.code}>
                      <span aria-hidden>{f.country.flag}</span> {f.country.name} —{" "}
                      {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="mb-8">
            <h2 className="mb-2 text-lg font-semibold">Stored rules against this build</h2>
            {unreadable.length === 0 && drifted.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                All {total} stored rules carry the parameters this build expects, with
                the same numbers in them. Parameters live in the database and the
                calculators that read them live in the build, so the two can drift
                apart, and one that had would be named here.
              </p>
            ) : (
              <div className="space-y-3">
                {unreadable.length > 0 && (
                  <div className="rounded-lg border border-red-300 p-3 dark:border-red-900">
                    <p className="text-sm font-medium text-red-600 dark:text-red-400">
                      {unreadable.length} stored{" "}
                      {unreadable.length === 1 ? "rule is" : "rules are"} shaped
                      differently from this build and cannot be read.
                    </p>
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {unreadable.map((d) => (
                        <li key={d.label}>
                          <span className="font-medium">{d.label}</span> — {d.problem}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Re-seed the database to bring it back in line:{" "}
                      <code className="rounded bg-muted px-1 py-0.5 text-xs">
                        npx convex run seed:run
                      </code>
                      .
                    </p>
                  </div>
                )}
                {drifted.length > 0 && (
                  <div className="rounded-lg border border-amber-300 p-3 dark:border-amber-900">
                    <p className="text-sm font-medium text-amber-600 dark:text-amber-400">
                      {drifted.length} stored{" "}
                      {drifted.length === 1 ? "rule holds numbers" : "rules hold numbers"}{" "}
                      this build disagrees with, and no automated update explains them.
                    </p>
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {drifted.map((d) => (
                        <li key={d.label}>
                          <span className="font-medium">{d.label}</span> — {d.problem}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-sm text-muted-foreground">
                      These pages are showing the stored figure. Re-seed to show the
                      build&rsquo;s:{" "}
                      <code className="rounded bg-muted px-1 py-0.5 text-xs">
                        npx convex run seed:run
                      </code>
                      .
                    </p>
                  </div>
                )}
              </div>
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
                          <RuleStatusBadge status={rule.status} compact />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="mb-8">
            <h2 className="mb-1 text-lg font-semibold">What automation has done lately</h2>
            <p className="mb-3 text-sm text-muted-foreground">
              Every proposal an automated feed has made, whether it was applied or
              refused by the update gate. Approving one (promoting it to verified)
              and reverting one are maintainer commands, not buttons:{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                npx convex run updates:approve
              </code>{" "}
              and{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                npx convex run updates:revert
              </code>
              .
            </p>
            {revisions === undefined && (
              <p className="text-sm text-muted-foreground">Loading…</p>
            )}
            {revisions?.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nothing yet — no automated feed has proposed a change to a tax rule.
              </p>
            )}
            <div className="space-y-3">
              {revisions?.map((rev) => (
                <div key={rev._id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">
                      {countryOf(rev.countryCode)?.name ?? rev.countryCode}
                    </span>
                    <Badge
                      variant="outline"
                      className={`font-normal ${
                        rev.decision === "applied"
                          ? "border-sky-500 text-sky-600 dark:text-sky-400"
                          : rev.decision === "reverted"
                            ? "border-amber-500 text-amber-600 dark:text-amber-400"
                            : "border-red-500 text-red-600 dark:text-red-400"
                      }`}
                    >
                      {rev.decision}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      read {rev.fetchedAt.slice(0, 10)} from{" "}
                      <a
                        href={rev.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-4"
                      >
                        {rev.sourceName}
                      </a>
                    </span>
                  </div>
                  {rev.reason && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Refused by the {rev.guardrail} guardrail: {rev.reason}
                    </p>
                  )}
                  {rev.changes.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                      {rev.changes.map((c) => (
                        <li key={c.path} className="font-mono">
                          {describeChange(c)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>

          {ruleset.costOfLiving?.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-2 text-lg font-semibold">Price levels</h2>
              {ruleset.costOfLiving.map((c) => (
                <p key={c.countryCode} className="text-sm text-muted-foreground">
                  {countryOf(c.countryCode)?.name ?? c.countryCode}: {c.priceLevel} (EU27 = 100,{" "}
                  {c.referenceYear}) · verified {c.verifiedAt} ({ageInDays(c.verifiedAt)} days
                  ago) · <RuleStatusBadge status={c.status} compact /> ·{" "}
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
                1 {fx.base} = {fx.rate} {fx.quote} · {rateStanding(fx)} (
                {ageInDays(fx.autoUpdatedAt ?? fx.verifiedAt)} days ago) ·{" "}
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
