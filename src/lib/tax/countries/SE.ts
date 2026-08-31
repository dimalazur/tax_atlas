import { selectRegion } from "../brackets";
import type { RegionOption, RuleSeed } from "../types";
import {
  COMMON_ASSUMPTIONS,
  municipalNote,
  perPerson,
  type PersonContext,
} from "./common";
import { pc, sek } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Sweden — municipal tax carries the burden; the state adds 20% at the top
// ---------------------------------------------------------------------------

export interface SERegion extends RegionOption {
  /** kommunalskatt, the rate that does most of the work */
  municipalRate: number;
}

/**
 * Sweden writes its two big reliefs as piecewise-linear functions of income in
 * multiples of the prisbasbelopp, so that one indexed number moves the whole
 * system each year. A band says where it ends, what the function is worth where
 * it begins, and how fast it moves across.
 */
export interface PbbBand {
  /** the top of the band in price base amounts; null closes the last one */
  upTo: number | null;
  base: number;
  rate: number;
}

export interface SEParams {
  stateRate: number;
  stateThreshold: number;
  /** prisbasbeloppet, which both reliefs below are written in multiples of */
  priceBase: number;
  /** 63 kap. 3 § IL, rounded up to whole hundreds */
  basicAllowance: { bands: PbbBand[]; rounding: number };
  /**
   * 67 kap. 7 § IL. The bands give an *underlag*; the grundavdrag comes off it
   * and the municipal rate is applied to what is left, so the credit is worth
   * more in an expensive municipality than a cheap one.
   */
  jobTaxCredit: { bands: PbbBand[]; taper: { fromPbb: number; rate: number } | null };
  /** 67 kap. 47 §, a small flat-topped reduction on top of everything else */
  earnedIncomeCredit: { rate: number; from: number; cap: number };
  employerRate: number;
  selfEmployed: { socialRate: number };
  regions: SERegion[];
}

/** the grundavdrag the law gives at an income, rounded as the law rounds it */
const allowanceAt = (p: SEParams, income: number) =>
  Math.ceil(alongBands(p.basicAllowance.bands, p.priceBase, income) / p.basicAllowance.rounding) *
  p.basicAllowance.rounding;

/** what the credit is worth once the bands have run out, at a given rate */
const maximumJobTaxCredit = (p: SEParams, municipalRate: number) => {
  const top = 20 * p.priceBase;
  return (alongBands(p.jobTaxCredit.bands, p.priceBase, top) - allowanceAt(p, top)) * municipalRate;
};

const defaultMunicipalRate = (p: SEParams) =>
  (p.regions ?? []).find((r) => r.default)?.municipalRate ?? 0;

const alongBands = (bands: PbbBand[], priceBase: number, income: number) => {
  const x = income / priceBase;
  let lower = 0;
  for (const band of bands) {
    if (band.upTo === null || x <= band.upTo)
      return (band.base + band.rate * (x - lower)) * priceBase;
    lower = band.upTo;
  }
  return 0;
};

function assessSE(p: SEParams, { gross, employmentType, region }: PersonContext<SERegion>) {
  if (gross <= 0) return { social: 0, allowance: 0, taxable: 0, tax: 0, credit: 0 };
  const municipalRate = region?.municipalRate ?? 0;
  const self = employmentType === "self_employed";
  const social = self ? gross * p.selfEmployed.socialRate : 0;
  const earned = Math.max(0, gross - social);

  // Worth knowing before reading the rest: below the skiktgräns the grundavdrag
  // cancels itself out. The municipal tax subtracts it and the jobbskatteavdrag
  // subtracts it again at the same rate, so an employee's bill comes to
  // (arbetsinkomst − the credit's underlag) × the municipal rate whatever the
  // allowance is. Where it does bite is the state tax, which is charged on
  // income after it — and at the ends, where the credit is floored or capped.
  const ga = p.basicAllowance;
  const allowance =
    Math.ceil(alongBands(ga.bands, p.priceBase, earned) / ga.rounding) * ga.rounding;
  const taxable = Math.max(0, earned - allowance);
  const municipal = taxable * municipalRate;
  // the skiktgräns is a figure of income after the grundavdrag, which is why
  // the brytpunkt the visitor would recognise is the two of them added up
  const state = Math.max(0, taxable - p.stateThreshold) * p.stateRate;

  const jt = p.jobTaxCredit;
  const taper = jt.taper
    ? Math.max(0, earned - jt.taper.fromPbb * p.priceBase) * jt.taper.rate
    : 0;
  const job = Math.max(
    0,
    (alongBands(jt.bands, p.priceBase, earned) - allowance) * municipalRate - taper,
  );
  const ei = p.earnedIncomeCredit;
  const onEarnings = Math.min(ei.cap, Math.max(0, taxable - ei.from) * ei.rate);

  const credit = Math.min(municipal + state, job + onEarnings);
  return { social, allowance, taxable, tax: municipal + state - credit, credit };
}

