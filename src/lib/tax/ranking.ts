import { adjustForPrices, annualRent, parseHousing, priceLevelOf } from "./cost";
import { rateFor } from "./currency";
import { availableRegimes, availableRegions, calculate, marginalRate, selectRule } from "./engine";
import { effectiveRate, householdInputFor, localAmount, MARGINAL_STEP_EUR } from "./householdInput";
import { unreadableReason } from "./paramShape";
import { priorYearOf, type PriorYear } from "./priorYear";
import type { ComparisonView, HouseholdSnapshot } from "./snapshot";
import { grossForNet } from "./solve";
import type {
  ContributionLine,
  EmploymentType,
  CostOfLivingDoc,
  CountryDoc,
  CountryResult,
  ExchangeRateDoc,
  HouseholdInput,
  RegionOption,
  TaxRuleDoc,
} from "./types";

export interface Ruleset {
  countries: CountryDoc[];
  rules: TaxRuleDoc[];
  exchangeRates: ExchangeRateDoc[];
  costOfLiving?: CostOfLivingDoc[];
}

export interface Headline {
  amount: number;
  caption: string;
}

export interface RankedCountry {
  country: CountryDoc;
  rule: TaxRuleDoc;
  result: CountryResult;
  grossEUR: number;
  netEUR: number;
  netLocal: number;
  incomeTaxEUR: number;
  contributionsEUR: ContributionLine[];
  employerCostEUR: number | null;
  payerCostEUR: number;
  wedgeEUR: number;
  keptShare: number;
  effectiveRate: number;
  marginal: number;
  priorYear: PriorYear | null;
  regionOptions: RegionOption[];
  regimeOptions: TaxRuleDoc[];
  input: HouseholdInput;
  priceLevel?: number;
  rentEUR?: number;
  rentLabel?: string;
  comparedEUR: number;
  missingYear: number | null;
  headline: Headline;
  otherWay: OtherWay | null;
}

export interface OtherWay {
  employmentType: EmploymentType;
  grossEUR: number;
  payerCostEUR: number;
}

export interface RankingFailure {
  country: CountryDoc;
  rule?: TaxRuleDoc;
  reason: string;
}

export interface Ranking {
  ranked: RankedCountry[];
  failed: RankingFailure[];
}

