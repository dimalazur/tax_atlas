# Spec 002: Depth & Trust Expansion

Status: ready-for-agent
Date: 2026-08-17
Builds on: [Spec 001 — Europe Tax Comparison Calculator](001-europe-tax-comparison-calculator.md)

## Problem Statement

TaxAtlas today answers one question well: "ranked by net take-home, how do six European countries treat my household?" But a user who is seriously planning a move or a hire immediately hits walls:

- They cannot drill into *why* a country ranks where it does — there is no per-country page with the bracket table, the step-by-step computation, or that country's own salary curve.
- The freshness system (provenance, staleness cron, verification statuses) exists but is invisible; a user has no way to judge how trustworthy the dataset is right now.
- The single biggest real-world lever for the people comparing exactly these countries — expat/special tax regimes (Beckham law, IFICI, 30% ruling, ryczałt) — is not modeled at all, so the tool's rankings can be wrong by five figures for its core audience.
- Comparing two specific countries means visually scanning a six-card list; there is no focused side-by-side view to share with a partner or an employer.
- Net income is compared in nominal euros, ignoring that prices in Lisbon and Amsterdam differ by ~30%.
- Employers and contractors negotiating total compensation cannot invert the question ("what does a €60k-gross hire cost, or what gross buys a given net?").
- Coverage stops at six countries; Italy, Austria, Czechia, and Romania are the most-requested gaps.
- The agreed test seams from Spec 001 are only partially built: the engine is well covered, but the freshness mutation and the UI have no automated tests.

## Solution

Increments, in recommended build order, each shippable independently:

1. **Data health page** — a page that makes the freshness system visible: counts of verified/draft/stale rules, per-rule verification age, oldest verification date, and the staleness policy.
2. **Per-country detail pages** — one page per country with the full mechanism explanation, bracket/parameter tables, a step-by-step breakdown for the visitor's inputs, an effective-vs-marginal rate curve, an employee-vs-self-employed sweep, and the provenance block.
3. **Expat/special regimes** — optional per-country regimes (Spain: Beckham law; Portugal: IFICI; Netherlands: 30% ruling; Poland: ryczałt ewidencjonowany for common IT rates) selectable in the comparison and reflected in rankings.
4. **Two-country compare view** — a focused side-by-side page for any country pair, with deltas highlighted and both sweep curves on one chart.
5. **Cost-of-living adjustment** — an optional toggle that reindexes net take-home by a published price-level index so purchasing power, not nominal euros, drives the ranking.
6. **Employer-cost / reverse view** — a mode that ranks countries by total employer cost for a given gross, and a gross-for-net solver ("what gross yields €X net here?").
7. **More countries** — Italy, Austria, Czechia, Romania, following the established engine + verification pattern.
8. **Test hardening** — the two agreed-but-unbuilt seams from Spec 001: convex-test coverage for the freshness mutation and a Playwright e2e suite for the core UI flows.
9. **Historical tax years** — prior-year rule sets (starting with 2024) selectable across the app, with a year-over-year net delta wherever two consecutive years exist. *(Added 2026-08-18, reversing the original out-of-scope decision.)*
10. **Regional variation** — where a country's tax genuinely varies by region or by an opt-in local levy (Spanish autonomous-community IRPF scales, German church tax), the visitor can pick that region instead of living with a national average, with the default choice reproducing today's verified national numbers exactly. *(Added 2026-08-18, reversing the original out-of-scope decision.)*
11. **Regime eligibility checking** — the visitor answers a few short questions about their situation once, and each special regime says whether they actually qualify for it, why not, or what is still unanswered — instead of leaving them to read the conditions and adjudicate themselves. *(Added 2026-08-18, reversing the original out-of-scope decision.)*
12. **Housing costs** — beyond the single price-level index, the visitor can subtract a rent estimate for the dwelling they actually intend to rent, in the capital or at the national average, so the comparison reflects what is left after the largest bill of a move. *(Added 2026-08-18, reversing the original out-of-scope decision.)*
13. **Saved comparisons** — the visitor can name and keep the scenarios they have built, server-side, under an account that asks for no email, no password and no name, so that a week of comparing is not held together by pasted links and browser tabs. *(Added 2026-08-18, reversing the original out-of-scope decision.)*
14. **Countries beyond the four named additions** — coverage extends past the ten of increments 1–7 to the rest of the shortlist this audience actually builds, chosen for diversity of tax model rather than by popularity alone: credit-based systems (Ireland), high-wedge continental systems with local surcharges (Belgium), Nordic municipal-plus-state systems (Sweden, Denmark), and the flat-tax systems that draw contractors (Bulgaria, Estonia). *(Added 2026-08-18, reversing the original out-of-scope decision.)*
15. **A second, automated write path for tax parameters** — machine-published numbers may reach the live dataset without waiting for a person, but only through a gate that refuses anything it cannot check, lands the result visibly marked as nobody's work, keeps the number it displaced, and can never award itself the verified badge. Human re-verification stops being the *only* write path and becomes the *only trusted* one. *(Added 2026-08-18, reversing the original out-of-scope decision.)*
16. **Iceland** — the next tranche the sixteen-country boundary invited, taken one country at a time: a Nordic system whose income tax is a single flat municipal rate plus a banded state rate, settled by a personal credit that a spouse can inherit, in a currency where an ordinary salary runs to eight figures. *(Added 2026-08-18.)*

## User Stories

### Data health page

1. As a visitor deciding whether to trust the numbers, I want to see how many tax rules are verified, draft, or stale, so that I can judge the dataset's current quality at a glance.
2. As a visitor, I want to see when each rule was last verified against its official source, so that I know how old the data behind my result is.
3. As a visitor, I want to see the staleness policy (rules older than 180 days get flagged monthly), so that I understand the site's maintenance discipline rather than taking freshness on faith.
4. As a returning user, I want stale or draft rules to be visibly called out on the health page, so that I know which countries to double-check before acting on the numbers.
5. As the site maintainer, I want the health page to surface the oldest verification date first, so that I know what to re-verify next.

### Per-country detail pages

6. As a person considering a specific country, I want a dedicated page for it, so that I can study that country's system without the noise of five others.
7. As a visitor on a country page, I want to see the actual tax bracket table and contribution parameters, so that I can sanity-check the calculator against sources I know.
8. As a visitor, I want a step-by-step breakdown of how my own inputs turn into my net figure (taxable base → tax before credits → credits → contributions → net), so that I understand the mechanism, not just the output.
9. As a visitor, I want an effective-vs-marginal rate curve across the salary range, so that I can see where the painful thresholds are.
10. As a freelancer, I want the country page to show employee and self-employed curves together, so that I can see at which income level the regimes diverge.
11. As a visitor, I want the country page to explain that country's household mechanisms (splitting, quotient familial, mínimos, credits) in plain language, so that I know why marriage or children change my result.
12. As a person searching the web for "Germany net salary calculator", I want the country page to work as a landing page with the calculator inputs available on it, so that I get an answer without first learning the comparison UI.
13. As a visitor, I want each country page to carry the same provenance block (source, verification date, assumptions) as the methodology page, so that trust information is present where I actually read results.
14. As a user, I want to navigate from a country card in the comparison to that country's detail page, so that drill-down is one click.

### Expat / special regimes

15. As a foreign hire moving to Spain, I want a Beckham-law option, so that I can see my actual ~24% flat-rate outcome instead of the general scale.
16. As a professional moving to Portugal, I want an IFICI (NHR successor) option, so that the 20% flat rate on eligible employment income is reflected in my comparison.
17. As an expat hired into the Netherlands, I want a 30%-ruling option, so that the tax-free allowance is reflected in my net.
18. As an IT contractor in Poland, I want a ryczałt option at the common 12% (and 8.5%) rates, so that the comparison reflects how IT contracting is actually taxed there.
19. As a user comparing countries, I want to toggle each regime on or off per country, so that I can compare "general regime everywhere" against "best regime I qualify for".
20. As a user, I want regime eligibility conditions and time limits (e.g. 6 years Beckham, 10 years IFICI, 5 years 30% ruling) stated next to the toggle, so that I don't assume a benefit I cannot get.
21. As a user, I want a card computed under a special regime to be visibly badged, so that a screenshot of my comparison cannot silently mix regimes.
22. As a user, I want regime rules to carry the same provenance and verification status as general rules, so that special-regime numbers are held to the same trust standard.

### Two-country compare view

23. As a person who has shortlisted two countries, I want a side-by-side page for exactly that pair, so that the decision view matches my actual decision.
24. As a user of the pair view, I want the net difference (annual and monthly) stated as a headline, so that the bottom line is unmissable.
25. As a user, I want each breakdown line (income tax, each contribution, employer cost) aligned row-by-row across the two columns, so that I can see where the difference comes from.
26. As a user, I want both countries' sweep curves on one chart with the crossover point visible, so that I can see at what income the ranking flips.
27. As a user, I want the pair view to have a shareable URL including my inputs, so that I can send the exact comparison to my partner or employer.
28. As a user, I want to swap either side of the pair from a selector on the page, so that trying a different pair doesn't mean starting over.

### Cost-of-living adjustment

29. As a person weighing salary against local prices, I want a toggle to adjust net income by a price-level index, so that the ranking reflects purchasing power.
30. As a user, I want the ranking to visibly re-sort when the adjustment is on, so that the effect of prices is obvious.
31. As a user, I want to see both the nominal and the adjusted figure on each card while the toggle is on, so that I can quote either number.
32. As a skeptical user, I want the index source (Eurostat comparative price levels), reference year, and each country's index value disclosed, so that the adjustment is auditable like everything else.
33. As a user, I want the adjustment state included in shareable URLs, so that a shared link reproduces what I saw.

### Employer-cost / reverse view

34. As a founder hiring across Europe, I want to rank countries by total employer cost for a given gross salary, so that I can budget hiring.
35. As a founder, I want the wedge (employer cost vs employee net) visible per country, so that I can see how much of my spend the employee actually keeps.
36. As a job negotiator, I want a gross-for-net solver ("what gross gives me €3,000 net/month here?"), so that I can name the right number in an offer discussion.
37. As a contractor, I want to compare my all-in invoice amount as self-employed against an equivalent employment package, so that I can price my rate correctly.
38. As a user, I want the view mode (employee net / employer cost / gross-for-net) to be an explicit switch with the active perspective named on screen, so that no one misreads which number is which.

### More countries

39. As a user considering Italy, Austria, Czechia, or Romania, I want those countries in the comparison, so that my realistic option set is covered.
40. As a user, I want new countries to launch only with the same verification pass (official sources, fixture tests) as the original six, so that coverage growth never dilutes trust.
41. As a user in a non-euro country (Czechia, Romania, Poland), I want local-currency input and display handled the same way Poland already is, so that non-euro countries are first-class.
42. As a user, I want new countries to appear in every surface (comparison, sweep chart, country pages, pair view, data health), so that coverage is consistent.

### Test hardening

43. As the maintainer, I want the staleness mutation covered by convex-test (fresh rules untouched, old rules flipped to stale, drafts ignored), so that the freshness guarantee is enforced by CI rather than by memory.
44. As the maintainer, I want a Playwright suite covering the core loop (enter income → ranked cards; change household → re-rank; reload a shared URL → same state; open methodology), so that UI regressions are caught before users see them.
45. As the maintainer, I want e2e tests to run against seeded local data, so that they are deterministic and don't depend on production state.

### Historical tax years