const calcSE = perPerson({
  assess: assessSE,
  household: (p, { grossTotal, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax),
      contributions:
        social > 0 ? [{ name: "Egenavgifter (self-employed)", amount: social }] : [],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        ...(social > 0
          ? [{ label: "Social contributions", amount: social, kind: "deduction" as const }]
          : []),
        { label: "Grundavdrag", amount: -total((x) => x.allowance) || 0 },
        { label: "Taxable income after the basic allowance", amount: total((x) => x.taxable) },
        { label: "Jobbskatteavdrag & skattereduktion", amount: -total((x) => x.credit) || 0 },
      ],
    };
  },
});

const seRegions: SERegion[] = [
  {
    code: "AVG",
    name: "National average (32.41%)",
    default: true,
    municipalRate: 0.3241,
  },
  {
    code: "STO",
    name: "Stockholm (30.60%)",
    municipalRate: 0.306,
    note: municipalNote("Stockholm municipality", "Kommunalskatt including the regional part"),
  },
  {
    code: "GOT",
    name: "Gothenburg (32.60%)",
    municipalRate: 0.326,
    note: municipalNote("Gothenburg municipality", "Kommunalskatt including the regional part"),
  },
];

// 63 kap. 3 §: flat, then climbing a fifth of every krona, then a plateau, then
// withdrawn a tenth of every krona to a floor. The same five bands in price
// base amounts reproduce every grundavdrag Skatteverket publishes, in both
// years — which is what a system indexed by one number looks like.
const seBasicAllowanceBands: PbbBand[] = [
  { upTo: 0.99, base: 0.423, rate: 0 },
  { upTo: 2.72, base: 0.423, rate: 0.2 },
  { upTo: 3.11, base: 0.77, rate: 0 },
  { upTo: 7.88, base: 0.77, rate: -0.1 },
  { upTo: null, base: 0.293, rate: 0 },
];

const seParams: SEParams = {
  stateRate: 0.2,
  stateThreshold: 625800,
  priceBase: 58800,
  basicAllowance: { bands: seBasicAllowanceBands, rounding: 100 },
  jobTaxCredit: {
    bands: [
      { upTo: 0.91, base: 0, rate: 1 },
      { upTo: 3.24, base: 0.91, rate: 0.3874 },
      { upTo: 8.08, base: 1.813, rate: 0.199 },
      { upTo: null, base: 2.776, rate: 0 },
    ],
    // the withdrawal at the top was abolished with effect from 2025
    taper: null,
  },
  earnedIncomeCredit: { rate: 0.0075, from: 40000, cap: 1500 },
  employerRate: 0.3142,
  selfEmployed: { socialRate: 0.2897 },
  regions: seRegions,
};

// Two of the three moved between the years: the national average by four
// hundredths of a point, and Stockholm by the 24 öre the city added to its own
// rate in 2025. Gothenburg's 32.60% is the same figure in both.
const seRegions2024: SERegion[] = seRegions.map((r) => {
  if (r.code === "AVG") return { ...r, name: "National average (32.37%)", municipalRate: 0.3237 };
  if (r.code === "STO") return { ...r, name: "Stockholm (30.36%)", municipalRate: 0.3036 };
  return r;
});

