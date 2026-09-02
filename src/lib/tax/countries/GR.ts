import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Greece — a credit that shrinks, and a freelancer who pays a flat sum
// ---------------------------------------------------------------------------

export interface GRCredit {
  /** the credit by number of children, none first */
  amounts: number[];
  reduceFrom: number;
  /** the credit lost for each `reducePer` of income above that */
  reducePer: number;
  reduceBy: number;
  /** the number of children at which the reduction stops applying at all */
  exemptFromChildren: number;
}

export interface GRParams {
  brackets: Bracket[];
  credit: GRCredit;
  employeeRate: number;
  employerRate: number;
  socialCeilingMonthly: number;
  selfEmployed: {
    /** the first insurance class, which is the one most freelancers sit in */
    contributionMonthly: number;
    /** the unemployment contribution charged on top of every class */
    unemploymentMonthly: number;
  };
}

function creditAt(c: GRCredit, children: number, income: number): number {
  const amount = c.amounts[Math.min(children, c.amounts.length - 1)];
  if (children >= c.exemptFromChildren) return amount;
  const lost = (Math.max(0, income - c.reduceFrom) / c.reducePer) * c.reduceBy;
  return Math.max(0, amount - lost);
}

interface GRPerson {
  social: number;
  taxable: number;
  tax: number;
  underCeiling: number;
}

function assessGR(p: GRParams, { gross, employmentType, children }: PersonContext): GRPerson {
  const nothing = { social: 0, taxable: 0, tax: 0, underCeiling: 0 };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const se = p.selfEmployed;
  const ceiling = p.socialCeilingMonthly * 12;

  // A freelancer's contribution is not a rate at all: it is whichever of the
  // six classes was chosen, twelve times. Above about €25,000 of income that
  // makes a Greek freelancer's contribution far smaller than an employee's on
  // the same money, which is most of what the two regimes differ by.
  const social = self
    ? (se.contributionMonthly + se.unemploymentMonthly) * 12
    : Math.min(gross, ceiling) * p.employeeRate;

  const taxable = Math.max(0, gross - social);
  const tax = progressiveTax(p.brackets, taxable);
  return {
    social,
    taxable,
    // the credit belongs to employment and pension income; business income
    // meets the scale without it
    tax: self ? tax : Math.max(0, tax - creditAt(p.credit, children, taxable)),
    underCeiling: Math.min(gross, ceiling),
  };
}

const calcGR = perPerson<GRParams, GRPerson>({
  assess: assessGR,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "Social insurance (e-EFKA)"
              : "Social insurance (e-EFKA, first class)",
          amount: social,
        },
      ],
      employerCost: grossTotal + total((x) => x.underCeiling) * p.employerRate,
      steps: [
        { label: "Social insurance", amount: social, kind: "deduction" },
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

const grParams: GRParams = {
  brackets: [
    { upTo: 10000, rate: 0.09 },
    { upTo: 20000, rate: 0.22 },
    { upTo: 30000, rate: 0.28 },
    { upTo: 40000, rate: 0.36 },
    { upTo: null, rate: 0.44 },
  ],
  credit: {
    amounts: [777, 900, 1120, 1340, 1580, 1780],
    reduceFrom: 12000,
    reducePer: 1000,
    reduceBy: 20,
    exemptFromChildren: 5,
  },
  // both sides cut by half a point each from 1 January 2025
  employeeRate: 0.13367,
  employerRate: 0.2179,
  socialCeilingMonthly: 7572.62,
  selfEmployed: { contributionMonthly: 244.65, unemploymentMonthly: 10 },
};

// 2024, before the one-point cut in contributions and before the classes and
// the ceiling were raised by the 2.7% price index.
const grParams2024: GRParams = {
  ...grParams,
  employeeRate: 0.13867,
  employerRate: 0.2229,
  socialCeilingMonthly: 7373.53,
  selfEmployed: { ...grParams.selfEmployed, contributionMonthly: 238.22 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "GR",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Μισθωτή εργασία (κλίμακα 9–44%)",
    params: grParams,
    sourceName: "ΑΑΔΕ — εγχειρίδιο ερωτήσεων-απαντήσεων φορολογίας εισοδήματος (κλίμακα 9–44% και μείωση φόρου 777 €)",
    sourceUrl:
      "https://www.aade.gr/sites/default/files/2026-05/egxeiridio_erotiseon_apantiseon_forologias_may_2026_0.pdf",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The tax credit is reduced continuously — €20 for each €1,000 of taxable income above €12,000 — rather than in whole steps of a thousand.",
      "The credit is claimed once per household against the children it has; a household with five or more children keeps it in full whatever it earns.",
      "Contributions are taken at the rates in force from 1 January 2025, after the one-point cut split evenly between the two sides.",
      "Contributions stop at the maximum insurable earnings on both sides of the payslip, and are deducted before the scale is applied.",
      "The rates are those for an ordinary private-sector employee with no heavy or hazardous classification.",
    ],
  },
  {
    countryCode: "GR",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Ελεύθερος επαγγελματίας (1η ασφαλιστική κατηγορία)",
    params: grParams,
    sourceName: "e-ΕΦΚΑ, εγκύκλιος 2/2025 — ασφαλιστικές κατηγορίες μη μισθωτών για το 2025",
    sourceUrl:
      "https://www.e-efka.gov.gr/sites/default/files/2025-01/%CE%95%CE%B3%CE%BA%CF%8D%CE%BA%CE%BB%CE%B9%CE%BF%CF%82%202-2025.pdf",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The first of the six insurance classes is taken, plus the €10 monthly unemployment contribution charged on top of every class; a freelancer may choose any higher class.",
      "Auxiliary and lump-sum insurance, compulsory for some professions and for those first insured after 2021, is not included.",
      "Income entered is business income: expenses other than the contributions are assumed already deducted.",
      "The tax credit is not applied — Greek law grants it to employment and pension income, not to business income.",
      "The presumed minimum income for the self-employed, which taxes a freelancer on a floor derived from the minimum wage and years in business, is not modeled; a household below that floor would pay more than shown here.",
    ],
  },
];

