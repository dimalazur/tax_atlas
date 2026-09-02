import type { RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { eur, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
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

// 2024 was the last year of the 20% flat rate — and the reconstruction carried
// the current year's contribution bases back with it, which the verification
// pass corrected: the monthly rate the minimum obligation is charged on stood
// at €725 rather than €820, and the minimum wage that caps a sole trader's
// obligation at €820 rather than €886.
const eeParams2024: EEParams = {
  ...eeParams,
  rate: 0.2,
  selfEmployed: {
    ...eeParams.selfEmployed,
    minimumBaseAnnual: 8700,
    maximumBaseAnnual: 98400,
  },
};

// The year's own tax-changes notice, which carries the 22% rate, the €7,848
// basic exemption, both unemployment premiums and the 33% social tax with
// its €820 monthly minimum — the rolling rates page now shows 2026's.
const SOURCE = {
  sourceName: "Maksu- ja Tolliamet — 2025. aasta maksumuudatused",
  sourceUrl: "https://www.emta.ee/uudised/2025-aasta-maksumuudatused",
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "EE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Töötaja (tulumaks)",
    params: eeParams,
    ...SOURCE,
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
    ...SOURCE,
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
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": eeParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: bothTypes(
        "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/tax-rates",
      ),
      // The current year has a dated notice to point at; 2024 has none — the
      // board published no `2024-aasta-maksumuudatused` — so this stays on the
      // rolling rates page under a name that claims no year, rather than
      // borrowing the 2025 notice's.
      sourceName: bothTypes("Maksu- ja Tolliamet — tax rates"),
      notes: {
        "": [
          "2024 was the last year of the 20% rate, and the last of the €725 monthly rate the minimum social tax obligation is charged on.",
        ],
      },
    }),
  ],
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
