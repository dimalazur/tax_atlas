import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Slovenia — five bands, and two health charges that are not percentages
// ---------------------------------------------------------------------------

/**
 * The general allowance, as the Pravilnik writes it: a flat amount for
 * everybody, and below a threshold a further slice that shrinks by €1.17259 for
 * each euro of income. The two meet within four cents of the threshold, which
 * is the check that the three coefficients belong to the same year.
 */
export interface SIGeneralAllowance {
  flat: number;
  threshold: number;
  extraBase: number;
  extraSlope: number;
}

export interface SIParams {
  brackets: Bracket[];
  generalAllowance: SIGeneralAllowance;
  /** each child's own allowance, first to fifth; a household adds up the ones it has */
  childAllowance: number[];
  employeeRate: number;
  employerRate: number;
  /** long-term care insurance, charged to each side from 1 July 2025 */
  longTermCareRate: number;
  /** the compulsory health charge, a flat monthly sum rather than a share of pay */
  healthLevyMonthly: number;
  selfEmployed: {
    /** both halves of the contribution, since a sole trader is both sides of it */
    rate: number;
    minimumBaseMonthly: number;
    maximumBaseMonthly: number;
  };
}

const generalAllowanceAt = (a: SIGeneralAllowance, income: number) =>
  income > a.threshold ? a.flat : a.flat + (a.extraBase - a.extraSlope * income);

/** the allowances a household's children are worth, added child by child */
const childAllowanceFor = (table: number[], children: number) =>
  table.slice(0, Math.min(children, table.length)).reduce((a, x) => a + x, 0);

interface SIPerson {
  social: number;
  levy: number;
  allowances: number;
  taxable: number;
  tax: number;
}

function assessSI(p: SIParams, { gross, employmentType, children }: PersonContext): SIPerson {
  const nothing = { social: 0, levy: 0, allowances: 0, taxable: 0, tax: 0 };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const se = p.selfEmployed;
  const social = self
    ? Math.min(Math.max(gross, se.minimumBaseMonthly * 12), se.maximumBaseMonthly * 12) *
      (se.rate + 2 * p.longTermCareRate)
    : gross * (p.employeeRate + p.longTermCareRate);

  // The compulsory health charge comes out of net pay rather than off the tax
  // base — the one deduction on a Slovenian payslip the income tax never sees.
  const taxBase = gross - social;
  // What the allowance is measured against is the income the law taxes: a
  // salary before contributions, a trade's profit after them.
  const allowances =
    generalAllowanceAt(p.generalAllowance, self ? taxBase : gross) +
    childAllowanceFor(p.childAllowance, children);
  const taxable = Math.max(0, taxBase - allowances);
  return {
    social,
    levy: p.healthLevyMonthly * 12,
    allowances,
    taxable,
    tax: progressiveTax(p.brackets, taxable),
  };
}

const calcSI = perPerson<SIParams, SIPerson>({
  assess: assessSI,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    const levy = total((x) => x.levy);
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "Social security contributions"
              : "Social security contributions (self-employed)",
          amount: social,
        },
        { name: "Compulsory health charge", amount: levy },
      ],
      employerCost: grossTotal * (1 + p.employerRate + p.longTermCareRate),
      steps: [
        { label: "Social security contributions", amount: social, kind: "deduction" },
        { label: "General & child allowances", amount: total((x) => x.allowances) },
        { label: "Net annual tax base", amount: total((x) => x.taxable) },
        { label: "Compulsory health charge", amount: levy, kind: "deduction" },
      ],
    };
  },
});

