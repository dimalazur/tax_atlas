# Spec 001 — Europe Tax Comparison Calculator

Status: `delivered` (see [Delivery Record](#delivery-record))
Date: 2026-08-17
Delivered: 2026-08-18
Origin: grilling session + competitor research ([tax-calculator-landscape.md](../research/tax-calculator-landscape.md))

## Problem Statement

People considering working from a different European country — expats, digital nomads, remote employees, freelancers — cannot easily answer the question "how much would I actually keep of my income in country X vs country Y?" Existing tools are either authoritative but non-computational (PwC, EY, OECD reference material), single-country calculators with no comparison and no disclosed sources, or small indie tools with limited trust. No product combines multi-country side-by-side comparison, household and self-employment modeling, and transparent provenance (which official source, verified when).

## Solution

TaxAtlas: a comparison-first web calculator. The user enters their situation once — gross income, employment type, marital status (with spouse income), children — and sees all supported countries ranked by net take-home pay, each expandable into a full breakdown (income tax, every social contribution line, effective and marginal rates, total employer cost). Every number is traceable: each country's rules carry a tax year, a link to the official source, a "last verified" date, and a verification status displayed in the UI. Data freshness is protected structurally: verification metadata is mandatory in the schema, a scheduled job automatically flags aging rules, and updates land as data changes (human-approved), not code deployments.

Launch scope: Germany, France, Spain, Portugal, Netherlands, Poland.

## User Stories

1. As a relocating employee, I want to enter my gross annual income once and see all supported countries ranked by net take-home pay, so that I can immediately see where I would keep the most.
2. As a user, I want each country card to show net income per year and per month, so that I can relate results to salary negotiations and monthly budgets.
3. As a user, I want to see each country's effective tax rate at a glance, so that I can compare tax burdens independently of the income figure.
4. As a user, I want to expand a country card into a full breakdown — income tax and each social contribution by name — so that I understand where the money goes.
5. As a user, I want to see my marginal rate per country, so that I know how a raise would be taxed.
6. As a relocating employee, I want to see the total employer cost per country, so that I can negotiate compensation knowing what I really cost.
7. As a freelancer, I want to switch the calculation to self-employed, so that results reflect my actual regime instead of employee payroll rules.
8. As a freelancer, I want the assumed self-employment regime named on the result (e.g. micro-entrepreneur, autónomo, linear 19%), so that I know which of my country options was modeled.
9. As a married user, I want to enter my spouse's income and see household-level results, so that joint-taxation mechanisms (splitting, quotient familial) are reflected.
10. As a parent, I want to set my number of children, so that child allowances and credits are included per country.
11. As a user earning in a non-euro currency, I want to enter my income in that currency and see results converted, so that I can compare countries in one unit.
12. As a user comparing Poland, I want results shown in both EUR and PLN, so that I can check figures against local sources.
13. As a skeptical user, I want every country result to link to the official source and show the tax year and last-verified date, so that I can trust — and check — the numbers.
14. As a skeptical user, I want unverified or aging rules visibly badged (draft / needs re-verification), so that I am never misled by stale data.
15. As a user, I want each country's modeling assumptions listed on its result, so that I know what was and wasn't included in my number.
16. As a user, I want a methodology page describing what is modeled, what isn't, and every rule's source, so that I can judge the tool's limits before relying on it.
17. As a user, I want results to update instantly as I change inputs, so that I can explore scenarios fluidly.
18. As a user, I want a clear "not tax advice" disclaimer, so that I understand the results are estimates for orientation.
19. As the maintainer, I want tax rules stored as data with mandatory provenance fields, so that a rule without a source or verification date cannot exist.
20. As the maintainer, I want rate updates to be data changes rather than deployments, so that corrections go live immediately.
21. As the maintainer, I want a scheduled job to flag rules whose verification is older than six months, so that staleness is detected without anyone remembering to check.
22. As the maintainer, I want re-verification to be a human-approved step (optionally AI-assisted), so that no unreviewed data ever reaches users.
23. As the maintainer, I want the calculation engine to be a pure function of (rules, input), so that it can be tested against official calculators' known results.
24. As a future API consumer, I want the ruleset to be a clean, versioned dataset, so that it can later be exposed as a product in its own right.

## Implementation Decisions

- **Comparison-first product**: the home page is the comparison; all supported countries are always shown (no country picker while the list is small). Per-country SEO pages are a later phase reusing the same engine.
- **Countries**: Germany, France, Spain, Portugal, Netherlands, Poland. Chosen for expat relevance, diversity of tax mechanisms, and future special-regime potential.
- **Both employment types at launch**: employee and self-employed, with one representative simplified regime per country for self-employed (Freiberufler, micro-entrepreneur BNC, autónomo, regime simplificado, zelfstandigenaftrek, podatek liniowy 19%). The regime name is displayed with every result.
- **Household modeling at launch**: marital status (single / married with spouse income) and children (0–5+), engaging each country's real mechanism: German splitting, French quotient familial, Spanish mínimos and joint reduction, Portuguese quociente conjugal, Dutch individual taxation, Polish joint filing. Everything else (age rules, disability, church tax, special expat regimes) is explicitly out of v1 and listed as unmodeled on the methodology page.
- **Rules as data, logic as code**: country-specific calculation *logic* lives in a pure TypeScript engine (one calculator per country behind a common interface); the *parameters* (brackets, rates, ceilings, allowances, quota tables) live in the database with mandatory provenance fields — tax year, source name and URL, verifiedAt date, status (draft / verified / stale), and a list of assumption strings.
- **Backend is Convex**: rules, countries, and exchange rates are tables; the client fetches the full ruleset through one reactive query and computes results client-side with the engine, giving live recomputation on input changes.
- **Three-layer freshness system**: (1) provenance displayed on every result; (2) a monthly scheduled job flips `verified` rules older than 6 months to `stale`; (3) re-verification is a human-approved data update (AI-assisted drafting allowed), never automatic scraping.
- **Currency**: all comparison amounts normalized to EUR; input accepted in EUR or PLN; non-euro countries additionally show local-currency figures. Exchange rates are stored data with their own provenance.
- **Results UX**: ranked expandable cards sorted by net take-home, with a plain CSS gross→net bar; no charting library.
- **UI stack**: shadcn/ui components on Tailwind, Next.js App Router.
- **Deployment**: local anonymous Convex during development; switching to Convex cloud + hosting is a deliberate later step and changes nothing structural.
- **Seeded data starts as `draft`**: initial parameters come from research knowledge and are displayed as unverified until each country is checked against its official source and flipped to `verified`.

## Testing Decisions

- Good tests assert **external behavior only**: given a ruleset and a household input, the money numbers that come out — never intermediate variables or implementation structure.
- **Primary seam — the pure calculation engine** (`calculate(rule, input)` and the marginal-rate helper): fixture-based tests feeding the exact seeded parameter objects plus a household input, asserting net income, income tax, and contribution totals against expected values taken from each country's official calculator (BMF Lohnrechner, impots.gouv.fr simulator, Agencia Tributaria, Portal das Finanças, Belastingdienst, podatki.gov.pl). Tolerances allowed (rounding, minor simplifications), with per-country fixtures for: single employee at several income levels, married single-earner household, household with children, and the self-employed regime. Property-style sanity checks: net is monotonically non-decreasing in gross; net never exceeds gross; contributions non-negative.
- **Secondary seam — the freshness mutation**: through Convex's function-testing harness (`convex-test`): a verified rule older than six months becomes stale; newer rules and draft rules are untouched.
- **Third seam — UI end-to-end (Playwright)**: against the real dev stack: entering an income shows all six ranked country cards; switching to self-employed changes regime labels and reorders results; selecting married reveals the spouse field and changes results; expanding a card shows breakdown lines and the provenance link; the methodology page lists every rule with source and status; draft rules show the unverified badge.
- No mocking of the engine or database in e2e tests; no unit tests for UI components or the trivial query/seed plumbing.
- Prior art: none — this project has no tests yet; these are the founding patterns.

## Out of Scope

- Special expat/nomad regimes (Beckham Law, NHR/IFICI, 30% ruling, impatriate regimes) — the highest-value v2 direction per research, but not v1.
- Countries beyond the six; regional variation within countries (Spanish autonomous communities, Swiss-style cantons); church taxes.
- Tax residency modeling, day counting, treaties; the calculator assumes full-year residency in each country.
- Capital, rental, and foreign income; wealth taxes; VAT/consumption taxes.
- Deductions beyond standard allowances (mortgage, pension contributions, donations).
- Cost-of-living integration; accounts and saved scenarios; per-country SEO pages; public API for the dataset; automatic scraping of tax authority sites.
- Production deployment (Convex cloud, hosting, domain).

## Further Notes

- The competitive moat identified in research is **trust**: provenance-first UX plus a hand-verified, versioned dataset. Nothing in this spec should trade that away for coverage breadth.
- The engine/params split means adding a country is: one calculator function + one parameter document + fixtures; adding a special regime later is a new rule row with its own regime name, params, and provenance.
- The verification pass this spec named as its next milestone is done: all 12 launch rules carry `status: verified`, each backed by a fixture. See the Delivery Record below for how the two employment types were verified differently.

## Delivery Record

*Added 2026-08-18. What actually shipped against this spec, and where later specs have moved the ground under it.*

### The verification pass

The closing note above asked for each country to be checked against its official calculator and flipped to `verified`. All 12 launch rules — Germany, France, Spain, Portugal, Netherlands and Poland, employee and self-employed, tax year 2025 — now carry that status, and `provenance.test.ts` pins the roster so a rule cannot wear the badge without a fixture behind it.

The two employment types did not get the same treatment, and the difference is worth stating rather than leaving for someone to discover. The employee regimes were checked against the official calculators this spec names. The self-employed regimes have no comparable national calculator, so each was verified by deriving the tax independently from the statute and comparing against the engine — which catches a wrong step order but not a wrong published rate. The derivation was calibrated first: at €60k single it reproduces the official employee nets within €6 for ES/PT/NL/PL, drifting €256 (DE) and €216 (FR) exactly where those rules declare their approximations. A maintainer countersigning the six self-employed rules against primary sources would be worth more than repeating the derivation.

### The countersignature

*Added 2026-08-19.* The paragraph above asked for it, so here it is: every parameter the six self-employed regimes read has been checked against the document that publishes it, and the check is written down in `countersign.test.ts` — the figure, the document and the article inside it, and a link to where the authority publishes it. Twenty parameters across the six countries. It is a different check from the fixtures, and the difference is the point: a fixture pins one net per country, so two errors that cancel pass it, and it never says where a rate came from. A countersignature pins each published number on its own.

Spain was wrong, in two ways that a net-level fixture could not see.

**The RETA quota table was part of the wrong year.** The top and bottom tramos matched 2025 and everything between them did not — the middle of the table had been carried over from an earlier one — and the MEI, which the self-employed pay in full, was missing from every quota in it. The table now stores what the Orden de cotización actually publishes: the *base mínima* per tramo, with the quota derived at 31.40% (28.30 comunes + 1.30 profesionales + 0.90 cese + 0.10 formación + 0.80 MEI). At €60,000 the year's quota moves from €5,040 to €6,526.29.

**The two flat 7% reductions were one parameter.** They are not the same rule. Art. 308 LGSS deducts 7% when working out which tramo a person falls in, and that is still 7%. Art. 30 of the IRPF regulation deducts *gastos de difícil justificación* from the taxable base, and that is 5% — the 7% there was for 2023 alone. They now have their own names and their own rates, and the case at €76,000, where the two disagree about which tramo applies, is pinned as a fixture.

Together those move Spain's self-employed net at €60,000 down €937, from €40,718 to €39,781. The 2024 table was rebuilt from the 2024 Orden in the same change and stays `draft`, as every reconstructed prior year does.

The other five held. Germany 20.7% up to €66,150 — 14.6% (§241 SGB V) plus the 2.5% average Zusatzbeitrag plus 3.6% care (PBAV 2025) — with the ceiling from §2(2) of the 2025 Rechengrößen-Verordnung. France 24.6% from 1 January 2025, which is the rate the décret sets, on a 34% abatement with its €305 floor from art. 102 ter CGI. Portugal's 0.75 coefficient and 14.98% (21.4% of a relevant income that is 70% of turnover). The Netherlands' €2,470, 12.7%, and 5.26% up to €75,864. Poland's 19%, the 21,287.52 zł of ZUS a declared base of 5,203.80 zł produces, 4.9% health deductible up to the 12,900 zł the Minister announced for 2025.

Two things the check turned up that were true but unsaid, now assumptions on the rules: Germany charges a member's own fund's supplement rather than the statutory average this uses, and applies a minimum assessment base at low income; France's 24.6% is the régime-général rate for unregulated liberal activities, and a CIPAV profession contributes at its own.

What this still is not: a third-party run. No national calculator answers a freelancer's net the way the BMF or URSSAF ones answer an employee's, so these six remain a hand derivation plus a parameter-level check against the statute. That is stronger than it was and weaker than the employee side, and the six rules carry `verified` on that basis, re-dated 2026-08-19.

### The three testing seams

All three are built.

- **Primary — the pure engine**: `src/lib/tax/fixtures.test.ts`, 38 tests across the household shapes this spec lists, plus the property checks in `engine.test.ts`. Fixture tolerances are tight enough to pin the rounding rules; a €1 error in the German splitting table fails exactly one fixture.
- **Secondary — the freshness mutation**: `convex/freshness.test.ts` through `convex-test`, with the staleness *policy* separated into `provenance.test.ts` where the clock is a parameter. The exact 180-day boundary is only pinnable there; the mutation reads the wall clock, so its tests bracket the window at 179 and 181 days.
- **Third — UI end-to-end**: `e2e/`, Playwright against the real dev stack, run with `npm run test:e2e`. It covers each clause of the third-seam bullet above. The suite only reads, so it cannot seed the backend it needs; `e2e/global-setup.ts` checks the backend is up and seeded and says how to fix it when it isn't.

### Superseded by later specs

Read this spec's scope statements against specs 002 and 003 before treating anything here as current.

- **Launch scope of six countries** — spec 002 extended coverage to seventeen. The six remain the anchor for the verified roster and the e2e assertions.
- **Story 22's "no unreviewed data ever reaches users"** — spec 002 deliberately reversed the *consequence* while keeping the *rule*. Automation may now write parameters through a gate, and what it writes is live and badged `unreviewed`; it can never award itself `verified`. Human approval remains the only trusted write path, and per spec 002's story 101 it stays a command-line action rather than an in-browser one — an in-browser review interface and the admin authentication it would need are explicitly out of scope there.
- **Several out-of-scope items** — expat regimes, cost of living, saved comparisons and per-country pages were all reversed by spec 002, which marks each reversal in its own decision list.
