import type { RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { eur, pc } from "./format";
import { priorYear } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Estonia — one rate, with a basic exemption that tapers away
// ---------------------------------------------------------------------------

export interface EEParams {
  rate: number;
  basicExemption: { max: number; phaseOutFrom: number; phaseOutTo: number };
  unemploymentRate: number;
  pensionRate: number;
  employerSocialRate: number;
  selfEmployed: {
    socialRate: number;
    /** the base the obligation is never charged on less than: the monthly rate, twelve times */
    minimumBaseAnnual: number;
    /** nor on more than: ten minimum wages a month, twelve months */
    maximumBaseAnnual: number;
  };
}

const eeExemption = (p: EEParams["basicExemption"], income: number) => {
  if (income <= p.phaseOutFrom) return p.max;
  if (income >= p.phaseOutTo) return 0;
  return p.max * (1 - (income - p.phaseOutFrom) / (p.phaseOutTo - p.phaseOutFrom));
};

function assessEE(p: EEParams, { gross, employmentType }: PersonContext) {
  if (gross <= 0) return { social: 0, taxable: 0, tax: 0, exemption: 0 };
  const self = employmentType === "self_employed";
  const se = p.selfEmployed;
  const social = self
    ? Math.min(Math.max(gross, se.minimumBaseAnnual), se.maximumBaseAnnual) * se.socialRate
    : gross * (p.unemploymentRate + p.pensionRate);
  const earned = Math.max(0, gross - social);

  // The taper runs on aastatulu, which is the income itself: a salary before
  // the unemployment premium and the pension contribution are taken out of it,
  // and a sole trader's business income after the social tax, since that is a
  // business expense. So the two employment types read it off different
  // figures, and the law is what makes them different.
  const exemption = eeExemption(p.basicExemption, self ? earned : gross);
  const taxable = Math.max(0, earned - exemption);
  return { social, taxable, tax: taxable * p.rate, exemption };
}

const calcEE = perPerson({
  assess: assessEE,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "Unemployment & funded pension"
              : "Social tax (self-employed)",
          amount: social,
        },
      ],
      employerCost: grossTotal * (1 + p.employerSocialRate),
      steps: [
        { label: "Employee contributions", amount: social, kind: "deduction" },
        { label: "Basic exemption", amount: total((x) => x.exemption) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

const eeParams: EEParams = {
  rate: 0.22,
  basicExemption: { max: 7848, phaseOutFrom: 14400, phaseOutTo: 25200 },
  unemploymentRate: 0.016,
  pensionRate: 0.02,
  employerSocialRate: 0.338,
  selfEmployed: {
    socialRate: 0.33,
    // 12 × the €820 monthly rate the minimum obligation is set by
    minimumBaseAnnual: 9840,
    // and 10 × 12 × the €886 minimum wage, which stops it
    maximumBaseAnnual: 106320,
  },
};

// 2024 was the last year of the 20% flat rate.
const eeParams2024: EEParams = {
  ...eeParams,
  rate: 0.2,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "EE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Töötaja (tulumaks)",
    params: eeParams,
    sourceName: "Maksu- ja Tolliamet",
    sourceUrl: "https://www.emta.ee/",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The basic exemption tapers on the salary itself, before the unemployment premium and the pension contribution come out of it, which is what aastatulu means.",
      "Employee pays unemployment insurance and the second-pillar pension contribution at the default rate; the 4% and 6% options are not modeled.",
      "Social tax of 33% is an employer cost and is shown as such, not deducted from the employee; the minimum monthly obligation an employer owes on a full-time contract is not applied.",
    ],
  },
  {
    countryCode: "EE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "FIE (füüsilisest isikust ettevõtja)",
    params: eeParams,
    sourceName: "Maksu- ja Tolliamet",
    sourceUrl: "https://www.emta.ee/",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Social tax of 33% is paid by the FIE on business income, on a base lifted to the statutory minimum and stopped at the statutory maximum.",
      "Income entered is business income: expenses other than the social tax are assumed already deducted.",
      "A FIE who has joined the funded pension pays that contribution too; it is not modeled.",
    ],
  },
];

export const EE: CountryModule = {
  country: { code: "EE", name: "Estonia", currency: "EUR", flag: "🇪🇪", active: true },
  calculator: calcEE,
  rules: [...rules2025, ...priorYear(rules2025, { "": eeParams2024 })],
  content: {
    mechanism: {
      employee: [
        "A single flat rate — 22% from 2025, and 20% before that — on income after the basic exemption.",
        "The basic exemption is the only progressive element: worth €7,848 a year at low incomes, it tapers to nothing between €14,400 and €25,200, which produces a steep effective marginal rate in that band.",
        "The employee pays only unemployment insurance and the funded-pension contribution; the 33% social tax is an employer cost, which is why Estonian employer cost is high and employee deductions are small.",
      ],
      self_employed: [
        "A sole trader pays the 33% social tax personally on business income, then the same flat income tax on what remains.",
        "That base is bounded at both ends: never less than the monthly rate the minimum obligation is set by, and never more than ten minimum wages a month — so a small business income carries a heavier rate than it looks, and a large one a lighter.",
        "That makes the self-employed burden markedly heavier than the employee's, before any business expenses.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income above the basic exemption", rate: pc((params as EEParams).rate) }],
    }),
    parameters: (params, et) => {
      const p = params as EEParams;
      return [
        { label: "Basic exemption (maximum)", value: eur(p.basicExemption.max) },
        {
          label: "Exemption tapers between",
          value: `${eur(p.basicExemption.phaseOutFrom)} and ${eur(p.basicExemption.phaseOutTo)}`,
        },
        ...(et === "employee"
          ? [
              { label: "Unemployment insurance", value: pc(p.unemploymentRate, 1) },
              { label: "Funded pension", value: pc(p.pensionRate) },
              { label: "Employer social tax", value: pc(p.employerSocialRate, 1) },
            ]
          : [
              { label: "Social tax (self-paid)", value: pc(p.selfEmployed.socialRate) },
              {
                label: "Social tax base",
                value: `${eur(p.selfEmployed.minimumBaseAnnual)} to ${eur(p.selfEmployed.maximumBaseAnnual)}`,
              },
            ]),
      ];
    },
  },
};