export const GR: CountryModule = {
  country: { code: "GR", name: "Greece", currency: "EUR", flag: "🇬🇷", active: true },
  calculator: calcGR,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": grParams2024 }, {
      verifiedAt: "2026-08-31",
      // what moved into 2024 is entirely contributions — the scale and the credit
      // did not — so both rules are pinned to the circulars that set them, and
      // both are named for the agency that issued those
      source: {
        employee: {
          url: "https://www.e-efka.gov.gr/el/egkyklioi-kai-genika-eggrapha/egkyklios-5-31012024",
          name: "e-ΕΦΚΑ, εγκύκλιος 5/2024",
        },
        self_employed: {
          url: "https://www.e-efka.gov.gr/el/egkyklioi-kai-genika-eggrafa/egkyklios-4-30012024",
          name: "e-ΕΦΚΑ, εγκύκλιος 4/2024",
        },
      },
      notes: {
        "": [
          "Contributions are 2024's, a point higher in total than 2025's: the half-point cut on each side is the healthcare reduction that circular 38/2024 set for 1 January 2025.",
          "The classes and the ceiling are 2024's, both raised by the 3.46% price index that governed the year; the scale and the tax credit did not move between the two years.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "Five bands from 9% to 44%, and the top one starts at €40,000 — so Greek marginal rates reach their maximum on a salary that is middling by Western European standards.",
        "There is no allowance, only a credit: €777 with no children, rising to €1,780 with five, and it shrinks by €20 for every €1,000 of income above €12,000 until it is gone at about €51,000.",
        "Contributions are 13.367% for the employee and 21.79% for the employer after the one-point cut of January 2025, both stopping at €7,572.62 of monthly earnings.",
      ],
      self_employed: [
        "A freelancer does not pay a percentage. e-EFKA charges a fixed monthly sum from one of six classes — €254.65 in the first, including the unemployment contribution — whatever the business earned.",
        "That makes contributions crushing on a small practice and remarkably light on a large one: the same €3,055.80 a year is owed on €15,000 of income as on €150,000.",
        "The income tax credit does not extend to business income, so a freelancer meets the 9-to-44% scale with nothing taken off the tax itself.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax",
      rows: bracketRows((params as GRParams).brackets, eur),
      note: "Applied after contributions; a credit is then set against the tax for employment income.",
    }),
    parameters: (params, et) => {
      const p = params as GRParams;
      const se = p.selfEmployed;
      return [
        ...(et === "employee"
          ? [
              { label: "Tax credit (no children)", value: eur(p.credit.amounts[0]) },
              {
                label: "Credit with 1 / 2 / 3 children",
                value: p.credit.amounts.slice(1, 4).map(eur0).join(" / "),
              },
              { label: "Credit shrinks above", value: eur0(p.credit.reduceFrom) },
              { label: "Employee contributions", value: pc(p.employeeRate, 3) },
              { label: "Employer contributions", value: pc(p.employerRate, 2) },
              {
                label: "Maximum insurable earnings",
                value: `${eur(p.socialCeilingMonthly)} / month`,
              },
            ]
          : [
              {
                label: "Contribution (first class)",
                value: `${eur(se.contributionMonthly)} / month`,
              },
              {
                label: "Unemployment contribution",
                value: `${eur(se.unemploymentMonthly)} / month`,
              },
              {
                label: "Total charged for the year",
                value: eur((se.contributionMonthly + se.unemploymentMonthly) * 12),
              },
            ]),
      ];
    },
  },
};
