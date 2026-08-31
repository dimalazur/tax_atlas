# Spec 004: Coverage Completion & Data Vintage

Status: ready-for-agent
Date: 2026-08-30
Builds on: [Spec 003 — Architecture Deepening](003-architecture-deepening.md)

## Problem Statement

With the EU-27 complete (plus Iceland), TaxAtlas can rank twenty-eight countries — but a user seriously weighing a move now hits four different walls, each of which undermines the product's central promise of a trustworthy comparison:

- The purchasing-power ranking — the product's core output — is silently built on **two vintages of price data**. The eleven newest countries carry genuine Eurostat 2024 price levels; the seventeen older rows no longer match the 2024 table the dataset itself cites (Poland 60.4 against Eurostat's 72.2, Estonia 84.0 against 100.0, Iceland 143.0 against 161.7). A ranking that adjusts Warsaw by a price level three updates stale is not merely imprecise: it is wrong in a direction the user cannot see.
- The three destinations this audience most often compares *against* the EU — the **United Kingdom, Switzerland, and Norway** — are missing entirely. A contractor weighing Amsterdam against London or Zurich gets no answer at all, which for many users makes the whole comparison moot.
- Half the dataset is marked draft. Of 120 seeded rules, only the 58 current-year rules are verified; every **2024 reconstruction** is a `priorYear()` transcription that no one has checked against a source. The year-over-year delta — a headline feature of Spec 002 — is therefore computed from numbers the data-health page itself tells the user not to trust.
- A **single parent comparing Luxembourg** is silently computed under tax class 1 rather than class 1a, because the statutory cap on class 1a's relief could not be verified when the country landed. The overstatement is disclosed in the rule's assumptions, but disclosure is not correctness.

## Solution

Four increments, in recommended build order, each shippable independently:

1. **One price vintage** — refresh the seventeen pre-existing cost-of-living rows to the same Eurostat 2024 `prc_ppp_ind` (PLI_EU27_2020, E011) table the file already cites and the eleven new rows already follow, so every country in the ranking is adjusted by the same year's prices.
2. **The big three non-EU destinations** — United Kingdom, Switzerland, and Norway, at the same bar as the EU-27: both regimes, official sources, hand-derived fixtures, countersigned parameters, a 2024 reconstruction, price level and rents. The UK uses the region mechanism for Scotland's own rate scale; Switzerland uses it for a representative set of cantonal/communal multipliers, as Croatia does for municipal rates.
3. **The 2024 ledger, verified** — a verification pass over every `priorYear()` reconstruction: each 2024 figure checked against a primary source, its rule flipped from draft to verified with its own source URL and verification date, and the countersign suite extended to cover 2024 parameters exactly as it covers 2025's.
4. **Luxembourg class 1a** — obtain the statutory basis for class 1a's relief (the tariff formula or the official barème), model it, and route a single parent to it, replacing the disclosed class-1 overstatement with the correct computation.

## User Stories

### One price vintage

1. As a visitor ranking countries by purchasing power, I want every country's net income adjusted by the same year's price level, so that the ranking reflects real price differences rather than differences in when each row was transcribed.
2. As a visitor comparing Poland against Lithuania, I want both price levels drawn from the same Eurostat table, so that two neighbouring economies are not made to look further apart than they are.
3. As a visitor reading the methodology, I want the cost-of-living source citation to actually match the figures shown, so that checking one number against Eurostat confirms rather than undermines my trust.
4. As the site maintainer, I want the reference year recorded once for the whole table, so that a future refresh is a single mechanical pass rather than an archaeology project.

### United Kingdom

5. As a contractor weighing Amsterdam against London, I want the UK in the comparison, so that the single most common EU-versus-UK decision this tool's audience faces is answerable at all.
6. As an employee moving to England, I want income tax with the personal allowance and its withdrawal above £100,000 modeled, so that the notorious 60% effective band shows up in my numbers rather than surprising me on a payslip.
7. As an employee moving to Scotland, I want to select Scotland and get its own bands and rates, so that the comparison reflects where in the UK I would actually live.
8. As an employee, I want Class 1 National Insurance with its primary threshold and upper-earnings limit modeled, so that my deductions match what HMRC would actually take.
9. As an employer costing a UK hire, I want employer's National Insurance included in the employer cost, so that the total cost of employment is honest.
10. As a self-employed person, I want Class 4 National Insurance and the trading profit basis modeled, so that the sole-trader regime is compared on its own terms rather than as a salary in disguise.
11. As a visitor, I want UK figures entered and shown in pounds with a stated exchange rate, so that cross-currency ranking is possible without pretending the UK uses euros.

### Switzerland