46. As a user who filed last year, I want to switch the whole comparison to a previous tax year, so that I can check the numbers against a payslip or return I actually have.
47. As a user, I want the selected tax year included in shareable URLs, so that a shared link reproduces the same year I was looking at.
48. As a user, I want each result card and country page to state which tax year produced its numbers, so that a screenshot can never silently mix years.
49. As a user, I want a year-over-year net delta (absolute and percent) wherever both years exist for my inputs, so that I can see whether a country got better or worse for me.
50. As a skeptical user, I want prior-year rules to carry the same provenance and verification status as current ones — and to be visibly badged until verified, so that history never dilutes the trust standard.

### Regional variation

51. As a user moving to a specific Spanish city, I want to pick the autonomous community, so that my IRPF reflects the regional scale that will actually apply to me rather than a national average.
52. As a user comparing Madrid against Barcelona, I want the regional choice to change the ranking and every derived number (breakdown, rate curve, sweep), so that the whole page stays consistent with what I picked.
53. As a German taxpayer, I want to say whether I pay church tax and at which rate (8% in Bavaria and Baden-Württemberg, 9% elsewhere), so that my net reflects a levy worth several hundred euros a year.
54. As a user who has not chosen a region, I want the default to be the national/average treatment that the country's verified numbers already use, so that regional support never silently changes the headline comparison.
55. As a user, I want my regional choices carried in the shareable URL alongside the rest of my household inputs, so that a shared link reproduces exactly the comparison I was looking at.
56. As a skeptical user, I want a region whose parameters have not been individually verified to say so on the result, and I want the regions a country's model does *not* cover (the Basque and Navarrese foral systems) stated as an assumption, so that regional depth never overstates its own accuracy.

### Regime eligibility

57. As a foreign hire, I want the calculator to tell me whether I qualify for a special regime given my own situation, so that I am not left to interpret legal conditions I have never seen before.
58. As a user, I want to answer the eligibility questions once (how long I have been tax-resident there, whether I lived there before, whether my work is of the qualifying kind) and have every country's regimes judged from those same answers, so that I am not re-asked per country.
59. As a user who does not qualify, I want to be told *which* condition I fail, so that the verdict is checkable rather than a bare "no".
60. As a user who has not answered a question a regime depends on, I want that regime's verdict to say "unknown" and name the missing answer, so that a silence is never read as a yes.
61. As a user, I want to apply a regime I do not (yet) qualify for anyway — clearly marked as such — so that I can model the scenario I am negotiating towards.
62. As a skeptical user, I want the adjudication to state that it is a simplified reading of the published conditions and not a determination by the tax authority, so that nobody treats it as a ruling.

### Housing costs

63. As a person deciding between Amsterdam and Lisbon, I want to subtract a rent estimate from each country's net, so that the comparison reflects the money I would actually have left.
64. As a user, I want to choose the dwelling I am really planning to rent — a one, two, or three-bedroom flat — so that a single person and a family of four do not get the same housing assumption.
65. As a user, I want to choose between the capital and the national average, so that the comparison matches whether I am moving to the expensive city or the wider country.
66. As a user, I want the rent subtracted per country shown on the card next to the net figure, so that I can see exactly what was taken off and disagree with it.
67. As a user, I want the ranking to re-sort on income after housing, so that a country whose salary advantage is eaten by rent stops looking better than it is.
68. As a user, I want the housing choice carried in the shareable URL, so that a shared link reproduces the comparison I was looking at.
69. As a skeptical user, I want rent figures to carry their source, reference date and verification status like every other number — and to say plainly that they are market estimates for a typical flat, not quotes — so that housing depth does not overstate its own accuracy.

### Saved comparisons

70. As a person comparing over several sessions, I want to save the comparison I have built under a name I choose, so that I can come back to it without rebuilding the inputs or hunting for a pasted link.
71. As a returning visitor, I want my saved comparisons listed with enough of their inputs visible to tell them apart, so that "Berlin offer" and "Lisbon freelance" are distinguishable at a glance.
72. As a user, I want opening a saved comparison to put me back on the calculator with exactly those inputs, so that restoring is the same thing as sharing a link — one mechanism, not two.
73. As a user, I want to rename and delete saved comparisons, so that a working list stays a working list.
74. As a user, I want saving to overwrite the comparison I opened rather than silently accumulating near-duplicates, so that iterating on one scenario does not litter the list.
75. As a privacy-conscious user, I want an account that never asks for an email, a password, a name or any other identifying detail, so that comparing salaries does not mean handing over an identity.
76. As a user on a second device, I want to move my saved comparisons there by carrying a code I hold, so that the account is portable without a login I would have to remember.
77. As a user on a shared or borrowed computer, I want to detach the account from this device without deleting anything, so that leaving a machine does not mean losing my work.
78. As a user, I want to delete the account and everything stored under it in one action, so that withdrawing my data is as easy as saving it.
79. As a skeptical user, I want to be told plainly what is stored server-side, what is not, and that losing my code means losing access with no recovery path, so that I can decide what to trust the account with before I use it.

### Countries beyond the four

80. As a person whose shortlist includes Ireland, I want it in the comparison, so that the country most of my industry's job offers come from is not the one country missing.
81. As a person weighing a Brussels or Nordic offer, I want Belgium, Sweden and Denmark, so that the high-tax end of Europe is represented by real numbers rather than by reputation.
82. As a contractor considering a flat-tax country, I want Bulgaria and Estonia, so that the low-rate end is represented too and the spread I am choosing between is the real one.
83. As a user of a country whose income tax is largely municipal (Sweden, Denmark) or carries a municipal surcharge (Belgium, Italy), I want to pick the municipality or an average, so that a number that varies by several points across a country is not silently averaged away.
84. As a user in a country outside the euro, I want to enter and read figures in its own currency, so that Czech, Romanian, Swedish, Danish, Bulgarian and Hungarian salaries are first-class rather than pre-converted.
85. As a user, I want every new country to appear on every surface — comparison, sweep chart, country page, data health, methodology, cost of living — so that coverage growth is never half-applied.
86. As a skeptical user, I want a newly added country to be visibly draft until it has been verified against that country's own official calculator, so that breadth never buys itself credibility it has not earned.
87. As a user, I want a country whose prior-year table has not been transcribed yet to say so by simply not offering that year, so that history is never fabricated to fill a gap.
88. As a user, I want each new country's page to explain its own mechanism in its own vocabulary (USC and PRSI, Jahressechstel, addizionale, grundavdrag, AM-bidrag), so that I can match what I read here against what I read locally.
89. As the maintainer, I want the same sanity battery to run over every country automatically, scaled by that country's own currency, so that adding a country cannot quietly skip the invariants the original six are held to.

### Automated parameter updates

90. As a user, I want a number that an official source has already published to reach the site without waiting for a maintainer to find the time, so that I am not quoted last year's threshold for six months because one person was busy.
91. As a skeptical user, I want an automatically updated number labelled as such wherever it appears — not merely absent from the verified count — so that I can tell "a person checked this against the gazette" from "a machine copied this and nobody has looked".
92. As a skeptical user, I want an automatic update never to be able to mark itself verified, so that the verified badge keeps meaning exactly what it meant before automation existed.
93. As a user, I want to see what an automatic update actually changed — the old value, the new value, the parameter's name, the source it came from and when — so that I can judge the change rather than the machine's word for it.
94. As a maintainer, I want an automatic update to be refused outright when it changes the *shape* of a country's model rather than its numbers, so that automation can never introduce a parameter nobody wrote a calculator for.
95. As a maintainer, I want an automatic update refused when it moves a number implausibly far, so that a misparsed page or a shifted decimal point is rejected by the gate rather than published as Denmark's new top rate.
96. As a maintainer, I want an automatic update refused when it comes from anywhere but the source a person already vetted for that rule, so that automation cannot quietly reroute a country's numbers to a new site.
97. As a maintainer, I want an automatic update refused when it produces a household result that moves implausibly far, so that a change which is individually plausible but collectively absurd is caught by what the numbers *do*, not just by what they are.
98. As a maintainer, I want every refusal recorded with the reason it was refused, so that a feed that keeps failing the gate is visible instead of silently doing nothing.
99. As a maintainer, I want the value an automatic update displaced kept, so that reverting a bad update is one action rather than an archaeology exercise.
100. As a maintainer, I want the review queue — what changed, what it displaced, what was refused — on the data health page next to the counts, so that the page that reports the dataset's standing is also the page that tells me what to do about it.
101. As a maintainer, I want approving and reverting to stay maintainer actions outside the browser, so that adding an automated write path does not oblige the site to grow an admin login and a second class of user.
102. As a user, I want the methodology page to describe both write paths and their different standing plainly, so that the trust story stays a description of what the system does rather than a claim it has outgrown.
103. As a maintainer, I want at least one genuinely unattended feed running through the gate, so that the write path is demonstrated by a source that really publishes machine-readable numbers rather than asserted in prose.

### Iceland

104. As a person weighing an Icelandic offer, I want Iceland in the comparison, so that the country whose salaries look enormous in its own currency can be compared with everywhere else on the same terms.
105. As a user, I want Iceland's income tax explained the way an Icelandic payslip explains it — útsvar to the municipality, a banded state tekjuskattur on top, and a personal credit subtracted at the end — so that I can match this against a local calculator line by line.
106. As a user, I want the persónuafsláttur shown as its own step rather than folded into the tax figure, so that I can see the one number that does most of the work at ordinary salaries.
107. As a married user, I want the portion of the personal credit my spouse cannot use applied to my own bill, so that a single-earner Icelandic household is not overtaxed by a mechanism the country actually has.
108. As a user moving to Reykjavík rather than to Iceland in general, I want to pick the municipality, so that the útsvar rate is the one I will actually pay.
109. As a user, I want to enter and read Icelandic figures in krónur, so that an eight-figure salary is not silently compared as though it were euros.
110. As a user comparing on purchasing power, I want Iceland's price level counted, so that the country's high nominal net is not mistaken for a high standard of living.
111. As a skeptical user, I want Iceland to ship draft, with its own source and an assumption list naming what is not modeled — the voluntary supplementary pension and its employer match above all — so that a seventeenth country does not buy credibility the other sixteen had to earn.

## Implementation Decisions

