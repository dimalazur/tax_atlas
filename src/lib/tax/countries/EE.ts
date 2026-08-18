import type {
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { eur, pc } from "./format";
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
  selfEmployed: { socialRate: number };
}

const eeExemption = (p: EEParams["basicExemption"], income: number) => {
  if (income <= p.phaseOutFrom) return p.max;
  if (income >= p.phaseOutTo) return 0;
  return p.max * (1 - (income - p.phaseOutFrom) / (p.phaseOutTo - p.phaseOutFrom));
};

function calcEEPerson(p: EEParams, gross: number, employmentType: string) {
  if (gross <= 0) return { social: 0, taxable: 0, tax: 0, exemption: 0 };
  const self = employmentType === "self_employed";
  const social = self
    ? gross * p.selfEmployed.socialRate
    : gross * (p.unemploymentRate + p.pensionRate);
  const earned = Math.max(0, gross - social);
  const exemption = eeExemption(p.basicExemption, earned);
  const taxable = Math.max(0, earned - exemption);
  return { social, taxable, tax: taxable * p.rate, exemption };
}

function calcEE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as EEParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcEEPerson(p, input.grossAnnual, input.employmentType),
    ...(married ? [calcEEPerson(p, input.spouseGrossAnnual, input.employmentType)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const social = total((x) => x.social);
  const incomeTax = total((x) => x.tax);
  const contributions = [
    {
      name:
        input.employmentType === "employee"
          ? "Unemployment & funded pension"
          : "Social tax (self-employed)",
      amount: social,
    },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal * (1 + p.employerSocialRate) : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Employee contributions", amount: social, kind: "deduction" as const },
      { label: "Basic exemption", amount: total((x) => x.exemption) },
      { label: "Taxable income", amount: total((x) => x.taxable) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const eeParams: EEParams = {
  rate: 0.22,
  basicExemption: { max: 7848, phaseOutFrom: 14400, phaseOutTo: 25200 },
  unemploymentRate: 0.016,
  pensionRate: 0.02,
  employerSocialRate: 0.338,
  selfEmployed: { socialRate: 0.33 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "EE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Töötaja (22% tulumaks)",
    params: eeParams,
    sourceName: "Maksu- ja Tolliamet",
    sourceUrl: "https://www.emta.ee/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Rate of 22% from 2025; the basic exemption tapers to zero between the statutory bounds.",
      "Employee pays unemployment insurance and the second-pillar pension contribution at the default rate; the raised 4% and 6% options are not modeled.",
      "Social tax of 33% is an employer cost and is shown as such, not deducted from the employee.",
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
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Social tax of 33% is paid by the FIE on business income, with the statutory minimum obligation not enforced.",
      "Business expenses are not deducted.",
    ],
  },
];

export const EE: CountryModule = {
  country: { code: "EE", name: "Estonia", currency: "EUR", flag: "🇪🇪", active: true },
  calculator: calcEE,
  rules: rules2025,
  content: {
    mechanism: {
      employee: [
        "A single 22% rate, raised from 20% in 2025, on income after the basic exemption.",
        "The basic exemption is the only progressive element: worth €7,848 a year at low incomes, it tapers to nothing between €14,400 and €25,200, which produces a steep effective marginal rate in that band.",
        "The employee pays only unemployment insurance and the funded-pension contribution; the 33% social tax is an employer cost, which is why Estonian employer cost is high and employee deductions are small.",
      ],
      self_employed: [
        "A sole trader pays the 33% social tax personally on business income, then 22% income tax on what remains.",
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
          : [{ label: "Social tax (self-paid)", value: pc(p.selfEmployed.socialRate) }]),
      ];
    },
  },
};