12. As a person weighing Zurich against Munich, I want Switzerland in the comparison, so that the highest-net destination in Europe is not the one the tool is silent about.
13. As a visitor, I want to pick among a representative set of cantons, so that a comparison for Zug and a comparison for Geneva do not pretend to be the same country-level number.
14. As an employee, I want federal, cantonal, and communal income tax computed from the canton I picked, so that the three layers of the Swiss system are visible rather than averaged away.
15. As an employee, I want AHV/IV/EO and ALV contributions modeled with the ALV ceiling, so that Swiss social insurance is neither omitted nor overstated.
16. As a married visitor, I want joint assessment and the married tariff applied, so that Switzerland's household taxation is modeled the way Swiss law actually assesses my family.
17. As a self-employed person, I want the AHV sliding scale for the self-employed modeled, so that a small trade's lighter contribution burden is visible.
18. As a visitor, I want Swiss figures in francs with a stated exchange rate, so that the ranking converts honestly.

### Norway

19. As a person weighing Oslo against Stockholm or Copenhagen, I want Norway alongside the two Nordic members already covered, so that the Scandinavian comparison is complete.
20. As an employee, I want the flat general income tax with the personal allowance and the bracket tax's steps modeled, so that Norway's two-part income tax comes out right at every income level.
21. As an employee, I want the national insurance contribution on personal income modeled, so that the third component of a Norwegian payslip is present.
22. As an employer, I want employer's national insurance included in employer cost, so that hiring in Norway is costed honestly.
23. As a self-employed person, I want the higher self-employed national insurance rate modeled, so that the regimes differ where Norwegian law makes them differ.
24. As a visitor, I want Norwegian figures in kroner with a stated exchange rate, so that the ranking converts honestly.

### The 2024 ledger, verified

25. As a visitor using the year-over-year delta, I want the 2024 numbers verified against primary sources, so that the delta is a fact about two tax years rather than a fact about one tax year and a guess.
26. As a visitor on the data-health page, I want the verified share of the dataset to reflect a checked 2024, so that "verified" keeps meaning what the methodology page says it means.
27. As a visitor, I want each 2024 rule to carry its own source URL and verification date, so that a 2024 figure is as checkable as a 2025 one.
28. As the site maintainer, I want any 2024 figure that verification proves wrong corrected and countersigned, so that the reconstruction's errors die in this pass rather than surviving as verified.
29. As the site maintainer, I want the countersign suite to hold 2024 parameters to the same exactness as 2025's, so that a future edit to a historical rule cannot drift unnoticed.

### Luxembourg class 1a

30. As a single parent comparing Luxembourg, I want to be assessed under tax class 1a, so that my result reflects the class Luxembourg law actually puts me in.
31. As a single parent, I want the class 1a relief modeled from the statutory tariff rather than an estimate, so that the number is right, not merely no-longer-overstated.
32. As a visitor reading the rule's assumptions, I want the class-1 disclosure replaced by an accurate description of class 1a, so that the honesty that covered the gap does not outlive the gap.

## Implementation Decisions

