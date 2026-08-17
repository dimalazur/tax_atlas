# Tax Calculator Landscape — Competitor & Data Source Research

Date: 2026-08-17
Scope: small survey (~12 players) of tools that calculate or compare personal income taxes across countries, for the TaxAtlas concept (expats, digital nomads, relocation planning). All product claims verified against the products' own sites (URLs cited inline).

## TL;DR

The market splits into three tiers:

1. **Authoritative reference databases** — PwC Worldwide Tax Summaries (146 territories), EY's personal tax guide (~140 jurisdictions), KPMG's rates tool, OECD Taxing Wages. They have the data and the credibility, but are prose/tables aimed at professionals — no consumer calculator UX, no personalized comparison.
2. **Single-country net-pay calculators** — SalaryAfterTax (18 countries), Talent.com, Numbeo's salary calculator (90+ countries), Deel/EOR tools (150+ countries, employer-facing). Good UX, but one country at a time, and mostly opaque about data sources.
3. **Indie "global tax comparison" tools** — globaltaxcalculator.net (140+ countries, rankings + 2-country side-by-side, free API), CountryTaxCalc (111+ countries, self-employed toggle), NomadTaxCalc (178 country guides, 86 special regimes, residency modeling). These are the closest to the TaxAtlas idea. They are free, surprisingly capable, and recently updated — but small operations with limited brand trust, mostly shallow on residency/treaty nuance (except NomadTaxCalc), and none combines comparison UX + special regimes + provenance + freshness in one polished product.

The most defensible gap: a **trusted, transparent, multi-country side-by-side comparison for individuals** (employee + freelancer), covering **special expat/nomad regimes**, with **cited per-country sources and visible "last verified" dates** — i.e., PwC-grade provenance with consumer-grade UX.

---

## Players

### Tier 1 — Reference databases (data authority, no calculator UX)

#### PwC Worldwide Tax Summaries (taxsummaries.pwc.com)