export function rankCountries(ruleset: Ruleset, snapshot: HouseholdSnapshot): Ranking {
  const rules = ruleset.rules;
  const rates = ruleset.exchangeRates;
  const costOfLiving = ruleset.costOfLiving ?? [];

  const entered = Number(snapshot.view === "gross" ? snapshot.targetNet : snapshot.income) || 0;
  if (entered <= 0) return { ranked: [], failed: [] };

  const employmentType = snapshot.employmentType;
  const taxYear = snapshot.taxYear ? Number(snapshot.taxYear) : undefined;
  const housing = parseHousing(snapshot.housing);

  const ranked: RankedCountry[] = [];
  const failed: RankingFailure[] = [];

  for (const country of ruleset.countries) {
    const regimeOptions = availableRegimes(rules, country.code, employmentType, taxYear);
    const rule =
// the regime they picked, else the country's general rule
      selectRule(rules, country.code, employmentType, taxYear, snapshot.regimes[country.code]) ??
      selectRule(rules, country.code, employmentType, taxYear);
    if (!rule) {
      failed.push({
        country,
        reason: `No ${employmentType === "employee" ? "employee" : "self-employed"} rule is seeded for ${country.name}.`,
      });
      continue;
    }

    const unreadable = unreadableReason(rule);
    if (unreadable) {
      failed.push({ country, rule, reason: unreadable });
      continue;
    }

    const localFactor = rateFor(rates, country.currency);
    const localToEUR = (n: number) => n / localFactor;
    let input = householdInputFor(snapshot, rates, country);

// "what gross buys this net" solves before it calculates
    if (snapshot.view === "gross") {
      const target = localAmount(snapshot.targetNet, snapshot, rates, country);
      const solved = grossForNet(rule, input, target);
      if (solved === null) {
        failed.push({
          country,
          rule,
          reason: `No gross income in ${country.name} leaves this household that much net.`,
        });
        continue;
      }
      input = { ...input, grossAnnual: solved };
    }

    try {
      const result = calculate(rule, input);
      const grossLocal = input.grossAnnual + input.spouseGrossAnnual;
      const netEUR = localToEUR(result.netAnnual);
      const priceLevel = priceLevelOf(costOfLiving, country.code);
      const rentEUR = annualRent(costOfLiving, country.code, housing);
      const capitalName = costOfLiving.find((c) => c.countryCode === country.code)?.rents
        ?.capitalName;
      const employerCostEUR =
        result.employerCostAnnual === null ? null : localToEUR(result.employerCostAnnual);
      const payerCostEUR = employerCostEUR ?? localToEUR(grossLocal);

      const placed: Omit<RankedCountry, "headline"> = {
        country,
        rule,
        result,
        grossEUR: localToEUR(grossLocal),
        netEUR,
        netLocal: result.netAnnual,
        incomeTaxEUR: localToEUR(result.incomeTax),
        contributionsEUR: result.contributions.map((c) => ({
          name: c.name,
          amount: localToEUR(c.amount),
        })),
        employerCostEUR,
        payerCostEUR,
        wedgeEUR: payerCostEUR - netEUR,
        keptShare: payerCostEUR > 0 ? netEUR / payerCostEUR : 0,
        effectiveRate: effectiveRate(grossLocal, result.netAnnual),
        marginal: marginalRate(rule, input, MARGINAL_STEP_EUR * localFactor),
        priorYear: priorYearOf(rules, rule, input, netEUR, localToEUR),
        regionOptions: availableRegions(rule),
        regimeOptions,
        input,
        priceLevel,
        rentEUR,
        rentLabel:
          housing && rentEUR !== undefined
            ? `${housing.location === "capital" ? (capitalName ?? "capital") : "national average"}, ${housing.bedrooms}-bedroom`
            : undefined,
        comparedEUR: adjustForPrices(
          netEUR - (rentEUR ?? 0),
          snapshot.adjustPrices ? priceLevel : undefined,
        ),
// the year asked for, when nothing is seeded for it
        missingYear: taxYear !== undefined && rule.taxYear !== taxYear ? taxYear : null,
        otherWay:
          snapshot.view === "gross"
            ? otherWayTo(
                localAmount(snapshot.targetNet, snapshot, rates, country),
                { rules, country, taxYear, input, localToEUR },
              )
            : null,
      };
      ranked.push({ ...placed, headline: headlineFor(placed, snapshot) });
    } catch (e) {
      failed.push({
        country,
        rule,
        reason: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return { ranked: ranked.sort(bestFirst(snapshot.view)), failed };
}

// the same net, earned the other way round
function otherWayTo(
  targetNet: number,
  where: {
    rules: TaxRuleDoc[];
    country: CountryDoc;
    taxYear?: number;
    input: HouseholdInput;
    localToEUR: (n: number) => number;
  },
): OtherWay | null {
  const employmentType: EmploymentType =
    where.input.employmentType === "employee" ? "self_employed" : "employee";
  const rule = selectRule(where.rules, where.country.code, employmentType, where.taxYear);
  if (!rule) return null;

  const input = { ...where.input, employmentType };
  const gross = grossForNet(rule, input, targetNet);
  if (gross === null) return null;

  const result = calculate(rule, { ...input, grossAnnual: gross });
  const grossTotal = gross + input.spouseGrossAnnual;
  return {
    employmentType,
    grossEUR: where.localToEUR(grossTotal),
    payerCostEUR: where.localToEUR(result.employerCostAnnual ?? grossTotal),
  };
}

function headlineFor(
  r: Omit<RankedCountry, "headline">,
  snapshot: HouseholdSnapshot,
): Headline {
  if (snapshot.view === "cost") {
    return {
      amount: r.payerCostEUR,
      caption: r.employerCostEUR === null ? "invoice total / year" : "employer cost / year",
    };
  }
  if (snapshot.view === "gross") return { amount: r.grossEUR, caption: "gross needed / year" };
  return {
    amount: r.comparedEUR,
    caption: `${r.rentEUR !== undefined ? "after rent" : "net"}${
      snapshot.adjustPrices ? ", EU-average prices" : " / year"
    }`,
  };
}

function bestFirst(view: ComparisonView): (a: RankedCountry, b: RankedCountry) => number {
  if (view === "cost") {
// round first, or pennies reshuffle the order
    const cents = (n: number) => Math.round(n * 100);
    return (a, b) => cents(a.headline.amount) - cents(b.headline.amount) || b.netEUR - a.netEUR;
  }
  if (view === "gross") return (a, b) => a.headline.amount - b.headline.amount;
  return (a, b) => b.headline.amount - a.headline.amount;
}