- **No new seams.** All four increments land through the existing country-module boundary: each new country is one module exporting a `CountryModule`, registered in the single module array from which the calculator dictionary, seed list, content lookup, and currency list are all derived. The price refresh edits the existing cost-of-living table; the 2024 verification edits existing rule seeds in place.
- **Price levels** come from Eurostat `prc_ppp_ind`, indicator PLI_EU27_2020, category E011 (household final consumption expenditure), reference year 2024 — the same call already used for the eleven newest rows. The refresh changes only the seventeen stale price levels; rent estimates are re-examined but only changed where clearly wrong.
- **The UK** is a per-person module (independent taxation) with the region mechanism carrying two entries: rUK (default) and Scotland, each with its own band table. The personal allowance and its £100,000 withdrawal live in the params; National Insurance Class 1 (employee and employer, with primary threshold and upper-earnings limit) for employees, Class 4 for the self-employed. The UK tax year mismatch (6 April–5 April) is handled as a stated assumption: the rule labelled 2025 carries the 2025/26 figures. Currency GBP, one pinned exchange rate in the shared FX table.
- **Switzerland** is a direct calculator (joint assessment of married couples) with the region mechanism carrying a small representative set of canton+capital-commune combinations (at minimum: Zurich, Zug, Geneva) — the Croatian precedent of "the statute's default plus named local decisions" extended to a country where *every* unit decides. Federal tax from the published tariff (married and unmarried), cantonal base tax from each modeled canton's own scale, multiplied by the canton and commune multipliers. AHV/IV/EO and ALV modeled with the ALV ceiling; the occupational pension (BVG) and accident insurance are excluded by stated assumption, since both vary by employer and plan. Self-employed pay AHV on the sliding scale. Church tax is not modeled (assumption: no church affiliation). Currency CHF.
- **Norway** is a per-person module, no regions (the municipal rate is uniform in effect through the county/municipal split being nationally fixed for this purpose): 22% general income tax on ordinary income after the personal allowance, the bracket tax's steps on personal income, national insurance at the employee rate for employees and the higher rate for the self-employed, employer's contribution in employer cost at the standard zone-1 rate (zone variation excluded by assumption). The standard deduction (minstefradrag) is modeled for employees. Currency NOK.
- **All three new countries** follow the established full pattern: employee and self-employed regimes, official primary sources, `verified` status with verification date, a 2024 parameter set built by transcription (not `priorYear()` guesswork where the real 2024 figures are obtainable in the same session — and verified in increment 3's pass either way), a price level from the same Eurostat table (UK, CH, NO are all in it), rents, and content (mechanism prose, bracket table, parameters) in the same voice as the existing twenty-eight.
- **The 2024 verification pass** proceeds country by country: each figure in a 2024 params object is checked against a primary source for that year; the rule's status flips draft → verified, `verifiedAt` is set, and the source URL is updated where the 2025 URL does not cover the earlier year. Where verification contradicts the reconstruction, the figure is corrected. The `priorYear()` helper continues to exist for future years; what changes is that the current 2024 output stops being its unchecked product.
- **Countersign coverage extends to 2024**: each country's check gains rows for the 2024 figures, and the covers-equals-params-keys equality holds for both years. The provenance gate's verified-rule list grows by the newly verified 2024 rules.
- **Luxembourg class 1a** is modeled from the statutory computation in the LIR (the halved-income mechanism with its cap), sourced from the law or the official barème publication — not from a secondary summary, which is what failed last time. A single parent routes to class 1a; the assumptions describing the class-1 fallback are replaced.
- **Mid-year changes** follow the ratified Bulgarian convention: a rule that holds one figure for the year carries the one in force for the last nine months of it, stated in the assumptions. This convention, applied ad hoc in Spec 003's tranche (Slovenia's long-term care, Hungary's family allowance, Luxembourg's minimum social wage), is hereby the standing rule.

## Testing Decisions

- A good test asserts external behaviour at the established seams — a household in, a net figure out — never the internals of a country's assessment function. The bar is the one the existing twenty-eight countries already meet.
- **Fixtures are hand-derived from the statute before the engine runs**, one per published-figure scenario, covering: single and married, zero and multiple children, both regimes, both years, at incomes chosen to land on each side of every threshold the country has. First-run agreement between hand and engine remains the standard of evidence.
- **Countersign** rows transcribe each published figure next to the params that claim it, with `covers` exactly equal to the params keys — now for 2024 as well as 2025.
- **Provenance** lists every verified rule; the 2024 pass roughly doubles the list.
- **Engine invariants** (non-negativity, monotonicity, currency consistency) run unchanged over the three new countries; the regions suite covers the UK's and Switzerland's region lists as it covers Croatia's and Finland's.
- **Cost-of-living tests** pin the refreshed price levels, and the content suite covers the three new countries' prose.
- Prior art for every one of these exists in the current suites; no new test file kinds are introduced.

## Out of Scope

- **Non-EU Europe beyond the big three** — Serbia, Albania, Bosnia, North Macedonia, Moldova, Ukraine, and the microstates (Andorra, Monaco, Liechtenstein, San Marino). A worthwhile future tranche, but each is a small audience and several are hard-source jurisdictions; they should not delay the three destinations users actually ask for.
- **Swiss wealth tax, BVG occupational pensions, and accident insurance** — excluded by stated assumption; the first is not an income levy, the latter two vary by employer and plan.
- **UK student loan repayments, the High Income Child Benefit Charge, and Welsh/Northern Irish rate divergence** — the last is currently nil in practice; the first two are personal-history-dependent in a way the household model does not capture.
- **Norwegian employer-contribution zones** below zone 1 — a regional subsidy scheme, not a tax the employee sees.
- **New product features** — marginal-rate charts beyond what country pages have, a relocation diff view, more regions for existing countries. Data correctness and coverage come first.
- **Changes to the automated write path** (Spec 002 increment 15) — the gate is untouched by this spec.

## Further Notes

- Recommended order is as listed: the price refresh is an hour and repairs the core ranking's integrity; the three countries are the largest user-visible win; the 2024 pass is the grind that converts the dataset's other half from reconstruction to fact; Luxembourg closes the one disclosed correctness gap.
- The price refresh changes previously verified numbers. That is the point — they are verified against a table they no longer match — but the diff should say so plainly, and the cost-of-living verification date should move with it.
- Switzerland is the tranche's heavyweight: three tax layers, two tariffs, per-canton scales, and joint assessment make it the largest single module yet. If the tranche needs splitting, Switzerland is the natural cleave line — UK and Norway ship first.
- The 2024 pass will surface reconstruction errors; that is its purpose. Each correction is its own countersigned fact, not a silent edit.