const siParams: SIParams = {
  brackets: [
    { upTo: 9210.26, rate: 0.16 },
    { upTo: 27089, rate: 0.26 },
    { upTo: 54178, rate: 0.33 },
    { upTo: 78016.32, rate: 0.39 },
    { upTo: null, rate: 0.5 },
  ],
  generalAllowance: {
    flat: 5260,
    threshold: 16832,
    extraBase: 19736.99,
    extraSlope: 1.17259,
  },
  childAllowance: [2838.3, 3085.52, 5146.39, 7207.26, 9268.12],
  employeeRate: 0.221,
  employerRate: 0.161,
  longTermCareRate: 0.01,
  healthLevyMonthly: 37.17,
  selfEmployed: {
    rate: 0.382,
    minimumBaseMonthly: 1436.95,
    maximumBaseMonthly: 8382.22,
  },
};

// 2024's scale and allowances, before the 5.2% indexation — and before both of
// the health charges moved: the compulsory charge stood at €35 a month, its
// first year, and long-term care insurance did not exist, which is why its rate
// is zero here rather than a smaller number.
//
// The self-employed bounds follow the 2023 average gross wage of €2,220.95 — 60%
// of it below, three and a half times it above — which is €104 and €609 a month
// under the bounds the 2024 average wage sets for 2025.
const siParams2024: SIParams = {
  ...siParams,
  brackets: [
    { upTo: 8755, rate: 0.16 },
    { upTo: 25750, rate: 0.26 },
    { upTo: 51500, rate: 0.33 },
    { upTo: 74160, rate: 0.39 },
    { upTo: null, rate: 0.5 },
  ],
  generalAllowance: {
    flat: 5000,
    threshold: 16000,
    extraBase: 18761.4,
    extraSlope: 1.17259,
  },
  childAllowance: [2698.86, 2934.11, 4894.35, 6854.6, 8814.83],
  longTermCareRate: 0,
  healthLevyMonthly: 35,
  selfEmployed: {
    ...siParams.selfEmployed,
    minimumBaseMonthly: 1332.57,
    maximumBaseMonthly: 7773.33,
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "SI",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Zaposlitev (dohodnina po lestvici)",
    params: siParams,
    sourceName: "Finančna uprava Republike Slovenije",
    sourceUrl:
      "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The increased general allowance is applied on the annual formula against gross employment income, which is the figure the monthly table reads too.",
      "Children are taken in order and each one's own allowance added; a child needing special care, worth €10,285.40 on its own, is not modeled.",
      "Long-term care insurance of 1% on each side took effect on 1 July 2025; a rule that holds one figure for the year carries the rate in force from that date, which overstates the contribution for the first half of it.",
      "The compulsory health charge is €37.17 a month from 1 March 2025, taken out of net pay rather than off the tax base, and is charged per insured adult.",
      "The allowance for a resident under 29 in employment, and the student allowance, are not modeled.",
      "There is no ceiling on Slovenian contributions for an employee, on either side of the payslip.",
    ],
  },
  {
    countryCode: "SI",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Samostojni podjetnik (dejanski odhodki)",
    params: siParams,
    sourceName: "Finančna uprava Republike Slovenije",
    sourceUrl:
      "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is business income: expenses other than the social contributions are assumed already deducted.",
      "The sole trader pays both halves of the contribution — 38.2% plus 2% long-term care — on a base bounded below by 60% of the average wage and above by three and a half times it.",
      "That minimum base is what makes a small Slovenian business expensive: below about €17,000 of profit the contribution is a fixed sum rather than a rate.",
      "The normirani s. p. — flat-rate expenses of 80% with its own cedular tax — is a separate regime and is not modeled here.",
    ],
  },
];

