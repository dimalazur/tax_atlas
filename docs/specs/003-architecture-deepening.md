# Spec 003: Architecture Deepening

Status: `delivered` (see [Delivery Record](#delivery-record))
Date: 2026-08-18
Delivered: 2026-08-18
Builds on: [Spec 001 — Europe Tax Comparison Calculator](001-europe-tax-comparison-calculator.md), [Spec 002 — Depth & Trust Expansion](002-depth-and-trust-expansion.md)

## Problem Statement

TaxAtlas's roadmap is "add countries, deepen countries" — and the codebase taxes exactly that motion. The person maintaining it hits the same friction on every increment:

- Adding one country requires coordinated edits across three to seven files (the engine, the seed data, the page content, the currency allow-list), agreeing on an implicit contract enforced only by type casts and one compensating test. Git history confirms it: the Iceland commit touched the engine, the data module, and the content module with nothing tying them together.
- Each of the 21 country calculators re-derives the same calling convention — spouse handling, per-person summation, step-list bookends, the employer-cost ternary — so roughly two-thirds of every calculator is ceremony rather than tax law, and a fix to the convention is a 21-place fix.
- The two main pages are god components: the ranking pipeline and the country-page model builder are pure domain logic trapped inside client components where no test can reach them. A country whose calculator throws silently vanishes from the ranking — the exact bug class tests exist to catch, in the exact place tests cannot go.
- The comparison chart is a hand-copy of the generic chart component; a rendering bug (the hover layout shift) had to be fixed twice, and copied prose has already drifted into a context where it is wrong.
- The seed path stamps any rule that *forgets* to state its provenance as `verified` — the product's strongest trust claim, defaulted from an omission. Twelve unchecked rules currently wear the green badge. For a product whose differentiator is provenance, this is the most consequential line in the backend.
- The same rule document is described three times (seed shape, engine shape, database schema), forcing eleven `as unknown as` casts at the one seam the data actually crosses; the 180-day staleness policy is written twice, in two units, in two layers.
- One 1,668-line data module holds five datasets with five unrelated change drivers — a daily-automated FX feed, an annual cost-of-living estimate, biennial tax tables, the country roster, and the seed assembly — sharing nothing but the word "data".

None of this is visible to a visitor today. All of it determines how fast the next seventeen countries ship and whether the trust badges keep meaning what they say.

## Solution

Deepen the modules without moving the load-bearing interface. The engine's public interface — rule selection, calculation, marginal rate, regions, regimes, eligibility — is explicitly frozen; every increment happens beneath it, so the existing 631 tests act as the safety net throughout.

Increments, in recommended build order, each shippable independently:

1. **Honest seed defaults and one rule document type** — an unstated provenance becomes `draft`, never `verified`; the seed shape is derived from the canonical rule document type instead of independently declared; the staleness policy becomes one exported constant; the casts at the database seam collapse into one adapter. The dead starter table goes.
2. **Collapse the comparison chart into the generic chart** — the sweep chart keeps only its calculation (rules → series) and delegates all rendering to the generic line chart; the palette, geometry, and CSS-variable convention move to one shared chart theme.
3. **One module per country** — each country's parameter types, parameter values, calculator, and page content merge into a single country module exporting one value; the registry assembles them. The separate content module disappears; the currency allow-list derives from the country modules instead of being maintained by hand.
4. **Deepen the country calculators** — a per-person combinator absorbs the shared calling convention (spouse handling, summation, step bookends, employer cost, region-note plumbing); a country contributes only its genuine tax law, with household-level twists (Iceland's credit transfer) as explicit adjustments. Joint-assessment systems (Germany, France) stay hand-written.
5. **Extract the page seams** — the home-page ranking pipeline and the country-page model builder become pure functions in the tax layer; the pages keep state and rendering. A country that fails to compute surfaces as data in the result rather than being silently dropped.
6. **Split the data module by change driver** — countries, exchange rates, cost of living, and rule assembly each get their own module; per-country parameters live in the country modules from increment 3. Verification dates become per-dataset instead of one global stamp.

Increment 1 is first because it is small and fixes the trust bug; 2 is an independent quick win; 3 and 4 are one migration walked country by country; 5 and 6 harvest what 3 makes easy.

## User Stories

### Trust and provenance

1. As a visitor, I want the `verified` badge to appear only on rules a person actually checked, so that the trust signal cannot be produced by an omission.
2. As a data reviewer, I want a seed that forgets to state its status to land as `draft`, so that the safe default runs toward less claimed trust, not more.
3. As a data reviewer, I want `verified` to require an explicit assertion in the seed, so that the strongest claim is always a deliberate act.
4. As a visitor reading the data-health page, I want the verified/draft/stale/unreviewed counts to reflect real review states, so that the page is an honest instrument rather than an artifact of the seed run.
5. As a maintainer, I want the staleness window defined exactly once, so that the data-health page and the freshness cron cannot disagree about what "stale" means.
6. As a maintainer, I want each dataset (rules, cost of living, exchange rates) to carry its own verification date, so that "oldest verification" reflects checking, not seeding.

### Adding and maintaining countries

7. As a maintainer adding a country, I want everything that country needs — parameter types, values, calculator, prose, bracket table, currency — in one module, so that the work is one file plus tests rather than a seven-file scavenger hunt.
8. As a maintainer, I want the registry to assemble country modules automatically, so that registering a country is adding it to a directory listing, not editing a dictionary by hand.
9. As a maintainer answering "what does Iceland do with its personal credit?", I want the arithmetic, the amount, and the explanation adjacent in one module, so that understanding a country doesn't require bouncing between three files.
10. As a maintainer, I want the parameter values type-checked against the parameter types at the definition site, so that a typo in a seeded number is a compile error, not a wrong calculation discovered later.
11. As a maintainer, I want the supported-currency list derived from the country modules, so that adding a country cannot silently ship a currency the URL snapshot rejects.
12. As a maintainer writing a new calculator, I want to write only the country's genuine tax law, so that the ~55 lines of calling-convention ceremony cannot be re-derived wrongly.
13. As a maintainer, I want spouse handling, per-person summation, and step-list bookends implemented once in a combinator, so that a convention fix is a one-place fix.
14. As a maintainer, I want household-level mechanisms (credit transfer, joint assessment) expressed as explicit, named adjustments, so that a country's one real twist is visible rather than buried in boilerplate.
15. As an agent implementing a country increment, I want the country module's shape to be one exported value with a known type, so that I can copy the nearest neighbor and the compiler tells me what is missing.

### Pages and ranking

16. As a visitor, I want a country whose calculation fails to be visibly reported (and reflected on the data-health page) rather than silently missing from the ranking, so that a broken seed cannot masquerade as a shorter list.
17. As a maintainer, I want the ranking pipeline to be a pure function of the ruleset and the household snapshot, so that ranking bugs are reproducible in a test without a browser.
18. As a maintainer, I want the country-page model (steps, sweeps, prior-year delta, formatter inputs) built by a pure function, so that the 13-dependency memo becomes a testable seam.
19. As a maintainer, I want the regime-versus-general content dispatch unified behind one lookup, so that the same three-way branch is not repeated per content kind.
20. As a visitor, I want page behavior unchanged by these refactors — same rankings, same numbers, same layout, so that the work is invisible to me.

### Charts

21. As a visitor, I want the comparison chart and the country-page charts to look and behave identically (hover, readout, crosshair, dark mode), so that the product feels like one instrument.
22. As a maintainer, I want exactly one implementation of the chart geometry, hover handling, and readout, so that a chart bug is fixed once.
23. As a maintainer, I want the chart palette and CSS-variable convention in one theme module, so that light/dark definitions cannot drift between charts.
24. As a maintainer, I want chart copy (like the "nearest your income" label) supplied by the caller, so that prose cannot leak into contexts where it is false.

### Types at the seams

25. As a maintainer, I want the rule document described once, with the seed shape derived from it, so that the three descriptions cannot drift apart.
26. As a maintainer, I want documents crossing the database seam converted by one adapter function, so that scattered casts disappear and the conversion is a single tested spot.
27. As a maintainer, I want parameter types to distinguish rates from amounts where a country module is being touched anyway, so that the update gate's bounds checks can become exact for that country instead of guessing kind from magnitude.

### Data module

28. As a maintainer, I want the daily-automated exchange-rate table in its own module, so that automation's write target is isolated from hand-maintained tax law.
29. As a maintainer, I want cost-of-living data separate from tax parameters, so that an annual price-level update cannot touch a bracket table.
30. As a maintainer, I want the prior-year derivation machinery visible in its own module, so that the rule "history is transcribed, never inferred" is discoverable.
31. As an agent exploring the codebase, I want each data module's name to say what changes it, so that I can find the right edit site without reading 1,668 lines.

## Implementation Decisions

- **The engine's public interface is frozen.** Rule selection, calculation, marginal rate, region/regime enumeration, and eligibility keep their exact signatures. Every increment is below this line; any change that would require editing an existing engine test's *call* is out of bounds. (The 631 existing tests are the migration's safety net — they must pass unmodified throughout.)
- **The dependency direction stands: backend depends on the pure layer, never the reverse.** All judgment (guardrails, seed derivation, ranking) lives in the pure, tested layer; backend functions remain thin adapters. This was the best decision in the codebase and every increment preserves it.
- **Country module shape** (from the architecture review; the compiler enforces the contract the casts used to fake):

  ```ts
  interface CountryModule {
    country: CountryDoc;                    // code, name, currency, flag
    params: Record<year, ParamsForCountry>; // typed values at the definition site
    calculators: Record<key, CalcFn>;       // general + regimes
    content: CountryContent;                // mechanism prose, bracketTable, parameters, regionLabel
    rules: RuleSeed[];                      // provenance-bearing seeds
  }
  ```

  The registry composes all country modules; the calculator dictionary, the seed list, the content lookup, and the supported-currency list are all derived from it. The `countryCode:regime` composite-key convention is kept but produced in exactly one place.
- **Per-person combinator.** A `perPerson(calcPerson, householdAdjust?)` combinator implements the individual-taxation pattern: build the people list from marital status, sum with a picker, emit the gross/net step bookends, apply the employer-cost rule. `householdAdjust` is the named hook for household-level mechanisms (Iceland's credit transfer is the reference case). Joint-assessment countries (Germany, France) do not use the combinator — their household logic *is* the implementation, not ceremony. Migration is per-country and incremental; a country works identically before and after its move.
- **Seed trust default.** The seed shape is derived from the canonical rule document type (`Omit` of the server-stamped fields, with status optional). Unstated status becomes `draft`. Seed documents are fully derived in the pure layer (one function producing insert-ready documents, including the status defaulting); the backend seed function only inserts what it is given. Rules currently relying on the `verified` default get their status stated explicitly — each one either genuinely re-verified or honestly `draft`; the data-health page will change accordingly, and that change is the point.
- **One staleness constant** exported from the pure layer, consumed by both the freshness cron and the data-health page. One adapter function converts database documents to the canonical rule document type; scattered casts are deleted.
- **Chart consolidation.** The generic line chart is the single renderer. The sweep chart becomes a thin adapter: rules → series, then delegate. Formatting, the flag-emoji legend variant, and the readout caption become props. A shared chart-theme module owns the palette, geometry constants, and the CSS-variable convention including dark mode.
- **Page seams.** `rankCountries(ruleset, householdSnapshot) → RankedResult[]` and `buildCountryModel(rule, priorRule, country, rates, householdSnapshot) → CountryPageModel` move to the pure layer. Computation failures return as data (a per-country error entry) — the ranking renders what succeeded and reports what didn't; the silent catch-and-drop is removed. The closure-in-a-field (`toEUR` smuggled through the result type) is replaced by returning enough data for the page to format.
- **Data module split** follows change drivers: countries/FX/cost-of-living/rule-assembly as separate modules; per-country parameters live in their country modules. The prior-year derivation keeps its semantics ("derived only where a table was actually transcribed, marked draft, never inferred") and becomes its own visible module.
- **Rate/amount types are opportunistic, not a sweep.** When a country module is created (increment 3), its parameter types may adopt the rate/amount distinction; a codebase-wide retrofit is explicitly not required. The update gate keeps its magnitude heuristic as fallback for untyped params.
- **Order of operations** for the big migration: increment 3 and 4 proceed country-by-country (one commit per country or small group), each move leaving the full suite green. No flag-day rewrite.
- **Deliberately untouched:** the update-gate guardrail chain, the URL snapshot module, the cost module, the provenance components, the prior-year semantics, and the backend function surface (`propose`/`approve`/`revert`/`reviewQueue` keep their contracts).

## Testing Decisions

- A good test exercises external behavior through a module's interface — never internals. The refactor's central test property is **invariance**: the existing suites pass unmodified before, during, and after each increment. A refactor step that requires changing an existing assertion is a behavior change and must be justified as such (the one intended behavior change: seed status defaulting, and the data-health counts that follow from it).
- **The existing 13 suites are the primary net** (engine sanity over every rule, official-calculator fixtures, step reconciliation, years/regimes/regions/eligibility, guardrails, ECB, snapshot, cost/housing, content agreement). Their style — iterate over the full ruleset so a new country is automatically covered — is the house pattern and continues.
- **New seams get engine-style vitest suites:**
  - `rankCountries` — ordering, cost-of-living reindexing, currency conversion, children/marital effects on rank, and the failure path: a rule that throws yields an error entry, not a shorter list.
  - `buildCountryModel` — steps, sweep series shape, prior-year delta (including the known NaN/zero-prior edge), regime-versus-general dispatch.
  - Seed derivation — unstated status becomes `draft`; `verified` survives only when asserted; server-stamped fields are attached; every seeded rule round-trips through the one adapter without casts.
- **Structural tests replace compensating tests.** The content-agreement suite currently polices the cross-file country contract; after increment 3 the compiler enforces most of it, and the suite shrinks to what types can't say (prose non-empty for both employment types, region label present where regions exist).
- **Chart consolidation is verified by the type system plus existing behavior**, not DOM tests: the sweep adapter's series-building becomes a pure function testable with vitest (points, sorting, per-country currency scaling). No testing-library, no jsdom — per the agreed seams, component rendering stays untested.
- **No backend test harness.** The seed-status logic moves to the pure layer precisely so it is testable with plain vitest; backend functions stay thin enough that testing them would test the framework.
- Prior art: the engine sanity suite (property-style over all rules), the guardrail suite (one describe per guardrail), and the content-agreement suite (cross-module contract) are the models for the new suites.

## Out of Scope

- **A codebase-wide rate/amount type retrofit.** Only country modules being touched anyway may adopt it; the update gate's heuristic remains as fallback.
- **Money as a typed quantity (currency-tagged amounts).** Acknowledged as real primitive obsession; deferred until after the country-module migration settles the param landscape.
- **Component/DOM testing and any testing-library dependency.** The strategy is extracting logic to pure seams, not rendering assertions.
- **A backend test harness (convex-test)** for the propose/approve/revert state transitions — deliberately traded for pure-layer seed derivation; revisit only if those transitions grow policy.
- **Any change to the engine's public interface**, the guardrail chain's semantics, or the review workflow's CLI contract.
- **Re-verifying the twelve rules losing their defaulted `verified` badge.** This spec makes their status honest (`draft`); the human re-verification pass is its own work.
- **New user-facing features.** Increment 5's visible error reporting is the only intended UI change beyond the data-health counts becoming honest.
- **Renaming or restructuring the URL snapshot format.**

## Further Notes

- The architecture review behind this spec identified the deep modules that must not be broken: the calculate/registry interface, the guardrail chain, the snapshot module, the cost module, the provenance components, the backend-depends-on-pure direction, and the prior-year derivation. Treat that list as a standing constraint on every increment.
- The data-health page will look *worse* after increment 1 — fewer green badges. That is the feature: the page stops reporting the seed run and starts reporting reality. Twelve rules currently hold `verified` by default; only six have an official-calculator fixture behind them, so the verified count lands at 6 of 54 until a re-verification pass runs.
- Increments 3+4 are the same migration seen from two sides; an implementer may interleave them per country (move the country, then deepen its calculator) rather than treating them as separate passes.
- The hover-shift chart fix (committed just before this spec) was applied to both chart components separately — a live demonstration of why increment 2 exists.

## Delivery Record

*Added 2026-08-18, from an audit of the code against each increment.*

All six increments shipped. The engine's public interface held — no existing test's *call* was edited, which was the migration's stated safety condition.

### Increment by increment

1. **Honest seed defaults and one rule document type.** `buildSeedDocuments` in `provenance.ts` defaults an unstated status to `draft`; `RuleSeed` is now `Omit<TaxRuleDoc, …>` rather than a second declaration; `STALE_AFTER_DAYS` is exported once from `provenance.ts` and consumed by both the freshness cron and the data-health page; `toRuleDoc`/`toRuleDocs` is the single database-seam adapter. The schema carries no dead starter table.
2. **Chart consolidation.** `SweepChart` keeps only rules → series and delegates rendering to `MiniLineChart`; `chartTheme.ts` owns the palette and the CSS-variable convention.
3. **One module per country.** Seventeen modules under `countries/`, each exporting one `CountryModule`. The registry in `countries/index.ts` derives the calculator dictionary, the seed list, the content lookup and the currency list from a single array — registration is one entry in one place rather than four. The array itself is still hand-written rather than glob-assembled, which is the story's *effect* met by a slightly different means than its wording implies.
4. **Per-person combinator.** `perPerson` in `countries/common.ts`, with joint-assessment countries hand-written as the spec directed.
5. **Page seams.** `rankCountries(ruleset, snapshot)` and `buildCountryModel(…)` are pure functions in the tax layer. A country whose rule throws returns in `failed` and is rendered as a named failure on both the comparison and the data-health page — the silent catch-and-drop is gone.
6. **Data module split by change driver.** `data.ts` is 19 lines of assembly; `exchangeRates.ts`, `costOfLiving.ts`, `priorYear.ts` and `countries/history.ts` each hold one change driver. Cost-of-living and FX carry their own verification dates.

### Not taken up

**Story 27 — rate/amount parameter types.** No country module adopted the distinction at the time of the audit, and `updates.ts` inferred kind from magnitude (`isRate`) for all seventeen. *(Taken up for two countries on 2026-08-19; see the entry below.)*

### Story 27, taken up where the data argued for it (2026-08-19)

The story asked for parameter kinds "where a country module is being touched anyway", so what settled which countries was going looking for the guess being wrong. It is wrong in exactly two places in the shipped data, and both are the same shape: a parameter that is money in every band of a table and zero in one of them.

Germany's §32a formula is `(a·y + b)·y + c`, and `c` is €0 in the first quadratic zone and €1,015.13 in the second. Italy's employment credit is carried by `fixed` up to €28,000 and by `extra` above it, so `fixed` is €1,955 in one band and €0 in two others. In both, the gate read the same parameter as an amount in one band and a rate in the next, purely because of where it sat — and a proposal moving Germany's `zones.1.c` off zero was refused with `zones.1.c is a rate and cannot be 24.5`, which is not true of it.

`CountryModule.paramKinds` is a country's own statement of which of its numbers are rates and which are amounts, keyed by the path the gate names them at with list indices written `[]` — because which band a number sits in cannot decide what kind of number it is. Germany and Italy declare; the other fifteen do not, and the magnitude heuristic still answers for them, which is what the spec's fallback clause asked for.

Three things worth recording:

- **A declaration is all-or-nothing, and a test holds it to that.** A country that declares must account for every number in every year of its parameters, including its prior-year tables. A partial declaration would fall back to the guess for whatever it omitted, and silently — the failure mode the story exists to remove.
- **The refusals were the thing that was wrong, more than the decisions.** No proposal against today's data changes verdict as a result of this: what changes is that the guardrail naming a refusal is now telling the truth about what the parameter is. For a gate whose whole output is a reason a maintainer reads, that is the point rather than a consolation.
- **An amount coming off zero now has its own rule.** It used to be caught by being mislabelled a rate and failing the rate bound. Called an amount, it has no size to move relative to, so the movement guardrail refuses it outright and says why: switching a parameter on for the first time is a rule change, which is a person's to write. The old comment claimed this protection as a happy side effect of the heuristic; it is now stated.

What the update gate's bounds checks still are for fifteen countries: heuristic. Nothing here makes a country declare, and the spec's ban on a codebase-wide retrofit stands — the next country to declare should be one whose data gives a reason, or one being opened up for another purpose anyway.

### What has moved since

- **The safety net grew.** The spec counted 631 tests across 13 suites; there were 759 across 22 files at the audit, and 878 across 26 files now, including the two seams spec 001 was still missing.
- **`convex-test` is now a dependency, and the transitions it was declined for are tested.** The spec put a backend harness out of scope, "revisit only if those transitions grow policy". The harness arrived anyway for a different mutation (the freshness job, spec 002 story 43), which dropped the cost of revisiting to writing the file — so `convex/updates.test.ts` now covers `propose`/`approve`/`revert`, whose contracts are unchanged. It re-litigates no guardrail: `updates.test.ts` in the pure layer settles what the gate *decides*, and this one is about what happens around the verdict — which row is written, what is kept so a write can be undone, what a refusal leaves behind, and which standing a rule may hold on each side of a person's approval. A gate that judged perfectly and patched the wrong rule would pass every test in the other file, which is what the four lookup mutations were run to prove.
- **The re-verification pass this spec deferred has run.** Further Notes predicted "the verified count lands at 6 of 54 until a re-verification pass runs". It is now 12 of 54: the six employee rules against official calculators, the six self-employed rules against independent statute derivations. See spec 001's Delivery Record for why those two are not the same standard of evidence.

### Story 6, finished later the same day

The audit above found story 6 met for two datasets out of three: cost of living and FX carried their own dates, but every rule took a single `VERIFIED_AT` constant, so the twelve rules checked on 2026-08-18 displayed 2026-08-17 and the data-health page's "oldest verification" reported the seed run — the exact thing the story was written against. A verification pass was unrecordable.

It is now closed. `RuleSeed.verifiedAt` is optional and `buildSeedDocuments` reads `r.verifiedAt ?? data.defaultVerifiedAt`, so a rule states the day it was checked and an unchecked one falls back. The twelve verified rules stated 2026-08-18 when this was written; the six self-employed ones moved to 2026-08-19 with the countersignature recorded in spec 001, which is the mechanism working. The constant is renamed `RULES_TRANSCRIBED_AT`, since what it dates is the transcription of a table, not anyone's check of it — the `*_VERIFIED_AT` suffix now means "checked on" everywhere it appears.

Two things surfaced in the doing:

- **The instrument, not just the data.** Dating the rules honestly changes nothing on the page story 6 names unless the page stops averaging drafts into it. "Oldest verification" is now taken from the rules that claim verification; a draft's date is the day its table was transcribed, and a draft can never go stale, so including it described seeding rather than checking however the seeds were dated.
- **Derived history inherited a check it never had.** `priorYear` spreads a country's current rule to build the prior year, which carried the source rule's new date onto a reconstruction nobody has run a calculator against. It now drops the date along with the status, and a test pins it.