- Corporate **and individual** tax summaries for **146 territories**, written by local PwC specialists; free, no paywall. ([taxsummaries.pwc.com](https://taxsummaries.pwc.com/))
- Features: Quick Charts (headline rates, due dates), interactive map, "Advanced Print" tailored reports across up to 5 territories, archive of prior editions.
- Not a calculator — prose + rate tables. No public API mentioned. Regularly maintained (new territories added), but no disclosed update cadence.
- Relevance: the de facto secondary source for the whole space; competes on authority, not UX.

#### EY Worldwide Personal Tax and Immigration Guide

- Chapter-by-chapter summaries of **personal tax systems and immigration rules in ~140 jurisdictions**; 2025–26 edition current as of 1 Oct 2025. Free PDF/online. ([ey.com](https://www.ey.com/en_gl/technical/tax-guides/worldwide-personal-tax-and-immigration-guide))
- Uniquely pairs personal tax with immigration/visa rules — closest Big4 product to the expat use case, but again reference prose, no computation.

#### KPMG Tax Rates Online / Individual Income Tax Rates Table

- Interactive tool comparing **corporate, indirect, individual income, and social security tax rates** within a country or across multiple countries; free. ([kpmg.com](https://kpmg.com/cy/en/home/services/tax/tax-tools-and-resources/tax-rates-online/individual-income-tax-rates-table.html))
- Headline top rates only — no brackets, no net-pay computation.

#### OECD Taxing Wages

- Annual cross-country comparison of the **labour tax wedge** (income tax + employee & employer social contributions − cash benefits) for OECD countries; 2026 edition (April 2026) uses data up to 2025 and models 8 household types. ([oecd.org](https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en.html))
- Gold-standard *methodology* for effective-rate comparison (average vs marginal rates, household types), freely accessible; but OECD-members-only coverage, average-wage-multiple framing rather than "enter your salary," and aimed at policy audiences. Documented methodology chapter is a valuable design reference. ([methodology](https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en/full-report/methodology-and-limitations_f25b8cbc.html))

### Tier 2 — Net-pay calculators (good UX, single-country)

#### SalaryAfterTax.com

- Polished take-home-pay calculators for **18 countries** (W. Europe, US/Canada, AU/NZ, Japan, Singapore); free. ([salaryaftertax.com](https://salaryaftertax.com/))
- Single-country focus, no cross-country comparison visible; no data-source disclosure beyond "accurate and up-to-date."

#### Talent.com Tax Calculator

- Free per-country net-pay calculators (traffic play for the job board); US version covers all 50 states with federal/SS/Medicare/state taxes, marginal & average rates, and an employer-contribution view. ([talent.com/tax-calculator](https://www.talent.com/tax-calculator))
- Separate calculators per country, no comparison mode; simplified assumptions ("approximation purposes only"), sources undisclosed.

#### Numbeo International Salary Calculator

- Net-salary calculator for **90+ countries**; accounts for national/regional/municipal income taxes, social security & pension, health insurance, and mandatory bonuses (13th/14th salaries); free. ([numbeo.com/salary-calculator](https://www.numbeo.com/salary-calculator/))
- No source or update-frequency disclosure for the tax logic. Numbeo's core asset is crowdsourced cost-of-living data (net-salary rankings by city/country) — the natural pairing (taxes × cost of living) that TaxAtlas could do better with authoritative tax data.

#### Deel (EOR space; representative of Remote.com/Oyster)

- Free Take-Home Pay Calculator plus Employee Cost Calculator and Global Employment Comparison across its **150+ country** payroll footprint; explicitly employer-facing ("make an informed, competitive global offer"). ([deel.com/take-home-pay-calculator](https://www.deel.com/take-home-pay-calculator/), [global-hiring-toolkit](https://www.deel.com/global-hiring-toolkit/))
- Deel also exposes an **employment-cost API** for its EOR platform. ([developer.deel.com](https://developer.deel.com/api/employer-of-record/employment-cost-calculator))
- Estimates "based on typical scenarios"; lead-gen for EOR services, not built for individuals choosing where to live. Remote.com and Oyster offer analogous employer-facing calculators.

### Tier 3 — Cross-country comparison tools (direct competitors)

#### globaltaxcalculator.net

- Free calculator for **140+ countries**: enter a salary, get all countries **ranked by take-home pay**, plus **two-country side-by-side** breakdowns; currency conversion; preset comparisons (US vs Portugal, UK vs UAE). ([globaltaxcalculator.net](https://globaltaxcalculator.net/))
- Covers income tax (incl. federal/state/local), social security & pension, healthcare, unemployment insurance, solidarity and municipal taxes. Claims rates "sourced from the country's own tax authority" and "refreshed each tax year" (2026 edition); advertises a **free developer API**.
- Excludes VAT/consumption taxes; "estimates only." Closest direct competitor on the core comparison mechanic.

#### CountryTaxCalc (countrytaxcalc.com)

- Free, client-side calculator for **111+ countries**; income tax + social security/NI; **self-employed toggle** with country-specific schedules (UK Class 2/4 NI, US SECA); US federal + all 50 states. ([countrytaxcalc.com](https://www.countrytaxcalc.com/))
- Multi-country side-by-side ("Add Country"), sortable by take-home, tax rate, or "Tax Freedom Day"; digital-nomad-visa tax-residency guide. Cites official authorities ("HMRC · IRS · BZSt · ATO · +107 more"), "Updated for tax year 2026." No accounts, no data transmission.
- Notable for the freelancer/self-employed angle most rivals lack.

#### NomadTaxCalc (nomadtaxcalc.com)

- Free educational platform modeling taxes for globally mobile people: input citizenship, income, employment type, and **travel dates**; outputs personal income tax, **tax residency analysis**, social contributions, selected treaty rules, and US reporting indicators. ([nomadtaxcalc.com](https://www.nomadtaxcalc.com/))
- Depth: **178 country guides, 3,096 tax-treaty records, 86 special tax regimes** (Portugal NHR, Spain Beckham Law, UK FIG), 11 subnational hubs (US states, Swiss cantons); business-structure modeling (sole trader/LLC/S-Corp); explicitly warns the 183-day rule is not a universal safe harbor.
- Methodology-forward: prioritizes "official tax authorities, enacted legislation, treaty texts," records carry update dates and disclosed assumptions. Appears to be a solo-founder operation. The most sophisticated competitor on residency/regime substance; the one to study most closely.

#### Nomad List / Nomads.com

- The dominant digital-nomad destination platform (since 2014); includes **income-tax-rate filters per country** and a **residence calendar with 183-day tax-residency alerts**; membership $9.99–$19.99 one-time. ([nomads.com](https://nomads.com/))
- Tax data is a shallow informational layer, not a calculator — but it proves the audience and shows distribution: taxes as one filter among cost-of-living, weather, internet, community.

---

## Data Sources for Building TaxAtlas

| Source | What it provides | Access/licensing notes |
|---|---|---|
| National tax authorities (HMRC, IRS, BZSt, ATO, ...) | Primary legal rates, brackets, contribution schedules | Free/public; the only truly primary source; both indie competitors claim to build on these |
| [PwC Worldwide Tax Summaries](https://taxsummaries.pwc.com/) | Individual tax summaries, 146 territories, rates + regime prose | Free to read; PwC copyright — usable for verification/research, not for republishing text |
| [EY Worldwide Personal Tax & Immigration Guide](https://www.ey.com/en_gl/technical/tax-guides/worldwide-personal-tax-and-immigration-guide) | ~140 jurisdictions, personal tax + immigration, dated "current as of" | Free; same copyright caveat |
| [KPMG tax rates online](https://kpmg.com/cy/en/home/services/tax/tax-tools-and-resources/tax-rates-online/individual-income-tax-rates-table.html) | Headline individual/social-security rates, multi-country | Free; headline rates only |
| [OECD Taxing Wages](https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en.html) + OECD tax database | Effective tax wedges, household-type modeling, documented methodology | Freely accessible; OECD members only; annual (April), data lags ~1 year |
| [EU Tax Observatory](https://www.taxobservatory.eu/) | EU-funded research; interactive tools and a public repository; focus skews to corporate tax/evasion — personal-regime datasets not confirmed on the homepage | Free/open research outputs; check its publications for work on preferential personal regimes before relying on it |
| Deel/EOR platforms ([cost API](https://developer.deel.com/api/employer-of-record/employment-cost-calculator)) | Machine-readable employment-cost calculations | API tied to Deel platform accounts; not an open data source |

Practical implication: there is **no open, structured, machine-readable dataset of personal income tax brackets + social contributions + special regimes worldwide**. Everyone hand-curates from national authorities (indies) or maintains member-firm networks (Big4). A well-maintained, sourced, versioned dataset is itself a moat — and potentially a product (API), as globaltaxcalculator.net's free API hints.

## Gaps & Opportunities

1. **Trust + provenance is nobody's strength in the calculator tier.** The tools with authority (PwC, EY, OECD) don't compute; the tools that compute cite sources vaguely or not at all (SalaryAfterTax, Talent.com, Numbeo). Only NomadTaxCalc shows per-record update dates. Per-country "last verified" stamps with linked primary sources would immediately differentiate.
2. **True N-country side-by-side is rare.** globaltaxcalculator.net compares 2; CountryTaxCalc does multi-add but with thin per-country modeling. A rich 3–5 country comparison (brackets visualized, effective vs marginal, employee vs employer cost, currency-normalized) is open space.
3. **Special regimes are the actual decision driver for the target user** (Beckham Law, Portugal NHR/IFICI, Italy's flat/impatriate regimes, non-dom variants, nomad visas) — only NomadTaxCalc models them seriously, and it's a solo research project. Regime-aware comparison ("your net in Spain *under Beckham* vs standard") is the highest-value gap.
4. **Freelancer/self-employed modeling is underserved.** Only CountryTaxCalc has a self-employed toggle; nomads are disproportionately contractors/solo founders. Simplified regimes (Poland's ryczałt-style lump sums, autónomo schedules, etc.) are where generic calculators break down.
5. **Residency is the hard, defensible problem.** Day-count tracking exists (Nomad List calendar), NomadTaxCalc models residency tests — but no polished product combines itinerary → residency risk → resulting tax comparison.
6. **Taxes × cost of living in one view.** Numbeo has CoL, indie calculators have taxes; nobody credibly merges "net pay after tax, adjusted for local costs" with sourced tax data — arguably the real relocation question.
7. **Threats to note:** the indie tier is free, decent, and already claims 2026-current data — a paid product must win on trust, regime depth, and comparison UX, not on the basic bracket math. Big4 could add calculators to their free content at any time, but their incentive is lead-gen for advisory, not consumer tooling.

## Sources

- https://taxsummaries.pwc.com/
- https://www.ey.com/en_gl/technical/tax-guides/worldwide-personal-tax-and-immigration-guide
- https://kpmg.com/cy/en/home/services/tax/tax-tools-and-resources/tax-rates-online/individual-income-tax-rates-table.html
- https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en.html
- https://www.oecd.org/en/publications/taxing-wages-2026_3a5169ef-en/full-report/methodology-and-limitations_f25b8cbc.html
- https://salaryaftertax.com/
- https://www.talent.com/tax-calculator
- https://www.numbeo.com/salary-calculator/
- https://www.deel.com/take-home-pay-calculator/
- https://www.deel.com/global-hiring-toolkit/
- https://developer.deel.com/api/employer-of-record/employment-cost-calculator
- https://globaltaxcalculator.net/
- https://www.countrytaxcalc.com/
- https://www.nomadtaxcalc.com/
- https://nomads.com/
- https://www.taxobservatory.eu/
