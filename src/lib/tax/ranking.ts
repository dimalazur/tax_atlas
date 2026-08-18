import { adjustForPrices, annualRent, parseHousing, priceLevelOf } from "./cost";
import { rateFor, toEUR } from "./currency";
import { availableRegimes, availableRegions, calculate, marginalRate, selectRule } from "./engine";
import type { HouseholdSnapshot } from "./snapshot";
import type {
  ContributionLine,
  CostOfLivingDoc,
  CountryDoc,
  CountryResult,
  ExchangeRateDoc,
  HouseholdInput,
  RegionOption,
  TaxRuleDoc,
} from "./types";

/** everything the ranking reads, which is everything the backend publishes */
export interface Ruleset {
  countries: CountryDoc[];
  rules: TaxRuleDoc[];
  exchangeRates: ExchangeRateDoc[];
  costOfLiving?: CostOfLivingDoc[];
}

/** last year's outcome beside this one's; `share` is absent when there is nothing to divide by */
export interface PriorYear {
  year: number;
  netEUR: number;
  /** this year's net less last year's, so a negative number is a real fall */
  deltaEUR: number;
  share: number | null;
}

/** one country's place in the ranking, with every figure the card shows already in euro */
export interface RankedCountry {
  country: CountryDoc;
  rule: TaxRuleDoc;
  result: CountryResult;
  grossEUR: number;
  netEUR: number;
  /** net in the country's own currency, worth showing where that isn't the euro */
  netLocal: number;
  incomeTaxEUR: number;
  contributionsEUR: ContributionLine[];
  employerCostEUR: number | null;
  effectiveRate: number;
  marginal: number;
  priorYear: PriorYear | null;
  regionOptions: RegionOption[];
  regimeOptions: TaxRuleDoc[];
  input: HouseholdInput;
  /** EU27 = 100; undefined when the country has no published level */
  priceLevel?: number;
  /** a year of rent for the chosen dwelling; undefined when housing is not counted */
  rentEUR?: number;
  /** which dwelling that rent is for, e.g. "Berlin, 2-bedroom" */
  rentLabel?: string;
  /** the figure the ranking sorts on, after whichever adjustments are switched on */
  comparedEUR: number;
}

/**
 * A country the ranking could not place. Reporting these is the point: a broken
 * seed used to shorten the list silently, which reads as "this country is not
 * modeled" rather than "this country is broken".
 */
export interface RankingFailure {
  country: CountryDoc;
  /** the rule that failed; absent when no rule was found to try */
  rule?: TaxRuleDoc;
  reason: string;
}

export interface Ranking {
  ranked: RankedCountry[];
  failed: RankingFailure[];
}

const priorYearOf = (netEUR: number, prior: { year: number; netEUR: number }): PriorYear => ({
  ...prior,
  deltaEUR: netEUR - prior.netEUR,
  share: prior.netEUR === 0 ? null : (netEUR - prior.netEUR) / prior.netEUR,
});

/**
 * Ranks every country in the ruleset for one household, best first. Pure in its
 * inputs, so a ranking bug is reproducible in a test: the page contributes only
 * the snapshot.
 */
export function rankCountries(ruleset: Ruleset, snapshot: HouseholdSnapshot): Ranking {
  const rules = ruleset.rules;
  const rates = ruleset.exchangeRates;
  const costOfLiving = ruleset.costOfLiving ?? [];

  const income = Number(snapshot.income) || 0;
  if (income <= 0) return { ranked: [], failed: [] };

  const employmentType = snapshot.employmentType;
  const maritalStatus = snapshot.maritalStatus;
  const spouseIncome = maritalStatus === "married" ? Number(snapshot.spouseIncome) || 0 : 0;
  const taxYear = snapshot.taxYear ? Number(snapshot.taxYear) : undefined;
  const housing = parseHousing(snapshot.housing);

  const incomeEUR = toEUR(income, snapshot.currency, rates);
  const spouseEUR = toEUR(spouseIncome, snapshot.currency, rates);

  const ranked: RankedCountry[] = [];
  const failed: RankingFailure[] = [];

  for (const country of ruleset.countries) {
    const regimeOptions = availableRegimes(rules, country.code, employmentType, taxYear);
    const rule =
      selectRule(rules, country.code, employmentType, taxYear, snapshot.regimes[country.code]) ??
      selectRule(rules, country.code, employmentType, taxYear);
    if (!rule) {
      failed.push({
        country,
        reason: `No ${employmentType === "employee" ? "employee" : "self-employed"} rule is seeded for ${country.name}.`,
      });
      continue;
    }

    const localFactor = rateFor(rates, country.currency);
    const localToEUR = (n: number) => n / localFactor;
    const input: HouseholdInput = {
      grossAnnual: incomeEUR * localFactor,
      spouseGrossAnnual: spouseEUR * localFactor,
      maritalStatus,
      children: Number(snapshot.children),
      employmentType,
      region: snapshot.regions[country.code],
    };

    try {
      const result = calculate(rule, input);
      const grossLocal = input.grossAnnual + input.spouseGrossAnnual;
      const netEUR = localToEUR(result.netAnnual);
      const priceLevel = priceLevelOf(costOfLiving, country.code);
      const rentEUR = annualRent(costOfLiving, country.code, housing);
      const capitalName = costOfLiving.find((c) => c.countryCode === country.code)?.rents
        ?.capitalName;
      const prevRule = selectRule(
        rules,
        country.code,
        employmentType,
        rule.taxYear - 1,
        rule.regime,
      );

      ranked.push({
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
        employerCostEUR:
          result.employerCostAnnual === null ? null : localToEUR(result.employerCostAnnual),
        effectiveRate: grossLocal > 0 ? 1 - result.netAnnual / grossLocal : 0,
        marginal: marginalRate(rule, input, 1000 * localFactor),
        priorYear:
          prevRule && prevRule.taxYear === rule.taxYear - 1
            ? priorYearOf(netEUR, {
                year: prevRule.taxYear,
                netEUR: localToEUR(calculate(prevRule, input).netAnnual),
              })
            : null,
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
      });
    } catch (e) {
      failed.push({
        country,
        rule,
        reason: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return { ranked: ranked.sort((a, b) => b.comparedEUR - a.comparedEUR), failed };
}
