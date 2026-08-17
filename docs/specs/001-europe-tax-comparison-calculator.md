# Spec 001 — Europe Tax Comparison Calculator

Status: `ready-for-agent`
Date: 2026-08-17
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
- All 12 seeded rules currently carry `status: draft`. The next milestone after this spec is the verification pass: check each country against its official calculator, add the corresponding fixtures, and flip statuses to `verified`.