// 2024: a smaller price base amount, a lower skiktgräns, a jobbskatteavdrag
// that climbed more slowly above 3.24 price base amounts and stopped lower —
// and was still withdrawn again at the very top.
const seParams2024: SEParams = {
  ...seParams,
  stateThreshold: 598500,
  priceBase: 57300,
  jobTaxCredit: {
    bands: [
      { upTo: 0.91, base: 0, rate: 1 },
      { upTo: 3.24, base: 0.91, rate: 0.3874 },
      { upTo: 8.08, base: 1.813, rate: 0.1643 },
      { upTo: null, base: 2.608, rate: 0 },
    ],
    taper: { fromPbb: 13.54, rate: 0.03 },
  },
  regions: seRegions2024,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "SE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Anställd (kommunal- och statlig skatt)",
    params: seParams,
    sourceName: "Skatteverket — belopp och procent, inkomstår 2025",
    sourceUrl: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2025.4.262c54c219391f2e96342eb.html",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Municipal tax defaults to the national average; picking a municipality applies its own rate.",
      "The grundavdrag and the jobbskatteavdrag are computed from their statutory bands in price base amounts; both are for someone under 66 at the start of the year, and the higher amounts for the over-66s are not modeled.",
      "The employee's 7% pension contribution is fully credited against tax in practice and is therefore not shown.",
      "Church fee and burial fee are separate levies and are not included in the municipal rate.",
      "Figures are in Swedish krona.",
    ],
  },
  {
    countryCode: "SE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Enskild firma (egenavgifter)",
    params: seParams,
    sourceName: "Skatteverket — belopp och procent, inkomstår 2025",
    sourceUrl: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2025.4.262c54c219391f2e96342eb.html",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Egenavgifter at the standard rate on profit; the reduced rate for new businesses is not modeled.",
      "Periodiseringsfond and expansionsfond, which most sole traders use to smooth profit, are not modeled.",
      "Both reliefs are read off profit after egenavgifter, which is the income the assessment is actually made on.",
    ],
  },
];

export const SE: CountryModule = {
  country: { code: "SE", name: "Sweden", currency: "SEK", flag: "🇸🇪", active: true },
  calculator: calcSE,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": seParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: bothTypes(
        "https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html",
      ),
      sourceName: bothTypes("Skatteverket — belopp och procent, inkomstår 2024"),
      notes: {
        "": [
          "The jobbskatteavdrag climbed at 16.43% rather than 19.9% above 3.24 price base amounts in 2024, stopped at 2.608 rather than 2.776, and was still withdrawn again at 3% of income over 13.54 price base amounts — a taper abolished from 2025.",
          "Every krona figure follows the price base amount, which was 57,300 in 2024; the grundavdrag's own bands, written in multiples of it, are the same in both years.",
        ],
      },
    }),
  ],
  content: {
    regionLabel: "Municipality",
    mechanism: {
      employee: [
        "Most Swedish income tax is municipal and roughly flat — around 32%, varying by a few points between municipalities.",
        "The state adds 20% only on income above the skiktgräns, which is a figure of income after the grundavdrag — so the gross salary where it starts biting, the brytpunkt, is the two of them added together.",
        "Two things soften the flat rate: the grundavdrag, a basic allowance that climbs with income to a plateau and is then withdrawn again to a floor, and the jobbskatteavdrag, a credit on earned income. Both are written as steps of the prisbasbelopp, so one indexed number moves the whole system each year.",
        "The jobbskatteavdrag used to be withdrawn again at the very top. From 2025 it is not, so the highest earners keep it in full.",
        "Employer contributions of 31.42% sit on top of gross and are where much of Sweden's tax actually lands.",
      ],
      self_employed: [
        "A sole trader pays egenavgifter on profit instead of employer contributions, then the same municipal and state tax.",
        "The profit-smoothing funds that most Swedish sole traders use are not modeled here.",
      ],
    },
    bracketTable: (params, et, regionCode) => {
      const p = params as SEParams;
      const region = selectRegion((p.regions ?? []) as SERegion[], regionCode);
      return {
        title: "Rates",
        rows: [
          { range: `municipal (${region?.name ?? "average"})`, rate: pc(region?.municipalRate ?? 0, 2) },
          { range: `state tax above ${sek(p.stateThreshold)}`, rate: pc(p.stateRate) },
        ],
        note: "Municipal tax applies after the grundavdrag; state tax applies to earned income.",
      };
    },
    parameters: (params, et) => {
      const p = params as SEParams;
      return [
        { label: "State tax threshold", value: sek(p.stateThreshold) },
        { label: "Prisbasbelopp", value: sek(p.priceBase) },
        {
          label: "Grundavdrag",
          value: `${sek(allowanceAt(p, 0))} rising to ${sek(allowanceAt(p, 3 * p.priceBase))}, then back to ${sek(allowanceAt(p, 9 * p.priceBase))}`,
        },
        {
          label: "Jobbskatteavdrag (max)",
          value: sek(Math.round(maximumJobTaxCredit(p, defaultMunicipalRate(p)))),
        },
        { label: "Skattereduktion för förvärvsinkomster", value: sek(p.earnedIncomeCredit.cap) },
        ...(et === "employee"
          ? [{ label: "Employer contributions", value: pc(p.employerRate, 2) }]
          : [{ label: "Egenavgifter", value: pc(p.selfEmployed.socialRate, 2) }]),
      ];
    },
  },
};
