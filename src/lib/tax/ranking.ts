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

/** everything the ranking reads, which is everything the backend publishes */
export interface Ruleset {
  countries: CountryDoc[];
  rules: TaxRuleDoc[];
  exchangeRates: ExchangeRateDoc[];
  costOfLiving?: CostOfLivingDoc[];
}

/**
 * The figure a view ranks on and what it is called, decided together so that a
 * card cannot label one number and print another.
 */
export interface Headline {
  amount: number;
  caption: string;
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
  /**
   * What the payer parts with altogether: an employer's total cost for an
   * employee, and for a sole trader the invoice itself, since a client owes
   * nothing on top of it. The two are comparable, which is the point — it is
   * the figure a contract is priced against either way.
   */
  payerCostEUR: number;
  /** the payer's spend less what the worker keeps: tax, contributions, both sides' */
  wedgeEUR: number;
  /** the share of the payer's spend the worker actually keeps */
  keptShare: number;
  effectiveRate: number;
  marginal: number;
  /** last year's net beside this year's, in euro like the rest of the card */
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
  /**
   * The tax year the visitor asked for, where this country has no rules for it
   * and the year that exists answered instead; null when the rule is for the
   * year asked, or when no year was asked. Falling back is the right thing to
   * do — a prior year nobody has transcribed is never fabricated — but a
   * ranking that mixes years without saying so reads as one year, and a
   * screenshot of it would claim numbers the dataset does not have.
   */
  missingYear: number | null;
  /** the figure this view is about, named — the one the card leads with */
  headline: Headline;
  /**
   * The same take-home reached the other way round: as a sole trader where the
   * visitor asked as an employee, and as an employee where they asked as a sole
   * trader. Only the gross-for-net view computes it, because only there is the
   * net held fixed — which is what makes the two routes comparable at all, and
   * what pricing a contract rate against a salary actually needs. Null outside
   * that view, and where the country has no rule for the other way.
   */
  otherWay: OtherWay | null;
}

/** what the same net costs the payer if the work is done the other way round */
export interface OtherWay {
  employmentType: EmploymentType;
  /** the gross — an invoice total for a sole trader — that reaches the same net */
  grossEUR: number;
  /** what the payer parts with altogether to buy it */
  payerCostEUR: number;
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

/**
 * Ranks every country in the ruleset for one household, best first. Pure in its
 * inputs, so a ranking bug is reproducible in a test: the page contributes only
 * the snapshot.
 */
export function rankCountries(ruleset: Ruleset, snapshot: HouseholdSnapshot): Ranking {
  const rules = ruleset.rules;
  const rates = ruleset.exchangeRates;
  const costOfLiving = ruleset.costOfLiving ?? [];

  // two of the views are handed a gross and one the net it should produce, but
  // all three need a figure before there is anything to rank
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
      selectRule(rules, country.code, employmentType, taxYear, snapshot.regimes[country.code]) ??
      selectRule(rules, country.code, employmentType, taxYear);
    if (!rule) {
      failed.push({
        country,
        reason: `No ${employmentType === "employee" ? "employee" : "self-employed"} rule is seeded for ${country.name}.`,
      });
      continue;
    }

    // Parameters this build cannot read are refused before they are computed,
    // not after they throw: some such mismatches throw and some quietly return
    // a number, and a confidently wrong figure is the worse of the two.
    const unreadable = unreadableReason(rule);
    if (unreadable) {
      failed.push({ country, rule, reason: unreadable });
      continue;
    }

    const localFactor = rateFor(rates, country.currency);
    const localToEUR = (n: number) => n / localFactor;
    let input = householdInputFor(snapshot, rates, country);

    // In the gross-for-net view the gross is not typed but found, and everything
    // the card then reports — tax, contributions, employer cost, the rates —
    // describes the household at that gross rather than at some other one.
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

/**
 * The same net earned the other way round. A contractor pricing a rate is
 * asking exactly this — to be left with what a salary would leave, what must
 * the invoice say — and the answer is only meaningful with the net held equal,
 * which is why it is computed here and nowhere else.
 */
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

/** what the view is about, in one figure with its name on it */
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

/**
 * What "best" means in each view. It is always the headline figure — the one
 * the card leads with — so the order can never be taken on a number the page
 * does not show. Only the direction differs: the worker wants the most left
 * over, the payer the least spent, the negotiator the smallest gross. Cost ties
 * — every client pays a sole trader the invoice and nothing else — fall to what
 * the worker keeps of it.
 */
function bestFirst(view: ComparisonView): (a: RankedCountry, b: RankedCountry) => number {
  if (view === "cost") {
    // to the cent: converting a gross into a currency and back does not survive
    // exact comparison, and costs a fraction of a cent apart are the same cost
    const cents = (n: number) => Math.round(n * 100);
    // the tiebreak is on nominal net, not on the adjusted figure: the price and
    // rent switches belong to the take-home ranking, and must not decide an
    // order on a page that neither shows them nor offers them
    return (a, b) => cents(a.headline.amount) - cents(b.headline.amount) || b.netEUR - a.netEUR;
  }
  if (view === "gross") return (a, b) => a.headline.amount - b.headline.amount;
  return (a, b) => b.headline.amount - a.headline.amount;
}