- **Build order** is the numbered order above; each increment ships and is committed independently (small, human-style commits per established convention).
- **Data health page** is a standalone page reachable from the site footer/header and linked from the methodology page. It consumes the existing single reactive ruleset query — no new Convex functions. Status counts, per-rule ages, and the oldest-verification callout are computed client-side from `verifiedAt` fields.
- **Per-country pages** are routed by lowercase country code. They reuse the pure engine and the shared ruleset query; the visitor's household inputs are carried in the same URL-parameter scheme as the comparison page so navigation preserves state. The step-by-step breakdown is derived from the engine's existing result structure; if a country's mechanism needs intermediate values not currently exposed, the engine result gains an optional ordered list of labeled computation steps rather than a per-country UI fork.
- **Special regimes** are modeled as additional rule documents, not code branches keyed off booleans: the rules table gains an optional regime identifier (absent = general regime), and each regime rule carries its own params, provenance, status, and assumptions — so regimes flow through seeding, verification, staleness flagging, and the data health page unchanged. The engine dispatches on country + regime. Regime selection is per-country UI state, included in shareable URLs. Eligibility conditions are stored as assumption strings on the regime rule.
- **Pair view** is routed by a country-pair slug and reuses the comparison page's input state and URL scheme, plus the sweep chart component restricted to two series with a computed crossover annotation.
- **Cost-of-living adjustment** uses Eurostat comparative price level indices stored in a new small Convex table (country, index value, reference year, provenance fields), seeded like everything else and shown on the data health page. Adjustment is a display-layer division; the engine stays price-unaware.
- **Employer-cost view** is a view-mode switch on the comparison page. Employer cost already comes from the engine. Gross-for-net is a numeric solver (bisection over the monotonic net function) in the pure TS layer, not per-country closed forms.
- **New countries** follow the Spec 001 pattern exactly: pure calculator per country, params-as-data with provenance, official-source verification pass with fixture tests before status flips to verified, local currency handled via the existing exchange-rate table (CZK, RON added alongside PLN).
- **Historical tax years** reuse the existing schema: `taxYear` is already on every rule document, so history is additional rule documents, not a schema change. Rule selection everywhere goes through one year-aware helper (requested year, falling back to the latest available); the selected year joins the shared URL-parameter scheme. Prior-year rules are seeded as `draft` until they pass the same official-source verification as current rules, so the existing status badges and the data health page surface them honestly. The year-over-year delta is display-layer subtraction of two engine results; the engine stays year-unaware.
- **Regional variation** stays params-as-data: a rule's params may carry a list of region options, each with a code, a display name, an optional "default" marker, an optional note stating its verification standing, and whatever country-specific parameters the region changes (an autonomic bracket scale for Spain, a church-tax rate for Germany). The engine exposes one generic helper to enumerate a rule's regions and one to resolve a requested code (unknown or absent code falls back to the region marked default), so the UI never needs to know a country's param shape. Spain's scale splits into the real state scale plus a per-region autonomic scale combined by a shared bracket-merging helper, with the default region carrying the legally-defined supplementary scale — so the default combination reproduces the current verified aggregate exactly and existing fixtures keep passing. Germany's regions are the church-tax choice (none / 8% / 9%), applied to the computed income tax and shown as its own deduction step. Countries with no regional variation expose no regions and gain no UI. Region choices are per-country UI state carried in the shared URL scheme as one compact parameter; non-default regions surface their note in the result's assumptions.
- **Regime eligibility** is data on the regime rule, not code: alongside the human-readable condition strings, each regime rule carries an ordered list of structured checks (required employment type, a limit on tax years already resident, a bar on having been resident in the recent past, a minimum qualifying salary, and self-declared qualifying activity). The visitor's answers form one small profile carried in the shared URL scheme and shared across all countries. A pure engine function adjudicates profile against checks and returns one verdict per regime — eligible, ineligible, or unknown — plus a per-condition breakdown naming which check produced the verdict. Any failed check makes the verdict ineligible; any unanswered check makes it unknown; silence is never eligibility. The verdict is advisory: selecting a regime is never blocked by it, and every verdict carries the disclaimer that it is a simplified reading of published conditions, not a determination by a tax authority.
- **Housing costs** extend the same cost-of-living table rather than adding a second one: a country's row carries, alongside its price level, a small rent table of monthly estimates by dwelling size and by capital-versus-national-average, with its own source and verification status. The comparison math stays in the pure TS layer next to the engine (price adjustment and rent subtraction as separate, individually testable functions) while the engine itself stays price- and rent-unaware. Housing is opt-in: with no dwelling chosen the ranking is unchanged. When both the price adjustment and housing are on, rent is subtracted first and the remainder restated in EU-average prices, with a stated caveat that the price index itself already includes housing, so the two overlap.
- **Countries beyond the four** follow the Spec 001 pattern with no new machinery: one pure calculator per country, params-as-data with provenance, seeded `draft` until an official-calculator verification pass. Three pieces of plumbing generalize rather than grow a special case per country: exchange rates become seeded data covering every non-euro currency (the euro conversion in the UI reads the table instead of naming one pair), the input currency selector is derived from the seeded countries, and the engine's sanity battery scales its test incomes by each country's own rate so a country cannot join without meeting the same invariants. Local variation that is genuinely part of the income tax — Italian regional and municipal surcharges, Belgian municipal surcharge, Swedish and Danish municipal rates, Danish church tax — is expressed as region options on the rule, the mechanism already built for Spanish communities and German church tax, with the default region carrying a stated national average. A new country ships with the current tax year only; its prior-year table arrives when someone transcribes and verifies it, and until then the year selector simply falls back to the year that exists, which each card already states.
- **Saved comparisons are saved URLs.** A saved comparison stores the same query string the address bar already carries, so there is exactly one serialization of household inputs in the system and restoring a comparison is navigating to it. The parse/serialize pair moves out of the input hook into the pure TS layer, where it also becomes the validator: anything read back from the database is re-parsed and re-serialized before use, so a stored value can only ever produce parameters the calculator itself would have written.
- **Keyless accounts.** An account is a random 256-bit key generated in the browser and kept in that browser's local storage; the server stores only its SHA-256 hash and never sees the key. Every read and write presents the hash, and an account row is created on first save. There is no email, no password, no session, no profile, and therefore no login screen, no password reset, and nothing to leak that identifies a person. Portability is the key itself: shown once on request, it can be carried to another device to attach the same account. The cost of this design is stated in the UI rather than engineered around — a lost key is unrecoverable, and anyone holding the key holds the account. Saved data is capped per account (a bounded number of comparisons, bounded name and query lengths) so an unauthenticated write path cannot be used as free unbounded storage.
- **Iceland** adds no machinery, which is the point of taking the next tranche one country at a time: a pure calculator, params-as-data with provenance, seeded `draft`, its municipalities expressed as region options, its króna added to the seeded rate table the ECB feed already refreshes. Two things are worth stating because they are where the model could be wrong rather than merely approximate. The municipal útsvar is flat across the whole base while the state tekjuskattur is banded, so the combined rate a payslip shows is reconstructed rather than stored — the region option moves only the municipal component and the bands stay national. And the persónuafsláttur is a credit against computed tax with a floor of zero, of which a married person's unused remainder transfers to their spouse; that transfer is the one household mechanism Iceland has, and without it a single-earner couple would be overtaxed, so it is modeled and tested rather than left to an assumption string.
- **Automated updates are a second write path, not a second standard.** Automation writes through one gate — a pure function in the TS layer that takes the rule as it stands and a proposed replacement and returns either an accepted change list or a refusal naming the guardrail that stopped it. Nothing writes around the gate. Five guardrails, in the order a failure is most likely: the proposal's parameter object must have exactly the shape of the current one (same keys, same types, same array lengths at every depth) so automation can move numbers but never introduce, remove or restructure a parameter; every number must stay inside its kind's bounds (a rate in [0,1], an amount non-negative, bracket ceilings ascending); every changed number must stay within a bounded move from the value it replaces, absolute for rates and relative for amounts; the proposal's source URL must share a host with the source a person already vetted for that rule; and the rule must still produce a plausible household result, checked by running the engine on a fixed reference household before and after and bounding how far net may move. A proposal for a tax year the rule does not cover is a new rule document for a person to write, not an edit, and is refused.
- **Automation lands as `unreviewed`, a fourth status alongside draft/verified/stale.** It sits below verified and above nothing: the number is live and used by the calculator, and every surface that shows provenance says it was written by a machine, when, from where, and that no person has checked it. `unreviewed` is never reachable by a human edit and `verified` is never reachable by an automated one; the staleness cron ignores it, because an unreviewed rule's age is not the fact worth reporting about it. The displaced document is kept as a revision alongside the change list and the refusals, so reverting is restoring the previous revision and a feed that keeps failing the gate is visible rather than silent.
- **Review stays outside the browser.** Approving an automated update (promoting it to verified with today's date) and reverting one are maintainer mutations run from the command line, exactly as seeding already is. The site surfaces the queue — what changed, against what, and what was refused — on the data health page, and states the commands. This is deliberate: the alternative is an admin login, a second class of user, and an authorization surface, which is a large price for a two-person review queue.
- **One real feed proves the path.** The dataset's one number with a genuinely official machine-readable publication is the exchange rate, so the ECB daily reference feed runs through the same gate on a schedule: fetched by a Convex action, parsed by a pure function tested against a captured sample, bounded by a movement guardrail, written with the same provenance discipline and marked with the time automation last touched it. Per-authority fetchers for tax parameters themselves are each their own work — a tax authority's bracket table is an HTML page, not a feed, and a parser for one is worth nothing to the next — so what ships here is the gate they must all come through, not fifteen scrapers.
- **Persistence is opt-in and explicit.** Nothing is written server-side until the visitor presses save; the calculator continues to work, and continues to carry state in the URL, for a visitor who never touches the feature. Seeding never clears account tables — user data is not seed data.

## Testing Decisions

Good tests assert external behavior at the highest existing seam, never implementation details. The three seams agreed in Spec 001 remain the only seams; nothing new is introduced:

- **Engine seam (vitest, primary)** — extended for: each special regime (sanity + at least one official fixture per regime), each new country (same sanity/property battery + official fixture as the existing six), the gross-for-net solver (round-trips: net(solve(target)) ≈ target across countries and incomes), computation-step output (steps sum/compose to the final net), year-aware rule selection (exact year honored, missing year falls back to latest; every historical rule passes the same step invariants as current rules), regional variation (bracket merging is equivalent to taxing on each scale separately; the default region reproduces the region-unaware result; a named region moves net in the documented direction; region notes reach the result), and regime eligibility (a profile meeting every check is eligible; one failed check is ineligible and names that check; one unanswered check is unknown rather than eligible; a regime with no checks needs no profile). Prior art: the existing engine sanity tests and official-calculator fixture tests.
- **Convex seam (convex-test)** — the staleness mutation: rules verified recently stay verified, rules older than the threshold flip to stale, draft rules are untouched. Seeding invariants: every rule (including regimes) carries provenance; price-index rows carry provenance.
- **UI seam (Playwright)** — the core loop against seeded local data: income entry → ranked cards; household change → re-rank; shared-URL reload → identical state; regime toggle → badge and re-rank; pair view → headline delta present; cost-of-living toggle → re-sort with both figures shown; data health page → counts match seeded statuses. Screenshot-free, assertion-based (roles/text), deterministic.

- **Currency seam (vitest, part of the pure TS layer)** — the seeded exchange-rate table: every non-euro country has a rate, converting to euros and back is the identity, and the euro itself needs no rate. The engine sanity battery consumes the same table, so a country added without one fails a test rather than silently comparing thousands of forint against thousands of euro.
- **Household-snapshot seam (vitest, part of the pure TS layer)** — the URL parse/serialize pair that saved comparisons reuse: every input round-trips through query string and back unchanged; defaults are omitted from the query rather than written out; an out-of-range or malformed value falls back to its default instead of propagating; unknown parameters are dropped, so re-serializing a stored query yields only parameters the calculator writes itself; two queries describing the same household compare equal regardless of parameter order.
- **Rule-update seam (vitest, part of the pure TS layer)** — the gate every automated write comes through, which is where this increment's risk lives: an unchanged proposal is accepted and reports no changes; a changed number is accepted and named with its old and new value; a proposal that adds, drops, retypes or resizes anything in the parameter shape is refused; a rate outside [0,1], a negative amount and descending bracket ceilings are each refused; a move beyond the bound is refused while one just inside it is accepted; a source on a different host is refused; a proposal whose numbers are individually plausible but which moves the reference household's net implausibly far is refused; a proposal for another tax year is refused as a new document rather than an edit; and every refusal names the guardrail that produced it. Prior art: the eligibility adjudication tests, which are the same shape — data in, verdict plus reasons out. The ECB feed parser is tested the same way against a captured sample: the rates it publishes are read, a missing or non-numeric rate is dropped rather than defaulted, and a payload that is not the feed yields nothing rather than garbage.
- **Cost-of-living seam (vitest, part of the pure TS layer)** — price adjustment and rent subtraction: adjusting by an index of 100 is the identity; a cheaper country's adjusted net rises relative to a dearer one; choosing no dwelling leaves net untouched; a larger dwelling and the capital never cost less than a smaller one and the national average; a country missing rent data is reported as missing rather than treated as free.

Client-side display math (currency conversion, per-rule age) stays untested at unit level where it is trivially exercised by the Playwright assertions above.

## Out of Scope

- Tax years before 2024 (history starts one year back; deeper history only with a verification pass per year).
- Wealth, capital-gains, inheritance, property, or corporate taxes — labor income only.
- Regional systems that are not a scale or a rate on top of the national model: the Basque and Navarrese foral regimes, and Italian regional/municipal surcharges until Italy itself ships in increment 7. Regional depth stops at communities/levies expressible as region parameters on an existing rule; anything needing its own calculator waits for its own increment.
- Regional variation in anything other than the income-tax scale and church tax — regionally raised personal minimums, regional deductions and credits, and region-specific social-security treatment stay national and are stated as assumptions.
- Eligibility conditions that cannot be settled by a short questionnaire — nationality and visa status, the employer's own registration or approval obligations, prior-application deadlines, and any authority discretion. The adjudication covers the conditions expressible as the structured checks above and says so.
- Any claim that an eligibility verdict is binding: it is a simplified reading of published conditions, never a substitute for the tax authority's own determination.
- Cost-of-living detail beyond the price-level index and the rent table: utilities, transport, childcare, healthcare and tax-adjacent local charges stay out, as do purchase prices, mortgages and city-level granularity below capital-versus-national-average.
- Any claim that a rent figure is an offer or a quote: rents are market estimates for a typical flat, carrying their own source and status.
- Identified accounts: email, password, or social login, and everything that follows from them — account recovery, email verification, password reset, sessions, profiles. An account is a key its holder keeps or loses.
- Server-side persistence of anything the visitor did not explicitly save: no automatic history, no last-session restore, no analytics or retention of entered incomes.
- Sharing a saved comparison *as a server object* — no per-comparison share links, no collaborators, no permissions. A comparison is shared by sending its URL, exactly as before; an account key is for its holder's own devices and is never a sharing mechanism.
- Cross-device sync of unsaved state, and any conflict resolution beyond last-write-wins on a named comparison.
- Countries whose personal income tax is not expressible as a scale plus contributions plus optional region parameters on one national model: Switzerland above all, where the federal/cantonal/communal stack is a calculator of its own shape rather than a region option, and the micro-states. Coverage stops at the seventeen named; each further country is its own increment, not an open invitation.
- Iceland's voluntary supplementary pension (the extra 2–4% with its employer match), which most employees take and which changes take-home materially, and the personal credit's carry-forward across months within a year: both stated as assumptions rather than modeled, because the first is a choice the visitor makes and the second only matters for irregular monthly income.
- Prior tax years for any country added after the original six, until that country's own historical table is transcribed and verified — breadth first, then depth, never both on credit.
- Automated promotion to `verified`, and automated writes to anything other than a rule's numbers: a machine may move a parameter inside a shape a person approved, and may not create a rule, retire one, change a country's model, add a tax year, or award a badge.
- Per-authority fetchers and parsers for tax-authority pages: this increment ships the gate and one real feed, not a scraper per country. A scraper is its own increment, and lands its output as a proposal like everything else.
- An in-browser review interface, and the admin authentication it would require: approving and reverting are command-line maintainer actions, and the site's only account remains the keyless one, which confers nothing but its own saved comparisons.
- Automated detection that an official source page has *changed* (hashing each rule's source URL to spot a republished bracket table): genuinely automatable and genuinely useful, but it is a freshness signal rather than a parameter update, and belongs to the freshness system it would extend.
- Rolling an automated update back automatically when it later looks wrong: revert is a maintainer action, because deciding a published number was wrong is exactly the judgement automation is not trusted with here.

## Further Notes

- The three-layer freshness system is the product's differentiator; increments 1 and 3 are what make it visible and load-bearing respectively. Regime data especially tends to churn (IFICI is new, the 30% ruling was recently cut) — the provenance discipline matters most there.
- The four regimes chosen are the highest-impact ones for the site's core audience (mobile professionals and IT contractors comparing exactly these countries). Others (Italy's impatriati, if Italy ships in increment 7) should be added under the same regime-as-rule model.
- Pair-view URLs and country-page URLs are deliberately human-readable — they double as the SEO surface.
- No external issue tracker exists for this repo; this document in-repo is the tracker entry, mirroring Spec 001.

## Delivery Record

*Started 2026-08-19, from an audit of the code against each increment. Increments 1–3 and 5–16 had already shipped by the time this record was opened; what follows is what the audit found and what has been done since.*

### Where the increments stood at the audit

Built and in the product: the data health page (with the automated-update review queue), the country pages, the four special regimes, cost-of-living and housing, all seventeen countries, both test seams, historical years, regional variation, eligibility checking, saved comparisons, the automated write path with its gate and the ECB feed, and Iceland.

Not built: **increment 4** (this entry) and **increment 6**, the employer-cost/reverse view — no view-mode switch and no gross-for-net solver exists, though the engine already computes employer cost and displays it as a line. *(Both have since shipped; see the entries below.)*

Partial: the UI seam, and the verification pass. The Playwright suite covered about half of what Testing Decisions asks of it — the shared-URL reload named in story 44 itself, the regime toggle, the cost-of-living toggle and the data health counts were all unbuilt. *(Since closed; see the entry below.)*

The verification pass. Twelve of fifty-four rules are `verified` — the six launch countries, employees and self-employed. Eleven countries and all four special regimes are still `draft`, as are every prior-year reconstruction. That is what increment 7's "breadth first, then depth, never both on credit" asks for, so the badges are honest; the debt is real and stands.

### Increment 4 — two-country compare view (2026-08-19)

`/compare/de-vs-fr` — an ordered pair slug, prerendered for all 272 pairs, because the URL is the SEO surface and "France vs Germany" is searched for as often as its reverse. The page reuses the shared household form and URL scheme, so arriving from the comparison page keeps the whole household and leaving for either country page keeps it too.

Everything numeric is `pairModel.ts`, beside `countryModel.ts` and tested the same way. It calls the ranking with a two-country ruleset, so each side is computed by exactly the code that computed its card — a pair view that disagreed with the ranking it came from would be worse than no pair view.

Two decisions are worth recording:

- **Contribution lines pair up only where their names do.** A German pension line and a French CSG are not the same thing, and setting them opposite each other would invent an equivalence the data does not have. Lines match by name; an unmatched line prints — on the other side, and a `Total contributions` subtotal carries the comparison that *is* meaningful. Each side's own arithmetic still reconciles: gross less tax less contributions is net, which a test asserts for all 272 pairs.
- **A crossing is where the lead changes hands, not where the curves touch.** `crossings` interpolates between the two samples bracketing each sign change of the gap; a touch that leaves the leader where it was is not reported. The test asserts the claim the page makes — that the country ahead just before a crossing is behind just after — by reading the drawn lines at ±€1 either side.
- **The curves carry the adjustments the headline does.** Drawn on nominal net while the sentence above them compares purchasing power, the chart contradicted itself: with the price adjustment on, 52 of the 272 pairs printed "X leads across the whole range" above a plot where the other country's line was higher, because "where the ranking flips" was the flip of a ranking the page was not reporting. The model now restates each curve exactly as the ranking restates each card — rent off, then divided by the price level — and a test pins the leader against the drawn lines for every pair.

Two things generalized rather than being copied. `sweepHouseholdFor` builds what a sweep holds fixed, so the comparison chart and the pair view cannot draw different lines from the same inputs. `AdjustmentControls` is the price and rent switches themselves, which the pair view needs because it now compares on the figure they choose — previously it sent the visitor back to the comparison page to set the terms of its own headline. `MiniLineChart` gained an optional `markers` prop, which is what draws the crossing on the plot.

The table's own shape was wrong on first draft, in a way the vitest reconciliation did not catch because it summed the model rather than reading the column: each contribution printed `− €X` *and* the total below them printed `− €X`, so a reader adding up the column subtracted contributions twice. The subtotal now comes first and its lines are itemised beneath it, unsigned — and the Playwright test adds up the rendered column rather than the model, which is where that class of defect lives.

Story 44's shared-URL-reload assertion, listed under Testing Decisions and previously covered only at the snapshot seam, is now covered end-to-end for this page: `e2e/pair.e2e.ts` reloads a shared comparison and asserts it comes back identical.

### Increment 6 — employer-cost / reverse view (2026-08-19)

One switch, three questions of the same countries and the same household: what the worker keeps, what the payer spends, and what gross a wanted net costs. The perspective in force is named on screen in a sentence rather than implied by a heading, because the whole risk of this increment is a reader taking one figure for another.

`grossForNet` in `solve.ts` is the reverse direction: bisection over the engine, in the country's own currency, because seventeen tax systems compose into a function with no closed form. Its precondition was already paid for — the engine's sanity battery asserts net rises with gross in every country — and the round trip the spec asked for is tested against every seeded rule at four incomes. It returns null rather than a number that does not work: for a target of nothing, for a household already netting more than it asked, and for a country whose net stops climbing, which none does but a 100% top rate would.

Three decisions worth recording:

- **The gross-for-net view recomputes the whole card at the gross it found.** Everything on it — tax, contributions, employer cost, effective rate, the breakdown — describes the household at that gross rather than at the one last typed. A card whose headline came from the solver and whose body came from somewhere else would be the pair view's first bug again.
- **The figure a view ranks on carries its own name.** `RankedCountry.headline` is `{ amount, caption }`, decided in the ranking beside the sort, and every view sorts on `headline.amount`. A card cannot label one number and print another, and the order cannot be taken on a figure the page does not show.
- **A payer's cost is an employer's total cost, or a sole trader's invoice.** A client owes nothing on top of an invoice, so for a contractor the two are the same number — which makes the cost *ranking* degenerate for the self-employed, and the page says so outright instead of presenting seventeen identical figures as a league table.

The review found story 37 — the contractor pricing a rate against an employment package — unserved: the figures were commensurable but never on screen together, and flipping the employment radio compares a €60,000 invoice against a hire costing €72,570. It is served now by `otherWay`: in the gross-for-net view each country also solves the *other* employment type for the same net, so the card states what the same take-home costs both ways. Holding the net equal is what makes the two routes comparable at all.

Two things the review caught and this increment fixed rather than shipped:

- The price and rent switches are hidden outside the take-home view, but they were still deciding the cost view's tie-break through `comparedEUR` — state a visitor could neither see nor change. The tie-break is on nominal net now, so the hidden parameter decides nothing.
- A link out of the reverse views briefly rewrote the household's income and currency into euro, which left a non-euro household's spouse income reinterpreted. It now only states the view, and rewrites nothing.

One honesty note carried rather than engineered away: the engine costs a *household*, so with two earners the employer-cost figure is what both employers spend together. The view says so when there is a second income, rather than presenting it as the cost of one hire.

### Test hardening — the half of the UI seam that was never built (2026-08-19)

Testing Decisions names six things the Playwright suite should hold: income entry, household change, shared-URL reload, the regime toggle, the cost-of-living toggle, and the data health counts. Two were built at launch — the first two. The other four are built now, in `e2e/adjustments.e2e.ts` and `e2e/health.e2e.ts` plus one test each in `comparison.e2e.ts` and `provenance.e2e.ts`.

What each new test is for, since a test that cannot fail is worse than none:

- **A shared URL** is set up through the form, then opened cold in a second tab, and both the cards and the form controls are compared against the tab that built it. The query string is asserted as a set rather than a string — that defaults are omitted and that order does not matter is the snapshot seam's business, and repeating it here would only break on a reordering.
- **A regime** is chosen on the card it belongs to, and the assertions are that exactly one card is badged, that every other country's number and label are untouched, that the *order* moved with the number, and that choosing the general regime again returns the comparison to what it was — a toggle that cannot be untoggled is a decision the visitor cannot take back.
- **The price and rent adjustments** are held to the figures they print: each card's nominal net must still be the number the unadjusted ranking showed, the index printed on the card must be the one that moved it (below 100 buys more, above 100 less), and the rent subtraction must be the one the card displays. Reading both figures off the same card would prove nothing, so the nominal is anchored to the ranking taken before the switch was touched.
- **The data health counts** are checked against the database rather than against the page. Two of the four are honestly weak: the seed holds no stale and no unreviewed rule, because a rule goes stale by ageing and unreviewed by an automated write, and seeding does neither. What stops a miscounted status hiding behind a zero is that the four printed figures must still add up to every rule there is.
- **The methodology page** is now reached by clicking the header link rather than by navigating to it: every test in the suite went straight to `/methodology`, so a broken link would have been invisible.

Every one of these was checked by mutation before being trusted — the regime choice cut off from the ranking, the price adjustment dropped, the headline detached from the rent, the restore made lossy, the health table truncated and its sort reversed. Each mutation failed the test that claims to catch it, and each was restored and diffed back to its original.

The card also stopped computing its own headline figure and now prints `RankedCountry.headline` — the same copy of that decision existed in two places, which is precisely what the increment-6 note said must not happen.

### Every card now says which year it is (2026-08-19)

Building the tests turned up a live defect behind the third of these gaps. Only the six launch countries have a 2024 table, so a comparison for 2024 is answered by six countries' 2024 rules and eleven countries' 2025 ones. The fallback is right — story 87 asks for exactly that, and a prior year nobody has transcribed is never fabricated — but it was silent: the year appeared only in the provenance line inside an expanded card, so the ranking read as one year and a screenshot of it claimed numbers the dataset does not have. That is story 48 unkept.

`RankedCountry.missingYear` is the year the visitor asked for where the country had no rules for it, and null where the rule is for the year asked or no year was asked; every card states the year that produced its numbers and, where that is a fallback, says so. It sits on the card's own detail line rather than in a fourth badge: at 375px a badge cannot wrap its text and overran the headline figure.

### What is still open, and why it is not code

Two items in this section of the audit stay open, and neither is work this session could honestly do:

- ~~**The verification pass.**~~ *(Done 2026-08-28. Every 2025 rule is now `verified` except Italy's two, which its own audit deliberately left draft. Sixteen countries and the four special regimes were audited between 2026-08-19 and 2026-08-28; each has its own entry below. The prior-year rules stay draft, as reconstructed years do.)*
- ~~**Prior years beyond the original six.**~~ *(Done 2026-08-27; see the entry below. All seventeen countries now answer for 2024, and no ranking falls back.)*

### The database and the build had no way to disagree out loud (2026-08-27)

Every audit so far has ended the same way: edit the country module, forget to re-seed, open the page, and read a TypeError naming whichever property the calculator reached for first. Czechia's `selfEmployed` group did it twice. The message names a symptom — `Cannot read properties of undefined (reading 'expenseRate')` — and says nothing about the actual fault, which is that parameters live in the database while the calculators that read them live in the build, and nothing between the two ever compared them.

The quiet half is worse. A mismatch only throws when the calculator happens to reach through the missing part. A parameter the build has dropped, or one it has added and never seeded, is read by nobody: the arithmetic completes and returns a figure computed from a parameter set the calculator was not written for. On a page whose whole claim is provenance, that is the failure with no symptom at all — and during an audit it is the one that matters, because the page would be checked against a published source while showing a number the build no longer computes.

So the comparison now happens in one place, before anything is computed:

- The structural walker the update gate already used to hold a proposal against the approved parameters was doing three-quarters of this job for one caller. It moves to `paramShape.ts` and answers all three questions separately — numbers moved, structure departed, words rewritten — because each caller wants a different two of them. The gate keeps its own reading of the answer: it may move numbers and nothing else.
- A stored rule is held against the country module that owns it, matched on identity and falling back to another year where the build no longer carries that one, since one calculator reads every year of a country's parameters and they therefore share a shape.
- The ranking and the country page both refuse an unreadable rule *before* computing rather than catching what it throws, so the deterministic case and the silent one are treated alike. The country page had no containment at all — a throw inside its `useMemo` took the whole page down — and now names the stale parameter in a card where the figures would have been.
- The data-health page asks the question of every stored row, not only the ones a standard household reaches, and separately reports rules whose stored *numbers* differ from the build's with no automated update to account for the difference. That is the silent case, made visible, with the re-seed command next to it.

What this does not do is validate a parameter object against a type; there is no runtime type to validate against, and the compiler already covers the definition site (story 10). It compares two copies of the same thing and reports where they parted. That is enough, because a stale seed is the only way they can part.

Verified by putting both faults into the build against the live database: a renamed parameter group (the Czech `selfEmployed` case, exactly) turned a white screen into a card naming `soleTrader is missing`, and the home page listed Czechia among the countries it could not place instead of dropping it; an added parameter and a changed number, neither of which throws, appeared on data-health as unreadable and drifted rows respectively.

### Eleven countries got the year before (2026-08-27)

Six countries had a 2024 table and eleven did not, so a ranking for 2024 was answered by a mixture: six countries' 2024 rules and eleven countries' 2025 ones, each card saying which. Saying so was the right fallback — history is never inferred to fill a gap — but a mixture is not a comparison, and the one thing a year selector is for is comparing a year.

All eleven were transcribed from that country's own published tables: Austria, Belgium, Bulgaria, Czechia, Denmark, Estonia, Ireland, Iceland, Italy, Romania and Sweden, employee and self-employed alike. Seventeen countries now answer for 2024 and the fallback no longer fires for it.

The seam was the test, not the data. `years.test.ts` had a hard-coded list of six country codes; making it read `countries` instead turned one edit into thirty-three failures, one per missing thing, and the reference gross now converts through the seeded exchange rates rather than a hand-written multiplier for Poland. Two of its assertions had to change on the way:

- The old check that a country's two years compute *different* nets is not true of every country. Romania's employee arithmetic — 10% tax, 25% CAS, 10% CASS — did not move at all between the two years; only the minimum wage that the self-employed thresholds hang off did. What actually guards against a copied table is that the two parameter objects are not equal, so that is what it now asserts.
- Nor could it require the two years to have the same *shape*. The Netherlands genuinely went from two box-1 brackets to three. A year-over-year shape change is a fact about the tax code, not a fault; it is only within a year, between the database and the build, that a shape difference means something is broken.

**What the reconstruction could not do, it says on the rule.** `priorYear` now takes per-rule notes, because a caveat only the author knows is not a caveat. Ireland's PRSI rose 0.1 points on 1 October 2024 and a rule holding one rate for the year cannot split it, so the rule says which rate it carries and why. Denmark's, Italy's and Belgium's local surcharges were carried over rather than transcribed, and say so. Sweden's says that only the national average municipal rate was re-transcribed.

**Two defects in the current year surfaced while sourcing the prior one**, which is the audit value of doing this at all:

- Bulgaria's maximum insurable income was stored as BGN 3,750 — the figure for the whole of 2024, and for the first quarter of 2025 only. It rose to BGN 4,130 on 1 April 2025. Corrected to the rate in force, with the mid-year change noted on the rule. This is also what made Bulgaria the last country to pass: its 2024 and 2025 tables were identical because the 2025 one held 2024's number.
- Belgium's 2025 parameters are a mixture of income years. The brackets and the tax-free allowance are income-year 2025; the child allowances are the income-2024 (aanslagjaar 2025) indexed amounts, and the marital-quotient cap of €12,150 is two years stale against the €13,460 that year actually carries. Left for the Belgian audit rather than half-fixed here, but the 2024 table is written from the correct aanslagjaar 2025 column throughout.

### A label may not quote a figure that moves (2026-08-27)

The first 2024 page to render caught a third defect, of a kind no parameter check could: Estonia's rule was labelled `Töötaja (22% tulumaks)`, and that label headed a 2024 page whose own rate table, three inches below, said 20%. The label is a second copy of a number the parameters already hold, and it stopped being true the year the number moved.

Prose beneath can carry a year — the mechanism text now reads "22% from 2025, and 20% before that" — but a title has no room to, so a rule's `regimeName` may quote only a figure that holds in every year that rule exists. `content.test.ts` enforces exactly that: it reads the percentages out of each label and requires every one the rule's own parameters carry to be carried by its other years too. Restoring the old Estonian label fails it with the reason in the message.

Two more statements were quietly wrong on a 2024 page for the same reason and were made year-agnostic: Austria's naming the €2,074 monthly threshold that was €1,951 in 2024, and Iceland's putting útsvar "around 14.7%" when 2024's weighted average was 14.93%.

### Italy was missing a credit, found by going to read the source (2026-08-19)

Starting the countersignature on Italy turned up a gap before a single parameter was checked. The 2025 budget law added an *ulteriore detrazione* on top of the art. 13 one: a flat €1,000 for employees whose reddito complessivo is over €20,000 and not over €32,000, then `1,000 × (40,000 − R) / 8,000` until it has run out at €40,000. The calculator modeled the art. 13 credit and nothing else, so an Italian employee on €30,000 was shown a round thousand euro too little, and one on €36,000 about €914 too little.

The rule's own assumption list said the detrazione was "modeled on its published formula" and named the *bonuses* as the unmodeled part. That was true when it was written and stopped being true when a second detrazione arrived — a reminder that an assumption ages like a parameter does, and that neither the freshness cron nor a net-level fixture can notice.

It is modeled now, as `furtherCredit` on the Italian parameters rather than as another piece of the art. 13 table, because it is a second credit and not an amendment to the first. Both are detrazioni dall'imposta lorda, so between them they can take the tax to nothing and no further, and each reports on its own line what it actually took off. Three fixtures pin it — the flat band, the taper, and an income past both credits — which makes Italy the first country outside the launch six with hand-derived arithmetic in `fixtures.test.ts`.

What stays unmodeled, and now says so: the *somma* paid through payroll to employees under €20,000, at 7.1%, 5.3% or 4.8% of employment income. It is a payroll payment rather than a credit assessed on the return, and putting it through a tax engine would misstate what it is.

### And a ceiling on the Italian freelancer's contribution (2026-08-19)

Going after the Gestione separata rate to countersign it turned up the second Italian gap in the same reading. INPS circolare 27 of 30 January 2025 gives the rate — 26.07% for a professional not covered by another mandatory scheme, being 25.00 IVS plus 0.72 plus 0.35 ISCRO, which is what was seeded — and then, four sections later, the massimale: for 2025, €120,607.00, above which no contribution is due at all.

The model charged 26.07% of everything. An Italian freelancer on €150,000 was shown €7,663 more in contributions than they owe. The contribution is capped now, and a fixture pins the case above the ceiling, where the contribution has gone flat and the income above it carries IRPEF and the surcharges alone.

The employee side has its own version of this — an extra percentage point above the first pensionable band, and the same massimale for anyone first insured from 1996 — and neither is modeled. That is now what the rule's assumptions say, rather than the flatter claim of "no assessment ceiling" they made before. It was not modeled here because the employee circolare could not be reached to countersign it, and a parameter that cannot be sourced does not go in on the strength of a document about a different scheme.

### The Italian regional surcharge is a scale, not a rate (2026-08-19)

Third finding in the same country, and the one that was wrong for every Italian user rather than a band of them. `ITRegion.regionalRate` was one number per region. The addizionale regionale is not one number: every region publishes a four-band scale, and the Dipartimento delle Finanze publishes all of them.

All three modeled regions were wrong, and not in the same direction, which is why no single sanity check would have caught it:

- **Lombardy** carried 1.23%, the bottom band. Its scale runs 1.23 / 1.58 / 1.72 / 1.73, so a €60,000 employee was undercharged €176.
- **Lazio** carried 3.33%, the top band. Its scale starts at 1.73% to €15,000, so the same employee was overcharged €240.
- **Campania** carried 3.33% too, against a published 1.73 / 2.96 / 3.20 / 3.33 — overcharged €317.

Lazio also charges 1.73% flat on the whole of an income at or under €28,000 rather than reading its own scale, which is worth €208 at the threshold and is modeled as `flatBelow` rather than folded into the bands, because it is a different rule and not a different rate. Regions store the four published bands even where three of them carry the same rate, for the reason Spain taught: a table that has been rewritten to be tidy cannot be compared against the one the authority prints.

The "National average" default is now labelled as what it is. No region charges 1.73% flat, so it is a stand-in for a visitor who has not chosen, not a published figure, and it says so on the card and in the assumptions.

Still not modeled, and stated: the comunale exemption thresholds, and regional detrazioni like the €60 Lazio gives between €28,001 and €30,000.

### Naples charges 1%, and three comuni let low incomes off entirely (2026-08-19)

The Dipartimento delle Finanze publishes every comune's addizionale as a spreadsheet, which settled the last of Italy's regional parameters and turned up the fourth defect. Naples was seeded at 0.8% and charges 1%; Rome's 0.9% and Milan's 0.8% were right.

The same table publishes each comune's *soglia di esenzione*, which the model did not have at all: €14,000 in Rome, €23,000 in Milan, €12,000 in Naples. It is a cliff and not an allowance — at or under the threshold the addizionale comunale is not due, and a euro over it the whole income is charged — so it is modeled as one. A Milanese on €25,000 gross has a taxable €22,702.50 and now pays no comunale, which is €182 a year.

Both are fixture-pinned, and the mutation for the cliff was to make it an allowance, because that is the plausible way to get this wrong.

### Italy stays draft, and that is the pass working (2026-08-19)

Four defects found and fixed, and the badge does not move. Two of Italy's parameters could not be traced to a document that publishes them:

- **`employeeSocialRate`, 9.19%.** The INPS table that could be reached gives the FPLD worker's share as 8.84%; the 9.19% commonly quoted is that plus components whose applicability depends on the employer, and no 2025 INPS circular stating it as *the* employee rate was reachable. The seeded figure may well be right. It is not countersigned.
- **`employerRate`, "≈30%".** This one may never be countersignable, because it is not a published figure at all — an Italian employer's total depends on sector, headcount and CIGS liability, and the model carries a round number standing in for a range. What a countersignature can do here is say so, which is a different claim from the one the parameter currently makes.

So Italy's numbers are much better and its evidence is still incomplete, and `draft` is the honest word for that. Flipping it would say a person had checked every parameter against its source, and a person has checked most of them.

This is worth stating plainly because it is the first time the pass has ended this way, and it will not be the last: the interesting output of a verification pass is not the count of rules that went green.

### The four special regimes, and one word in a Portuguese article (2026-08-28)

The regimes were modeled as rule documents rather than code branches, which is what made this the shortest part of the pass: each one replaces part of its country's computation and inherits the rest from a rule already verified. Three of the four came through with every figure intact.

- **Poland's ryczałt** was correct throughout: 12% for PKWiU 62.01/62.02, the three health tiers at 461.66 / 769.43 / 1,384.97 zł a month, the 60,000 and 300,000 zł revenue thresholds, and half the health contribution deductible from revenue. Every one is 9% of 60%, 100% or 180% of the 8,549.18 zł average wage the GUS announced for the quarter, and every one countersigned.
- **The Netherlands' 30% ruling** likewise: 30% for 2025 and 2026, the €246,000 WNT norm capping the exemption at €73,800, the €46,660 salary floor. The lower floor for someone under 30 with a master's degree — €35,468 — is now named as unmodeled rather than absent.
- **Spain's Beckham law** had the right rates and the right window, and one statement about the world that had gone out of date. Its eligibility check read "the regime is not open to the self-employed", which stopped being true on 1 January 2023: Ley 28/2022 admits entrepreneurs, highly-qualified professionals serving emerging companies, and international teleworkers. The model still computes only the employee case — but there is a difference between a model that does not cover something and a model that tells the visitor the law does not allow it, and the check now says which of the two this is.

**Portugal's IFICI was taxing the wrong base.** Art. 58.º-A EBF applies the 20% to "os rendimentos **líquidos** das categorias A e B" — the *net* income, which for a salary means after the dedução específica of art. 25.º CIRS. The rule was charging 20% of gross, and its own assumption list said so out loud: "no specific deduction". On €60,000 that is €12,000 of tax where Portugal charges €10,680 — **11% too much, on the regime whose entire purpose is to be cheaper than the alternative.** The flat rate replaces the scale, not the deduction beneath it.

**Two pieces of scaffolding had to grow to hold the regimes.** The fixture harness only ever looked up general rules, so a regime's figures could not be pinned at all; it now takes a regime. And `provenance.test.ts` listed verified rules by country, year and employment type — a key under which a regime rule is indistinguishable from the general one it sits beside. Both now carry the regime, which is the reason a regime could reach `verified` without a fixture before and cannot now.

### Iceland, and the year a number belongs to (2026-08-28)

Iceland shipped `draft` on purpose — story 111 asked for exactly that, so that a seventeenth country did not buy credibility the other sixteen had to earn. This is it earning it. Three defects, and all three are the same kind: a figure that is right for some year and is not right for this one.

**The state bands were a year adrift and the average útsvar was two.** The rule carried 16.78%, 23.28% and 31.58% for the state part with a 14.70% average útsvar. Iceland's actual 2025 figures are 16.55%, 23.05% and 31.35% with an average útsvar of 14.94% — and the state rates did not move at all between 2024 and 2025. What moved was one hundredth of a point of útsvar.

**The combined rate hid it almost perfectly.** 16.78 + 14.70 is 31.48; 16.55 + 14.94 is 31.49. The model's whole ladder was within a hundredth of a point of the truth, so no net-level check would ever have found this — the error is entirely in *which half of the rate is which*. It matters because the halves move independently and because picking Reykjavík or Fljótsdalshreppur replaces one of them: at the lowest útsvar the model was 2.5 points out on the whole base.

**What makes this checkable at all is that Skatturinn publishes the total.** 31.49%, 37.99% and 46.29% are printed; the split between tekjuskattur and útsvar is not, on any page found. But the split has to add up to the total, so **the published number nobody was checking is what checks the two numbers nobody publishes.** That reconciliation is written into the countersignature rows rather than left as arithmetic a reader would have to redo.

**And the credit was twelve times the monthly figure rather than the annual one.** 68,691 × 12 is 824,292; Skatturinn publishes 824,288. Four krónur, and worth recording only because it is the same mistake in miniature: a figure derived from a published number instead of taken from one.

One region option turned out to be real and is now named: Fljótsdalshreppur is the single municipality charging the statutory minimum útsvar of 12.44%, where the note had said "municipalities" in the plural.

Both Icelandic rules are `verified` on six fixtures and seven countersigned figures. The assumption list keeps what story 111 asked it to keep — the voluntary supplementary pension and its employer match are still named as unmodeled — and gains one it was missing: barnabætur is a transfer paid outside the income tax, which is why children change nothing on an Icelandic assessment.

### Estonia, where one word decides the answer (2026-08-28)

Every rate was right — 22%, 33%, 1.6%, 2%, 33.8%, and the €7,848 exemption tapering between €14,400 and €25,200. Three defects, and the first is the smallest edit in this whole pass.

**The taper was read off the wrong income.** The basic exemption falls away over the band by reference to *aastatulu*, and aastatulu is the income itself: the unemployment premium and the funded-pension contribution are deductions *from* it, not exclusions from it. The model was tapering on the salary after those 3.6% came out, which leaves a larger exemption than the law does. On a €20,000 salary it was granting €4,302 where Estonia grants €3,779 — €115 of tax, on the one band where Estonia has any progressivity at all. **The whole defect is which of two numbers a single word points at.**

**And the FIE's social tax base had neither bound.** It is bounded at both ends, like every other contribution this pass has looked at:

- Never less than twelve times the monthly rate — €9,840 for 2025, so €3,247.20 of social tax however small the business income. On €8,000 of income the model charged €2,640.
- Never more than ten minimum wages a month over twelve months — €106,320, so the obligation is flat at €35,085.60 from there up. On €200,000 the model charged €66,000, nearly twice what Estonia charges.

The self-employed rule had said the minimum "is not enforced" and had not mentioned the maximum at all.

**A note on the asymmetry that survives.** For a FIE the taper *is* read off income after the social tax, because the social tax is a business expense and business income is what is left after it. So the two employment types genuinely read the exemption off different figures, and the code says which and why — otherwise the next reader will make them agree and reintroduce the defect.

### Bulgaria, where the ceiling stopped only half of what it stops (2026-08-28)

Bulgaria came out of the prior-year pass with its worst defect already fixed — the maximum insurable income had been stored a year stale — so this was the shortest audit of the seven. Three defects, and all three are about the bounds rather than the rates. The rates are all correct: 10%, 13.78% for the employee, 18.92% for the employer, 27.8% for the self-insured, 25% statutory expenses, and 6,000/12,000/18,000 lv of child relief. Every one countersigned and unchanged.

- **The ceiling did not stop the employer.** The employee's contribution was capped at the maximum insurable income and the employer's 18.92% was charged on the whole salary. Both are charged on the same insurable income, so both stop at the same point. On a 60,000 lv salary the model was overstating the cost of the hire by 1,975 lv — Czechia's defect exactly, in a different alphabet.
- **The self-insured had no floor.** The rule said so — "the statutory minimum base is not enforced" — and the minimum is where most of the range this page is asked about actually sits: 1,077 lv a month, so 12,924 a year, against income after the 25% expense deduction. On 12,000 lv of revenue the model charged 2,502 lv where the law charges 3,593.
- **And the minimum moved on the same day the maximum did.** 1 April 2025 raised the ceiling from 3,750 to 4,130 and the self-insured floor from 933 to 1,077. The prior-year pass caught the first and had no reason to look for the second, because the second was not modeled at all. Both are carried at the figure in force for the last nine months, and the rule's note now names both.

The pattern across seven countries is hard to miss: **a contribution that is bounded is bounded at both ends, and models tend to carry only the end that is famous.** Czechia was missing two floors and an employer ceiling, Belgium a floor and a second rate, Romania both bounds on health, Denmark the contribution itself. The ceiling gets transcribed because it is the number the press writes about; the floor is in the budget act.

### Denmark, where the sole trader was paying no contribution at all (2026-08-28)

Seven defects, and the largest was hiding behind an assumption that said it out loud.

**The self-employed rule declared that it charged no labour market contribution.** It is stated plainly: "No labour market contribution or employment allowance is applied to business profit." That is not how Denmark works. §§4–5 of arbejdsmarkedsbidragsloven charge the 8% on *overskud af virksomhed* exactly as they charge it on salary, and §9 J of ligningsloven grants the employment allowance on the same base. On 500,000 kr of profit the model was leaving 40,000 kr of contribution uncharged and denying an allowance worth 55,600 kr — errors in opposite directions, which is the worst kind, because the net looked plausible throughout.

**Fixing it collapses the two regimes into one, and that is the answer rather than a problem.** A Danish sole trader outside the virksomhedsordning is taxed *exactly* as an employee. The two curves on the country page now sit on top of each other, and what actually separates the regimes in Denmark is the virksomhedsordning — the scheme this model does not have. Saying so is more informative than a difference invented by leaving out a contribution.

**Children did nothing here either**, which is becoming the pattern. §9 J stk. 2 gives a parent bringing children up alone an extra employment allowance — 11.5% of earned income to a ceiling of 48,300 kr, worth 12,108 kr on a 500,000 kr salary. It was missing, and so was the **job allowance** (4.5% above 224,500 kr, capped at 2,900), which the rule listed as unmodeled.

**A half-updated rate, in Belgium's exact shape.** The employment allowance's *maximum* had been moved to the 2025 figure of 55,600 and its *percentage* left at 2024's 10.65% instead of 12.30%. The pair only agree about where the allowance stops climbing, so the model reached the ceiling 60,000 kr of income later than Denmark does.

**And two mechanisms that were the wrong shape.**

- **The tax ceiling was a cap on the wrong thing.** §19 personskatteloven caps the municipal, bottom and top *rates* taken together at 52.07%, and where they exceed it the top-bracket rate is what gives way. The model capped the tax *amount* at 52.07% of the base, which can never bind once there is a personal allowance — so the parameter was inert. At the national average the three rates come to 52.078%, so the real nedslag is 0.008 points; small, but a parameter that can never fire is not a parameter.
- **A personfradrag its owner cannot use passes to their spouse**, under §5A kildeskatteloven. On a single-earner couple that is 51,600 kr of allowance arriving at the municipal and bottom rates together — 19,132 kr of tax. It was simply lost.

That last one had a bug worth recording. The transfer was implemented and did nothing, because the assessment of a spouse with no income returned early with zeros — including a zero for the allowance they had not used. **The case the mechanism exists for was the one case that took the early return.** It is fixed, and it is the argument for pricing the fixture by hand first: the married figure was wrong by exactly the transfer, which is what made it obvious.

Both Danish rules are `verified` on eight fixtures and ten countersigned figures, every mechanism mutation-tested.

### Sweden, where two approximations were hiding a mechanism (2026-08-28)

The Swedish rule declared two of its parts approximate and was honest about it: the grundavdrag "approximated by a straight taper", the jobbskatteavdrag "approximated as a proportion of earned income up to a cap". Both are written in the statute as piecewise-linear functions of the prisbasbelopp, so both could simply be transcribed — and once they were, three things fell out that the approximations had been standing in front of.

**Sweden indexes by one number.** 63 kap. 3 § and 67 kap. 7 § are written in multiples of the price base amount, so a single figure — 58,800 kr for 2025 — moves the whole system. Transcribing the five grundavdrag bands reproduces **all three** figures Skatteverket publishes for both years exactly: 24,900 low, 45,300 at the plateau and 17,300 high for 2025; 24,300, 44,200 and 16,800 for 2024. A model that agrees with three published numbers in two years off one parameter is not a coincidence.

- **The state tax was charged on the wrong base.** The skiktgräns is a figure of income *after* the grundavdrag. The model was charging 20% on income before it, which is why Skatteverket publishes a second number, the brytpunkt, for the gross salary where state tax starts: 643,100 for 2025, which is 625,800 plus 17,300 to the krona. The model now reproduces it — at exactly 643,100 of gross the taxable income is exactly the skiktgräns.
- **The jobbskatteavdrag was capped at 37,000**, a figure that corresponds to no published maximum. At the average municipal rate the statute gives 47,296.
- **And it was still being withdrawn at the top.** The avtrappning was abolished with effect from 2025. The model was taking 3% of everything above the skiktgräns back off it — and in 2024, when the withdrawal did exist, it started at 13.54 price base amounts, not at the skiktgräns as the rule assumed.

**Two stale figures and two wrong municipal rates.** The grundavdrag floor was 16,800, which is 2024's. Stockholm was stored at 29.98% against 30.60%, and Gothenburg at 33.06% against 32.60% — neither of which is a stale figure for either city, so both were simply wrong.

**The finding worth keeping is why none of this showed up in the net.** Below the skiktgräns **the grundavdrag cancels itself out entirely.** The municipal tax subtracts it, and 67 kap. 7 § subtracts it again at the same rate inside the credit, so an employee's bill comes to (arbetsinkomst − the credit's underlag) × the municipal rate whatever the allowance is. A wrong grundavdrag is invisible in the net across most of the range — which is exactly why it survived, and why it was still worth fixing: it bites on the state tax, and it bites at the ends where the credit is floored or capped. That is written next to the code, because the next person to read it will otherwise conclude the allowance is load-bearing and be wrong.

It also made one parameter untestable through the net: the first grundavdrag band cannot change an employee's outcome at all, since below 0.91 price base amounts the credit *is* the municipal tax by construction. Mutating it fails nothing. That is what the countersignature file is for, and the whole band table is now in it, read out of the statute in the order it is printed — including the arithmetic that checks itself: 0.91 + 38.74% × 2.33 is 1.813, and 1.813 + 19.9% × 4.84 is 2.776.

Both Swedish rules are `verified` on six fixtures across the curve and seven countersigned figures. One fixture pins a property rather than a number: below 0.91 price base amounts Sweden charges no income tax at all, because the credit's first band is defined as the whole of the municipal tax.

### Belgium, which was answering for two income years at once (2026-08-28)

The prior-year pass found this one and left it: Belgium's 2025 parameters were a mixture of assessment years, and half-fixing it inside a different piece of work would have been worse than writing it down. Nine defects, and the first four are all the same defect — a figure indexed for a year that is not the year the rule answers for.

**Belgium indexes almost everything, and calls the result an aanslagjaar.** Income earned in 2025 is assessed as aanslagjaar 2026, and every amount in the rule has to come from that column. Four did not:

- **The child supplements** were the aanslagjaar 2025 amounts throughout — €1,920/€4,950/€11,090 where 2026 says €1,980/€5,110/€11,440 — and the fourth, €17,960, was a transcription slip for €17,940, so it was not even right for the year it came from.
- **The marital quotient cap** was €12,150: aanslagjaar 2024, two assessment years stale against €13,460.
- **The professional expenses cap** was €5,750, one year stale against €5,930.
- **The self-employed ceiling** was a round €105,000 that belongs to no year at all — and the 2024 rule had been given the 2025 thresholds, so both years were wrong in opposite directions.

**Three mechanisms were wrong rather than merely stale.**

- **The tax-free sum was relieved at the lowest rate.** Art. 134 §3 charges it against the brackets from the bottom up, so an allowance larger than the first bracket is relieved partly at 40%. For a single person that never happens — €10,910 sits well inside the €16,320 band, which is why a flat reading looks right for years. **A lone parent with three children has an allowance of €24,330, and the model was understating their relief by €1,292.** The mechanism only misbehaves for the households it exists for.
- **Both spouses were given the children.** Art. 134 §2 puts the supplements on the spouse with the higher income and on that one alone. Granting them twice is worth €685 to a one-earner couple with two children that no Belgian couple receives.
- **A parent taxed alone gets a supplement of their own**, art. 133 1°, worth another €1,980 of allowance. It was missing entirely.

**And two at the bottom of the range**, which is where this audit keeps finding things:

- **The independent's contribution is two rates between three bounds**, not one rate to a ceiling: 20.5% to €73,447.52, 14.16% from there to €108,238.40, nothing above — and never charged on a base below €17,008.88. On €10,000 of income the model was charging €2,050 where RSVZ charges €3,487.
- **The unusable part of a child's allowance is paid out.** Art. 134 §3 converts it into a refundable credit, capped per child. On €18,000 with two children the model showed a household paying no tax; Belgium pays them €1,100.

**One number came from reading a circular rather than a table.** The indexed-amounts tables print €570 for that per-child credit. The indexation was frozen at the aanslagjaar 2025 level, so the figure that applies is €550. A table can be right about the arithmetic and wrong about the law, and there is no way to notice except by looking for the law.

Both Belgian rules are `verified` on ten hand-derived fixtures and nine countersigned parameters. Belgium does publish an official calculator, Tax-Calc, but it is behind a form this pass cannot drive, so the evidence is the FOD's own indexed-amounts table plus art. 130 and art. 134 — the standard Ireland was held to.

**The transferable part.** Belgium's stale figures were not randomly stale: they were each *one or two indexations behind*, which is what happens when a country restates every amount every year and a model is updated by hand. **A country that indexes annually needs its whole parameter set re-read from one dated document, not spot-checked** — three of the four would have survived any check that looked at brackets and rates, because the brackets and rates were right.

### The region picker was quoting rates nothing checked (2026-08-28)

Antwerp's option read "Antwerp (8%)" and Brussels' read "Brussels (7%)". Both are wrong — 7% and 6% — and neither the label nor the parameter under it was right, so the two agreed with each other all the way to the screen.

The guard written for Estonia's `regimeName` was the right idea aimed at half the target: a region's name is a title quoting a figure in exactly the same way. It now covers both, and the rule it enforces got sharper in the process. The original check was "a label may quote only a figure every year carries", which is true of a `regimeName` — `priorYear` copies the string into the next year — and false of a regional average, where each year writes its own name and answers for itself. **What actually goes stale in silence is a label carried across years unchanged**, so that is what is checked: where the other year's label is the same words, its parameters must hold the same number.

It also had a bug that made it sleep. Reading "32.41%" out of a label and dividing by 100 does not produce the float `0.3241`, so every label with more than two decimal places was silently skipped by the exact set lookup — Sweden's and Iceland's regional averages among them. Estonia's 22% happened to divide exactly, which is the only reason the original guard ever fired. Compared with a tolerance now, and mutation-tested in both halves.

### Ireland, where the flat charge is charged by the week (2026-08-28)

Revenue publishes no calculator, but it publishes something the last two countries did not: a rate chart carrying every credit and every band for both years side by side. So Ireland is countersigned parameter by parameter against its own authority, and the households are worked from the Taxes Consolidation Act. Six defects.

**Children did nothing at all.** The rule's assumptions named Child Benefit as a payment outside the tax system, which is true, and left the impression that this was the whole story. It is not: Ireland puts children in the credits.

- **The Single Person Child Carer Credit** is €1,900 and comes with €4,000 of extra standard rate band, which are two halves of one relief and worth €2,700 together to a lone parent on €60,000. Neither half was modeled.
- **The Home Carer Credit** is €1,950 to a jointly assessed couple where one of them cares for a child. Also missing, and it carries the one genuinely interesting rule in the Irish system: s.466A(6) lets a couple take this credit **or** the band their second income buys them, never both. So the couple is priced both ways and keeps the better, which is what Revenue does for them on the return. At a second income of €5,000 the credit wins by €950; by €10,000 the band has overtaken it.

**And PRSI is not the flat rate the model charged.** It is charged by the week, and the bottom of the scale is where that matters:

- **Nothing at all up to €352 a week.** On €15,000 of salary the model was charging €618.75 of PRSI that is not owed — 4% of the whole year where the law charges nothing.
- **A tapered credit over the €72 above that.** €12 a week at €352.01, withdrawn evenly to nothing at €424.
- **The employer's rate has a lower step too**, 8.9% rather than 11.15% up to €527 a week. A €20,000 hire was being costed €447 too dear.

**Two more, at the other end.** The employee and Earned Income credits are each capped at a fifth of the income they are earned on (s.472(4)), which never changes a single person's bill — below €10,000 the personal credit has already cancelled the tax — but takes €800 off a couple whose second earner is on €6,000. And the 3% USC surcharge on self-assessed income over €100,000, which the rule declared unmodeled, is now modeled: it is the only thing separating an Irish freelancer from an Irish employee, since the Earned Income Credit stands at exactly the figure the PAYE credit does.

**A rate that moved mid-year, resolved rather than noted.** PRSI rose 0.1 points on 1 October 2025, as it did on 1 October 2024 and will each October to 2028. Bulgaria's ceiling and Ireland's own 2024 rule are carried as the figure in force for the longer part of the year, with a note. Here there was a better answer available: Revenue publishes **4.125%** for the self-assessed, which is exactly nine months at 4.1% and three at 4.2%. An annual model of an evenly-paid salary wants that blend, so both the employee and the self-employed rule carry it, and the employer's side carries the same arithmetic at 11.175%. The convention was never "carry the first rate" — it is "say which figure you carry and why", and a published blend satisfies it better than a note does.

Both Irish rules are `verified`, on eleven hand-derived fixtures spanning three income levels, four household shapes and the two ends of Class S, with five parameters countersigned against the Department of Social Protection and Revenue. Every one of the mechanisms was mutation-tested.

**The transferable part, which is Austria's lesson for the third time.** Four of Ireland's six defects are in social insurance, not tax law. The Taxes Consolidation Act will not tell you that PRSI has a weekly threshold, a tapered credit, an employer step or a minimum annual contribution; the Department of Social Protection's advance notice tells you all four on one page. **Read the country's social insurance publication as a primary source in its own right — every audit so far has found more there than in the tax statute.**

### Romania, where the flat rate is not flat at the bottom (2026-08-28)

Romania publishes no state calculator either, so this is Czechia's arrangement a second time: the employee side pinned to the best third party that takes a tax year, the statute kept as the authority over it. Three defects, and all three sit under the same headline — that Romania is a flat 10%. It is, above the minimum wage plus 2,000 lei. Below that it is the most sharply progressive thing in the model.

- **The personal deduction was not modeled at all.** Art. 77 gives an employee a deduction that is a percentage of the minimum wage read off two axes: 20% with nobody to support, rising by column to 45% at four dependants, and falling half a point for every 50 lei of monthly gross above the minimum. The rule's own assumption list said it "is not modeled, so low incomes are shown slightly worse than they are" — which was true and understated it. At the minimum wage it is worth 972 lei of tax a year; at 5,000 lei a month, which is roughly the reference income this product is asked about, 510. And art. 77(6)(b) adds a flat 100 lei a month for every child at school on top of the table, to one parent, with no income condition on it at all — so a household with two children was being shown 240 lei a year too much tax however much it earned.
- **The self-employed health contribution had neither of its bounds.** Art. 170(1) charges CASS on net income up to a ceiling of 60 minimum wages, and art. 174(5) makes someone under 6 minimum wages pay the difference up to it. The model charged 10% of whatever the income was. On 20,000 lei of net income that understated the contribution by 430 lei; on 300,000 it overstated it by 5,700. **The floor and the ceiling pull in opposite directions, which is why a net-level check at one income would have found neither** — the pension contribution, charged on a fixed base of 12 or 24 minimum wages, was already right.
- **And 300 lei a month at the minimum wage was missing.** Art. 62^1 lifts it out of the tax base and out of every contribution, the employer's included. Worth about 1,487 lei a year — a 5% error at exactly the income where a Romanian reader would check the number first.

**A cliff the page now shows, because it is there.** Art. 62^1 stops at 4,300 lei of monthly gross, so the marginal-rate curve reads 76% across that step. That is the law rather than an artefact: over a €1,000 window at that income a Romanian worker on the minimum base salary keeps a quarter of it. Story 9 asks for the curve so the painful thresholds are visible, and this is one.

**What the model still cannot see is written down rather than smoothed away.** The relief assumes the contractual base salary is itself the minimum wage — certain at 4,050 lei of gross, an assumption above it. The law lets both parents count a minor child as a dependant where this model gives the children to one assessment. Neither is a parameter that could be countersigned, so both are assumptions on the rule.

Both Romanian rules are `verified`. The employee rule reproduces the third party at three incomes — the minimum wage, the reference case, and one past the top of the deduction table — to within twelve lei, which is a monthly payroll rounding a tax to the leu twelve times where an annual model rounds it once. The self-employed rule carries seven countersigned figures, including the minimum wage itself, since every threshold in the regime is a multiple of that one number. Each of the six mechanisms was mutation-tested.

**The transferable part.** Romania's defects were all at the bottom of the range and the model's reference income sits near the top of where they bite. A country whose headline is a flat rate is exactly where a flat model looks right for the longest, because there is no bracket table to disagree with — the relief that makes it progressive lives in a different article from the rate.

### Czechia, where the standard had to bend without breaking (2026-08-27)

Story 86 asks for a country's **own official calculator**. Czechia does not have one. The Finanční správa publishes forms and the law, ČSSZ and the health insurers publish rates, and nobody publishes a net-salary calculator with a state seal on it. Austria's audit worked because the BMF's calculator took a year selector; here there is no BMF.

So the standard bent in a way worth writing down, because eight countries are still to come and some of them will be the same: **the employee side was pinned to the best third party that takes a tax year, and the statute was kept as the authority over it.** Where the two disagreed, the statute won and the disagreement went into the fixture comments rather than being smoothed away. The one disagreement that came up matters: the calculator puts the OSVČ social base at 50% of profit, where §5b(1) has said 55% since 2024 — in a sentence that carries both figures and a date, which is exactly how a stale transcription survives. The Czech self-employed fixtures are therefore derived from the statute, not read off that calculator.

Six defects. Three were visible in the law once someone read it:

- **The daňový bonus was not paid.** §35c(3) makes the child credit refundable: what will not fit under the tax is handed over, subject only to §35c(4)'s floor of six times the minimum wage (124,800 Kč for 2025) and a 100 Kč minimum. The model floored the credit at zero like the personal credit, so a family on 240,000 Kč with two children was shown 212,160 Kč net when the real figure is 244,524 Kč. **A 15% understatement, and it fell on exactly the households least able to absorb it.** The two credits look alike in a parameter table and are not alike at all — §35ba can only cancel tax, §35c can exceed it — which is why they now run in that order in the code with the reason written beside them.
- **The lump-sum expenses had no cap.** §7(7)(b) stops the 60% at 1,200,000 Kč, in the same sentence that gives the rate. Past 2,000,000 Kč of revenue every further koruna is profit, and the model was still deducting 60% of it.
- **The base was not rounded.** §16(2) rounds down to whole hundreds before the rates apply. Worth 7.50 Kč on the fixture that pins it, and in the code because a rule nothing can fail is a rule nobody can rely on.

Three more were in the insurance acts, which is the same place Austria's hid:

- **The employer's contribution had no ceiling.** §15a(4) of zák. 589/1992 is explicit — the amount above the employee's maximum base is excluded from *the employer's* base too, and ČSSZ says it in one line: above the maximum "zaměstnavatel neodvádí ani pojistné za zaměstnance ani pojistné za zaměstnavatele". The model charged 24.8% on everything. On a 3,000,000 Kč salary that overstated the cost of the hire by 189,785 Kč.
- **The OSVČ contribution bases had no floors.** §5b(2) lifts the social base to 35% of the average wage (195,540 Kč for 2025) and §3a(2) of zák. 592/1992 lifts health to twelve times 50% of it (279,342 Kč) — different fractions of the same wage, so two different numbers, and neither stands in for the other. **These bind across most of the range the page is actually asked about**: below roughly 890,000 Kč of revenue for social and 1,400,000 Kč for health. At 600,000 Kč of revenue the model was overstating net by 40,065 Kč.
- **And no ceiling either.** The same 48× maximum applies to the self-employed under §15a(5).

Both Czech rules are now `verified`. The employee rule reproduces the third-party calculator to within a few koruna at four incomes — including one with two children where the answer is a negative tax — and the self-employed rule carries eight countersigned parameters, four of them the floors and caps that were missing. Every one of the six mechanisms was mutation-tested: change the figure, watch a named fixture go red.

**The transferable lesson, which is Austria's lesson again in a different accent.** Three of Austria's seven defects and three of Czechia's six lived in social insurance rather than tax law. A country's tax statute will not mention the contribution floors, the employer's ceiling, or which levies a bonus escapes. Read the insurance acts as primary sources in their own right, not as an appendix to the income tax act.

### Austria, and what a calculator finds that a statute does not (2026-08-20)

Italy's audit was read out of documents, because no Italian calculator answers a whole household. Austria has one: the BMF publishes a Brutto-Netto-Rechner with a **year selector**, so it will still answer for 2025 in the middle of 2026 — which is worth saying on its own, because most national calculators roll forward and leave the year you need behind. That made Austria the first country since the launch six where story 86's actual standard was reachable.

Seven defects, in two halves. Four came out of the statute:

- **The unemployment share fell.** 18.12% was right until the end of 2024; from 1 January 2025 the employee half of the Arbeitslosenversicherung went from 3.00% to 2.95%, making the share 18.07%.
- **A missing credit, again.** §33(5) Z 3 gives every employee a **Zuschlag zum Verkehrsabsetzbetrag** of €790, withdrawn evenly from €19,424 of assessed income to nothing at €29,743. It was not modeled at all. Because what §33(5) measures is income after contributions and without the 13th and 14th salaries, it reaches to about €42,700 of gross — so most Austrian employees on the site were shown too much tax, by up to €790.
- **The 6% is a band, not a rate.** §67(1) taxes the 13th and 14th salaries on its own four-band scale: free to €620, then 6%, then 27% above €25,000, then 35.75%, and §67(2) sends everything past €83,333 back to the ordinary tariff. The model charged 6% flat. Above about €191,000 of gross that undercharged, and the top of the scale had no existence in the code at all.
- **And a Freigrenze under it.** Where the Jahressechstel is €2,570 or less, §67(1) does not tax the special payments at all. A cliff, so €17,990 of gross pays nothing and €18,000 pays €95.30 — the BMF's calculator agrees on both, which is a pleasing way to have a €10 pay rise cost €81.
- **The €132 nobody claims** — §16(3)'s Werbungskostenpauschbetrag, deducted from every employee's income without any proof of expense, was missing.

Three more only showed up once there was a calculator to disagree with:

- **The special payments carry a lighter contribution.** 17.07%, not 18.07%: neither the Wohnbauförderungsbeitrag nor the Arbeiterkammerumlage is charged on a Sonderzahlung. The employer's side has its own version of the same thing, 20.48% against 20.98%. Nothing in the tax statutes says this; the payroll figure said it, and WKO's rate table confirmed it in four words.
- **The unemployment share is graded.** §2a AMPFG waives it entirely below €2,074 a month and phases it back over two bands to €2,451. At €30,000 of gross that is €628 a year — the single largest error found in Austria, and one no reading of the tax law would have turned up, because it is not in the tax law.
- **An employer's cost stops climbing.** A flat 29.3% was charged on the whole of any salary. Only the Dienstgeberanteil stops at the ceiling; the Mitarbeitervorsorge, the Dienstgeberbeitrag, its Zuschlag and the Kommunalsteuer do not. The five now sit as five published rates rather than one round number, and the cost of a €200,000 hire falls €22,475 — a tenth of what the page had been claiming.

**Austria is `verified`, and on better evidence than the launch six.** Its employee rule now reproduces the BMF's own 2025 figures at €17,990, €18,000, €60,000, €200,000, €400,000 and €700,000 — net, tax and contributions each within nine cents, and the employer's total within fifteen. Six fixtures, and they moved out of the derived set into the official-calculator one, because that is now what they are.

Two things worth keeping:

- **The two incomes that don't match are the ones that prove it.** At €30,000 and €40,000 the model shows less tax than the BMF does — by €635.83 and €136.62, which is the Zuschlag zum Verkehrsabsetzbetrag to the cent. An employer cannot apply it month by month, so the payroll table doesn't; the Arbeitnehmerveranlagung refunds it, and a page answering "what do I take home in a year" should say the year's answer. A difference that reconciles exactly is evidence, and it is written into the fixture comments rather than smoothed away.
- **A calculator and a statute find different things.** The statute found the credit, the scale and the Freigrenze; the calculator found the contribution split, the graded unemployment rate and the ceiling on employer cost. Neither half would have been found by the other, and three of the seven defects sit in social insurance, where the tax law simply does not look. Whatever the next country is, it wants both.
