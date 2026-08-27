import type {
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { bgn, pc } from "./format";
import { priorYear } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Bulgaria — a 10% flat rate with capped contributions
// ---------------------------------------------------------------------------

export interface BGParams {
  rate: number;
  employeeSocialRate: number;
  socialCeilingMonthly: number;
  employerRate: number;
  /** annual taxable-income relief for the first, second, third-and-later child */
  childRelief: number[];
  selfEmployed: { socialRate: number; expenseRate: number };
}

function calcBG(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as BGParams;
  const married = input.maritalStatus === "married";
  const self = input.employmentType === "self_employed";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const ceiling = p.socialCeilingMonthly * 12;

  const socialOf = (gross: number) =>
    gross <= 0
      ? 0
      : self
        ? Math.min(gross * (1 - p.selfEmployed.expenseRate), ceiling) * p.selfEmployed.socialRate
        : Math.min(gross, ceiling) * p.employeeSocialRate;

  const social = socialOf(input.grossAnnual) + (married ? socialOf(input.spouseGrossAnnual) : 0);
  const relief = input.children > 0 ? p.childRelief[Math.min(input.children - 1, p.childRelief.length - 1)] : 0;
  const earned = self ? grossTotal * (1 - p.selfEmployed.expenseRate) : grossTotal;
  const taxable = Math.max(0, earned - social - relief);
  const incomeTax = taxable * p.rate;

  const contributions = [
    { name: self ? "Social & health (self-insured)" : "Social & health insurance", amount: social },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: self ? null : grossTotal * (1 + p.employerRate),
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social & health insurance", amount: social, kind: "deduction" as const },
      { label: "Taxable income", amount: taxable },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const bgParams: BGParams = {
  rate: 0.1,
  employeeSocialRate: 0.1378,
  // the ceiling in force from 1 April 2025; it stood at BGN 3,750 until then
  socialCeilingMonthly: 4130,
  employerRate: 0.1892,
  childRelief: [6000, 12000, 18000],
  selfEmployed: { socialRate: 0.278, expenseRate: 0.25 },
};

// The ceiling stood at BGN 3,750 for the whole of 2024; it was 1 April 2025
// that moved it.
const bgParams2024: BGParams = {
  ...bgParams,
  socialCeilingMonthly: 3750,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "BG",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Трудов договор (плосък данък 10%)",
    params: bgParams,
    sourceName: "Национална агенция за приходите",
    sourceUrl: "https://nra.bg/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Employee social and health contributions applied at the combined rate up to the maximum insurable income.",
      "Child tax relief is applied as a deduction from the annual taxable base, claimed once per household.",
      "Figures are in Bulgarian lev, which is pegged to the euro.",
      "The maximum insurable income rose from BGN 3,750 to BGN 4,130 on 1 April 2025; a rule that holds one ceiling for the year carries the later one.",
    ],
  },
  {
    countryCode: "BG",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Свободна професия (10%)",
    params: bgParams,
    sourceName: "Национална агенция за приходите",
    sourceUrl: "https://nra.bg/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Statutory 25% lump-sum expense recognition for liberal professions.",
      "Self-insured contributions on the declared base up to the maximum insurable income; the statutory minimum base is not enforced.",
    ],
  },
];

export const BG: CountryModule = {
  country: { code: "BG", name: "Bulgaria", currency: "BGN", flag: "🇧🇬", active: true },
  calculator: calcBG,
  rules: [...rules2025, ...priorYear(rules2025, { "": bgParams2024 })],
  content: {
    mechanism: {
      employee: [
        "One rate: 10% of income after contributions, the lowest headline rate in the European Union.",
        "Employee social and health contributions of 13.78% are capped at the maximum insurable income, so the effective rate falls as pay rises — the opposite of a progressive system.",
        "Children give a deduction from the annual taxable base, claimed once per household and worth several hundred lev per child.",
      ],
      self_employed: [
        "Liberal professions deduct 25% of revenue as statutory expenses before tax and contributions, leaving an effective rate well below 10%.",
        "Contributions are paid on a declared base up to the same ceiling.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income", rate: pc((params as BGParams).rate) }],
      note: "Applied after social and health contributions.",
    }),
    parameters: (params, et) => {
      const p = params as BGParams;
      return [
        {
          label: et === "employee" ? "Social & health (employee)" : "Self-insured contributions",
          value: pc(et === "employee" ? p.employeeSocialRate : p.selfEmployed.socialRate, 2),
        },
        { label: "Maximum insurable income", value: `${bgn(p.socialCeilingMonthly)} / month` },
        { label: "Child relief (1st / 2nd / 3rd+)", value: p.childRelief.map(bgn).join(" / ") },
        ...(et === "employee"
          ? [{ label: "Employer contributions", value: pc(p.employerRate, 2) }]
          : [{ label: "Statutory expenses", value: pc(p.selfEmployed.expenseRate) }]),
      ];
    },
  },
};
