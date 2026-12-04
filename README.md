# TaxAtlas

Compare what a given income actually leaves you across 31 European countries. You
enter a salary, a household and a year; it ranks the countries by net income,
employer cost, or the gross you'd need to reach a target net — optionally after
rent and local price levels.

Live figures for tax years 2024 and 2025, covering employees and the
self-employed, plus four special regimes (Spain's Beckham law, Portugal's IFICI,
the Dutch 30% ruling, Poland's ryczałt) and regional variation in the eleven
countries where it matters.

## Running it

```bash
npm install
npm run dev
```

The rules live in Convex, so you need a deployment before anything renders.
In a second terminal:

```bash
npx convex dev
npx convex run seed:run   # loads the 132 rules from src/lib/tax/data
```

```bash
npm test          # unit and integration
npm run test:e2e  # Playwright
npm run lint
```

## How it's put together

Rules are data, logic is code. Each country is one `CountryModule` in
`src/lib/tax/countries/` — its identity, its calculator, its page content, and
seeds that carry a source URL and a verification date for every figure. The
registry in `countries/index.ts` derives everything else from that one array, so
adding a country means adding a file and a line.

The engine is deliberately thin. Twenty countries go through the `perPerson`
combinator, which owns the whole calling convention — spouse, children, regions,
the gross-to-net narration. The eleven that don't are the genuinely jointly
assessed ones: France's quotient familial, German Ehegattensplitting, Belgium's
marital quotient, Luxembourg's tax classes. Each says so where it diverges.

Two things worth knowing:

- **Reverse calculation** (`solve.ts`) bisects the engine rather than inverting
  31 tax systems. It needs net to rise with gross, and bails out when it doesn't.
- **Unattended rate updates** (`updates.ts`) pass six gates — identity, source
  host, parameter shape, bounds, size of move, and effect on net at four income
  levels. Anything that fails is refused with a reason, not clamped.

## Where the numbers come from

Every rule carries the document it was read from and the date someone checked
it. `/methodology` explains what's modelled and what isn't. `/data-health` is
the maintenance view: which stored rules have drifted from the current build,
which no longer compute against it, which verifications are oldest, and every
proposal an automated feed has made — applied or refused, with the reason.

Prior-year figures are never inferred from the current year. A country has a
2024 only if its tables were actually transcribed for 2024, and a 2024 rule
cites the document that publishes 2024 — link and name together, which the type
enforces.

## Stack

Next.js 16, React 19, TypeScript, Convex, Tailwind with shadcn/ui, Vitest,
Playwright.