export const SI: CountryModule = {
  country: { code: "SI", name: "Slovenia", currency: "EUR", flag: "🇸🇮", active: true },
  calculator: calcSI,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": siParams2024 }, {
      verifiedAt: "2026-08-31",
      // FURS keeps one page per subject and revises it in place, so neither of
      // these names may claim a year the page does not stand behind — the link
      // is where the year's figures were read, not where they still are.
      source: {
        employee: {
          url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
          name: "FURS — letna odmera dohodnine",
        },
        self_employed: {
          url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/osnove_za_placilo_ter_zneski_prispevkov_za_socialno_varnost/",
          name: "FURS — osnove za plačilo ter zneski prispevkov za socialno varnost",
        },
      },
      notes: {
        "": [
          "Long-term care insurance did not exist in 2024 — it began on 1 July 2025 — so no part of the year carries it.",
          "The compulsory health charge was €35 a month for the whole of 2024, its first year, rather than the €37.17 that took effect on 1 March 2025.",
          "The self-employed contribution bounds are the ones in force from February 2024, which is eleven months of the year and so the figures the mid-year convention takes; they follow the 2023 average gross wage of €2,220.95.",
        ],
      },
    }),
  ],
  content: {
    // long-term care insurance began in July 2025 and no part of 2024 carries
    // it, so the health charges — and every figure the indexation moved — are
    // read off the year's own parameters rather than one year's law
    mechanism: (params, et) => {
      const p = params as SIParams;
      const ltc = p.longTermCareRate > 0;
      if (et === "self_employed")
        return [
          `A sole trader pays both halves of the social contribution — ${pc(p.selfEmployed.rate + 2 * p.longTermCareRate, 1)}${ltc ? " including long-term care" : ""} — and then the same five-band scale on the profit that is left.`,
          `The contribution base is bounded below at 60% of the average wage and above at three and a half times it, so a business earning under about ${eur0(p.selfEmployed.minimumBaseMonthly * 12)} pays a fixed sum rather than a rate, and a very large one stops paying more.`,
          "Because contributions are deductible and the allowance is measured against the profit after them, a small trade can reach a zero tax bill while still owing several thousand euros in contributions.",
        ];
      return [
        `Five bands from 16% to 50%, and the top one starts at ${eur0(p.brackets[3].upTo!)} of tax base — low enough that Slovenia's marginal rate reaches its maximum on a salary many countries would still be taxing in the middle.`,
        `The general allowance is ${eur0(p.generalAllowance.flat)}, but below ${eur0(p.generalAllowance.threshold)} of pay a further slice is added that shrinks by ${eur(p.generalAllowance.extraSlope)} for every euro earned — so through that stretch each extra euro of pay costs its own tax plus 16 to 26% of an allowance disappearing.`,
        ltc
          ? `Two health charges sit outside the percentages: a compulsory ${eur(p.healthLevyMonthly)} a month taken from net pay, and since July 2025 long-term care insurance of ${pc(p.longTermCareRate, 0)} from each side.`
          : `One health charge sits outside the percentages: a compulsory ${eur(p.healthLevyMonthly)} a month taken from net pay. Long-term care insurance arrived only in July 2025, so no part of this year carries it.`,
      ];
    },
    bracketTable: (params) => ({
      title: "Income tax (dohodnina)",
      rows: bracketRows((params as SIParams).brackets, eur),
      note: "Applied to the net annual tax base, after contributions and allowances.",
    }),
    parameters: (params, et) => {
      const p = params as SIParams;
      return [
        { label: "General allowance", value: eur(p.generalAllowance.flat) },
        {
          label: "Increased allowance below",
          value: eur0(p.generalAllowance.threshold),
        },
        {
          label: "Child allowance (1st / 2nd / 3rd)",
          value: p.childAllowance.slice(0, 3).map(eur0).join(" / "),
        },
        { label: "Compulsory health charge", value: `${eur(p.healthLevyMonthly)} / month` },
        ...(et === "employee"
          ? [
              {
                label: "Employee contributions",
                value: pc(p.employeeRate + p.longTermCareRate, 1),
              },
              {
                label: "Employer contributions",
                value: pc(p.employerRate + p.longTermCareRate, 1),
              },
            ]
          : [
              {
                label: "Contributions (both halves)",
                value: pc(p.selfEmployed.rate + 2 * p.longTermCareRate, 1),
              },
              {
                label: "Contribution base",
                value: `${eur0(p.selfEmployed.minimumBaseMonthly)} to ${eur0(p.selfEmployed.maximumBaseMonthly)} / month`,
              },
            ]),
      ];
    },
  },
};
