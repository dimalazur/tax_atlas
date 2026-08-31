import { progressiveTax } from "../brackets";
import type {
  Bracket,
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { eur, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Ireland — rate bands and credits, with USC and PRSI alongside
// ---------------------------------------------------------------------------

export interface IEParams {
  standardRate: number;
  higherRate: number;
  band: {
    single: number;
    married: number;
    secondEarnerIncrease: number;
    /** s.462B widens a lone parent's band alongside the credit it comes with */
    childCarerIncrease: number;
  };
  credits: {
    personal: number;
    marriedPersonal: number;
    employee: number;
    /** s.472(4): the employee credit is capped at this share of the pay it is earned on */
    earnedShareCap: number;
    /** s.462B, to the parent a child lives with */
    childCarer: number;
    /** s.466A, to a jointly assessed couple where one of them cares for a child */
    homeCarer: { amount: number; incomeLimit: number; taperRate: number };
  };
  usc: Bracket[];
  uscExemption: number;
  prsi: {
    rate: number;
    /** no employee PRSI at or below this much a week */
    weeklyThreshold: number;
    /** and a credit above it, withdrawn evenly until it is gone */
    credit: { weekly: number; goneAtWeekly: number };
  };
  employerPrsi: { rate: number; lowerRate: number; weeklyThreshold: number };
  selfEmployed: {
    /** s.472AB, standing in for the employee credit and capped the same way */
    earnedIncomeCredit: number;
    /** Class S: no liability at all under this much income */
    incomeFloor: number;
    /** and never less than this above it, however small the income */
    minimumPrsi: number;
    /** s.531AN(2): 3 points more USC on self-assessed income over the threshold */
    uscSurchargeRate: number;
    uscSurchargeThreshold: number;
  };
}

const WEEKS = 52;

/**
 * PRSI is charged by the week and not by the year, and the bottom of the scale
 * is where that matters: nothing at all up to the threshold, then the full rate
 * on the whole of the pay, less a credit that is itself withdrawn evenly over
 * the next few euro. Charging the flat rate on an annual figure instead
 * overstates what a low-paid week actually costs.
 */
const employeePrsi = (p: IEParams, gross: number) => {
  const weekly = gross / WEEKS;
  if (weekly <= p.prsi.weeklyThreshold) return 0;
  const { weekly: full, goneAtWeekly } = p.prsi.credit;
  const credit =
    weekly >= goneAtWeekly
      ? 0
      : (full * (goneAtWeekly - weekly)) / (goneAtWeekly - p.prsi.weeklyThreshold);
  return Math.max(0, weekly * p.prsi.rate - credit) * WEEKS;
};

function calcIE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as IEParams;
  const married = input.maritalStatus === "married";
  const employee = input.employmentType === "employee";
  const spouse = married ? input.spouseGrossAnnual : 0;
  const grossTotal = input.grossAnnual + spouse;
  const earners = [input.grossAnnual, ...(married ? [spouse] : [])].filter((g) => g > 0);

  const base = married ? p.band.married : p.band.single;
  // s.462B: a lone parent gets both halves of the same relief
  const loneParent = !married && input.children > 0;
  const childCarer = loneParent ? p.credits.childCarer : 0;

  // The credit each earner has for earning is worth at most a fifth of what
  // they earned, which only ever bites on a second income small enough that a
  // fifth of it is under the credit.
  const earnedCredit = employee ? p.credits.employee : p.selfEmployed.earnedIncomeCredit;
  const earned = earners.reduce(
    (a, g) => a + Math.min(earnedCredit, g * p.credits.earnedShareCap),
    0,
  );
  const fixed = (married ? p.credits.marriedPersonal : p.credits.personal) + earned + childCarer;

  // s.466A(6): a couple may take the home carer credit or the band the second
  // income buys them, and not both. Which is worth more depends on how much
  // that second income is, so the couple is priced both ways and keeps the
  // better — the choice Revenue makes for them on the return.
  const carerIncome = Math.min(...(earners.length > 1 ? earners : [0]));
  const hc = p.credits.homeCarer;
  const homeCarer =
    married && input.children > 0
      ? Math.max(0, Math.min(hc.amount, hc.amount - (carerIncome - hc.incomeLimit) * hc.taperRate))
      : 0;
  const secondEarnerBand = married
    ? Math.min(p.band.secondEarnerIncrease, earners.length > 1 ? carerIncome : 0)
    : 0;

  const price = (band: number, credits: number) => {
    const beforeCredits =
      Math.min(grossTotal, band) * p.standardRate +
      Math.max(0, grossTotal - band) * p.higherRate;
    return { band, beforeCredits, credits, tax: Math.max(0, beforeCredits - credits) };
  };
  const options = [
    price(base + (loneParent ? p.band.childCarerIncrease : 0) + secondEarnerBand, fixed),
    ...(homeCarer > 0 ? [price(base, fixed + homeCarer)] : []),
  ];
  const chosen = options.reduce((a, b) => (b.tax < a.tax ? b : a));
  const incomeTax = chosen.tax;

  // USC and PRSI are individual, on each earner's own income
  const se = p.selfEmployed;
  const usc = earners.reduce(
    (a, g) =>
      a +
      (g <= p.uscExemption ? 0 : progressiveTax(p.usc, g)) +
      (employee ? 0 : Math.max(0, g - se.uscSurchargeThreshold) * se.uscSurchargeRate),
    0,
  );
  const prsi = earners.reduce(
    (a, g) =>
      a +
      (employee
        ? employeePrsi(p, g)
        : g < se.incomeFloor
          ? 0
          : Math.max(se.minimumPrsi, g * p.prsi.rate)),
    0,
  );
  const contributions = [
    { name: "Universal Social Charge", amount: usc },
    { name: "PRSI", amount: prsi },
  ];
  const net = grossTotal - incomeTax - sum(contributions);

  const employerPrsi = earners.reduce(
    (a, g) =>
      a +
      g *
        (g / WEEKS <= p.employerPrsi.weeklyThreshold
          ? p.employerPrsi.lowerRate
          : p.employerPrsi.rate),
    0,
  );

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employee ? grossTotal + employerPrsi : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Standard rate band", amount: chosen.band },
      { label: "Tax before credits", amount: chosen.beforeCredits },
      { label: "Tax credits", amount: -chosen.credits || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "USC & PRSI", amount: sum(contributions), kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const ieParams: IEParams = {
  standardRate: 0.2,
  higherRate: 0.4,
  band: { single: 44000, married: 53000, secondEarnerIncrease: 35000, childCarerIncrease: 4000 },
  credits: {
    personal: 2000,
    marriedPersonal: 4000,
    employee: 2000,
    earnedShareCap: 0.2,
    childCarer: 1900,
    homeCarer: { amount: 1950, incomeLimit: 7200, taperRate: 0.5 },
  },
  usc: [
    { upTo: 12012, rate: 0.005 },
    { upTo: 27382, rate: 0.02 },
    { upTo: 70044, rate: 0.03 },
    { upTo: null, rate: 0.08 },
  ],
  uscExemption: 13000,
  // 4.1% to 30 September and 4.2% after it, which over a year evenly paid is
  // the 4.125% Revenue itself publishes for the self-assessed.
  prsi: {
    rate: 0.04125,
    weeklyThreshold: 352,
    credit: { weekly: 12, goneAtWeekly: 424 },
  },
  // and the same blend on the employer's side, where 11.15% and 8.9% each rose
  // a tenth of a point on the same date. The threshold between them is not
  // blended, because a weekly figure between two published ones is not a rule
  // anybody applies: it is the €496 in force from January to September, the
  // €527 of the last quarter being the one the convention leaves behind.
  employerPrsi: { rate: 0.11175, lowerRate: 0.08925, weeklyThreshold: 496 },
  selfEmployed: {
    earnedIncomeCredit: 2000,
    incomeFloor: 5000,
    minimumPrsi: 650,
    uscSurchargeRate: 0.03,
    uscSurchargeThreshold: 100000,
  },
};

// 2024, before Budget 2025 widened the band and raised every credit by €125.
const ieParams2024: IEParams = {
  ...ieParams,
  band: { single: 42000, married: 51000, secondEarnerIncrease: 33000, childCarerIncrease: 4000 },
  credits: {
    ...ieParams.credits,
    personal: 1875,
    marriedPersonal: 3750,
    employee: 1875,
    childCarer: 1750,
    homeCarer: { amount: 1800, incomeLimit: 7200, taperRate: 0.5 },
  },
  usc: [
    { upTo: 12012, rate: 0.005 },
    { upTo: 25760, rate: 0.02 },
    // the year the third band came down from 4.5% to 4%
    { upTo: 70044, rate: 0.04 },
    { upTo: null, rate: 0.08 },
  ],
  // 4% to 30 September and 4.1% after it: the 4.025% Revenue publishes for the
  // 2024 self-assessed, and the same quarter-weighted blend on the employer's
  // 11.05%/11.15% and 8.8%/8.9%. The threshold between the employer's two
  // rates is the €441 that held for nine of the year's twelve months, not the
  // €496 of the last three.
  prsi: { ...ieParams.prsi, rate: 0.04025 },
  employerPrsi: { rate: 0.11075, lowerRate: 0.08825, weeklyThreshold: 441 },
  // and the minimum Class S contribution the same way: €500 until 30 September
  // and €650 after it come to the €537.50 the year's own guide names
  selfEmployed: { ...ieParams.selfEmployed, earnedIncomeCredit: 1875, minimumPrsi: 537.5 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "IE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "PAYE employee",
    params: ieParams,
    sourceName: "Revenue Commissioners — tax rates, bands and reliefs",
    sourceUrl:
      "https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Joint assessment for married couples, with the standard rate band widened by the lower income up to the transferable limit.",
      "PRSI rose a tenth of a point on 1 October in each of 2024 and 2025, for employee and employer alike; the rate carried is the year's blend of the two, which is what Revenue publishes for the self-assessed.",
      "The weekly earnings above which the employer pays the higher rate moved on the same date; a threshold has no blend, so the rule carries the one that held for nine of the year's twelve months.",
      "PRSI is charged by the week, so an annual salary is assumed paid evenly across the year; a salary earned unevenly meets the weekly threshold and the tapered credit differently.",
      "A lone parent is assumed to be the primary claimant of the Single Person Child Carer Credit, which only one parent may hold.",
      "The Home Carer Credit assumes the lower earner is the one caring for a child; the couple is given whichever is worth more, that credit or the band the second income buys, as the law allows only one of them.",
      "Personal, employee and the two child-related credits are applied; no other credits (rent, medical, tuition) are modeled.",
      "USC charged on each earner's own income, with the low-income exemption; the reduced rates for medical-card holders and the over-70s are not modeled.",
      "Child Benefit is a payment outside the tax system and is not counted.",
    ],
  },
  {
    countryCode: "IE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Self-assessed (Schedule D)",
    params: ieParams,
    sourceName: "Revenue Commissioners — tax rates, bands and reliefs",
    sourceUrl:
      "https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Earned Income Credit replaces the PAYE credit and is capped the same way, at a fifth of the income it is earned on.",
      "Class S PRSI carries the year's blended rate, a minimum annual contribution, and no liability at all below the income floor.",
      "Income entered is reckonable income: business expenses and capital allowances are assumed already deducted.",
    ],
  },
];

export const IE: CountryModule = {
  country: { code: "IE", name: "Ireland", currency: "EUR", flag: "🇮🇪", active: true },
  calculator: calcIE,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": ieParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: {
        self_employed:
          "https://assets.gov.ie/290551/43f9992f-04fb-4094-9a1a-06ef7f5e9ce4.pdf",
      },
      sourceName: {
        self_employed: "Department of Social Protection — PRSI contribution rates and user guide (SW14) 2024",
      },
      notes: {
        "": [
          "2024's blend is the 4.025% its own SW14 publishes for the self-assessed, and its minimum Class S contribution the €537.50 that guide names; the employer's threshold that year is the €441 that held until 1 October, when it rose to €496.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "Only two rates — 20% up to the standard rate band and 40% above — but the band, not the rate, is what decides your bill.",
        "Tax credits are subtracted from the tax itself: everyone gets the personal credit, and employees get the PAYE credit on top, which together cancel the tax on the first €20,000 outright in 2025, and on a little less before that.",
        "A married couple is assessed jointly and gets a wider band, widened further by the lower income up to a transferable limit — one-earner couples gain the most.",
        "Children reach an Irish household through the credits rather than the band: a lone parent gets the Single Person Child Carer Credit and a wider band with it, and a couple where one of them stays home gets the Home Carer Credit instead of the band a second income would have bought.",
        "Two separate charges sit beside income tax: the USC on almost all income, and PRSI — which looks flat and is not. PRSI is charged by the week, nothing at all below the weekly threshold, and tapered back over the small band above it.",
      ],
      self_employed: [
        "The self-assessed pay the same rates and the same USC, and the PAYE credit is replaced by the Earned Income Credit — which stands at exactly the same figure, so the two regimes agree on most incomes.",
        "Where they part is at the ends: Class S PRSI has a minimum annual contribution and a floor below which nothing is owed, and a 3% USC surcharge lands on self-assessed income above €100,000.",
      ],
    },
    bracketTable: (params) => {
      const p = params as IEParams;
      return {
        title: "Rate bands",
        rows: [
          { range: `up to the standard rate band (${eur(p.band.single)} single)`, rate: pc(p.standardRate) },
          { range: "above the band", rate: pc(p.higherRate) },
        ],
        note: "A married couple's band is wider and rises with the second earner's income.",
      };
    },
    parameters: (params, et) => {
      const p = params as IEParams;
      return [
        { label: "Standard rate band (single)", value: eur(p.band.single) },
        { label: "Standard rate band (married, one earner)", value: eur(p.band.married) },
        { label: "Personal credit", value: `${eur(p.credits.personal)} (${eur(p.credits.marriedPersonal)} married)` },
        {
          label: et === "employee" ? "PAYE credit" : "Earned Income Credit",
          value: `${eur(et === "employee" ? p.credits.employee : p.selfEmployed.earnedIncomeCredit)}, capped at ${pc(p.credits.earnedShareCap)} of the income`,
        },
        { label: "Single Person Child Carer Credit", value: `${eur(p.credits.childCarer)}, band +${eur(p.band.childCarerIncrease)}` },
        {
          label: "Home Carer Credit",
          value: `${eur(p.credits.homeCarer.amount)}, gone at ${eur(p.credits.homeCarer.incomeLimit + p.credits.homeCarer.amount / p.credits.homeCarer.taperRate)} of carer income`,
        },
        { label: "USC rates", value: p.usc.map((b) => pc(b.rate)).join(" / ") },
        { label: "USC exemption below", value: eur(p.uscExemption) },
        { label: "PRSI", value: `${pc(p.prsi.rate, 3)} above ${eur(p.prsi.weeklyThreshold)} a week` },
        ...(et === "employee"
          ? [
              {
                label: "Employer PRSI",
                value: `${pc(p.employerPrsi.rate, 3)} (${pc(p.employerPrsi.lowerRate, 3)} to ${eur(p.employerPrsi.weeklyThreshold)} a week)`,
              },
            ]
          : [
              { label: "Minimum PRSI (Class S)", value: eur(p.selfEmployed.minimumPrsi) },
              {
                label: "USC surcharge",
                value: `${pc(p.selfEmployed.uscSurchargeRate)} above ${eur(p.selfEmployed.uscSurchargeThreshold)}`,
              },
            ]),
      ];
    },
  },
};
