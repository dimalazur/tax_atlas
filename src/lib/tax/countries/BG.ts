import type {
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { bgn, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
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
  selfEmployed: {
    socialRate: number;
    expenseRate: number;
    /** a declared base under this is lifted to it, however small the income */
    minimumBaseMonthly: number;
  };
}

function calcBG(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as BGParams;
  const married = input.maritalStatus === "married";
  const self = input.employmentType === "self_employed";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const ceiling = p.socialCeilingMonthly * 12;
  const floor = p.selfEmployed.minimumBaseMonthly * 12;

  // Both ends of the insurable income are bounds, not one: a self-insured
  // person's base is lifted to the minimum as readily as it is stopped at the
  // maximum, and the minimum is where most of the range this page is asked
  // about actually sits.
  const baseOf = (gross: number) =>
    self
      ? Math.min(Math.max(gross * (1 - p.selfEmployed.expenseRate), floor), ceiling)
      : Math.min(gross, ceiling);
  const socialOf = (gross: number) =>
    gross <= 0 ? 0 : baseOf(gross) * (self ? p.selfEmployed.socialRate : p.employeeSocialRate);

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
    // the employer is charged on the same insurable income as the employee, so
    // its ceiling stops the employer's contribution too
    employerCostAnnual: self
      ? null
      : grossTotal +
        (baseOf(input.grossAnnual) + (married ? baseOf(input.spouseGrossAnnual) : 0)) *
          p.employerRate,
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
  selfEmployed: { socialRate: 0.278, expenseRate: 0.25, minimumBaseMonthly: 1077 },
};

// Both bounds stood where they had stood for the whole of 2024; it was 1 April
// 2025 that moved each of them.
const bgParams2024: BGParams = {
  ...bgParams,
  socialCeilingMonthly: 3750,
  selfEmployed: { ...bgParams.selfEmployed, minimumBaseMonthly: 933 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "BG",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Трудов договор (плосък данък 10%)",
    params: bgParams,
    sourceName: "НАП — годишен данък върху доходите (10% от данъчната основа)",
    sourceUrl: "https://nra.bg/wps/portal/nra/taxes/godishen-danak-varhu-dohdite",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Employee social and health contributions applied at the combined rate up to the maximum insurable income, which stops the employer's contribution at the same point.",
      "The occupational minimum insurable income, which varies by job and sector, is not applied to employees.",
      "The employer's accident contribution is taken at the lowest statutory rate; it runs to 1.1% in hazardous sectors.",
      "Child tax relief is applied as a deduction from the annual taxable base, claimed once per household — which is also how the law lets an unused part pass to the other parent.",
      "Figures are in Bulgarian lev, which is pegged to the euro.",
      "The maximum insurable income rose from BGN 3,750 to BGN 4,130 on 1 April 2025, and the self-insured minimum from BGN 933 to BGN 1,077; a rule that holds one figure for the year carries the one in force for the last nine months of it.",
    ],
  },
  {
    countryCode: "BG",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Свободна професия (10%)",
    params: bgParams,
    sourceName: "НАП — свободни професии: 10% данък, 25% нормативно признати разходи, 27,8% осигуровки",
    sourceUrl:
      "https://nra.bg/wps/portal/nra/taxes/godishen-danak-varhu-dohdite/svobodni-profesii",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Statutory 25% lump-sum expense recognition for liberal professions.",
      "Self-insured contributions on income after those expenses, lifted to the statutory minimum base and stopped at the maximum insurable income.",
      "Contributions are taken at the rate for someone who has not opted into sickness and maternity cover.",
    ],
  },
];

export const BG: CountryModule = {
  country: { code: "BG", name: "Bulgaria", currency: "BGN", flag: "🇧🇬", active: true },
  calculator: calcBG,
  rules: [...rules2025, ...priorYearVerified(rules2025, { "": bgParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: bothTypes("https://nssi.bg/wp-content/uploads/zbdoo-2024.pdf"),
      // the budget act is where both bounds are set, and it is not the NRA's —
      // so the name cannot be carried over from the current year's rows
      sourceName: bothTypes(
        "Закон за бюджета на държавното обществено осигуряване за 2024 г. (ДВ, бр. 106/2023) — осигурителен доход",
      ),
      notes: {
        "": [
          "Both bounds stood at BGN 3,750 and BGN 933 for the whole of 2024; the rises to 4,130 and 1,077 came on 1 April 2025, so no mid-year figure had to be chosen for this year.",
        ],
      },
    })],
  content: {
    mechanism: {
      employee: [
        "One rate: 10% of income after contributions, the lowest headline rate in the European Union.",
        "Employee social and health contributions of 13.78% are capped at the maximum insurable income — and so is the employer's 18.92%, since both are charged on the same insurable income. Above that ceiling the effective rate falls as pay rises, which is the opposite of a progressive system.",
        "Children give a deduction from the annual taxable base, claimed once per household and worth several hundred lev per child.",
      ],
      self_employed: [
        "Liberal professions deduct 25% of revenue as statutory expenses before tax and contributions, leaving an effective rate well below 10%.",
        "Contributions are paid on that income between two bounds — lifted to the minimum insurable income however small it is, and stopped at the same maximum an employee meets.",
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
        ...(et === "self_employed"
          ? [
              {
                label: "Minimum insurable income",
                value: `${bgn(p.selfEmployed.minimumBaseMonthly)} / month`,
              },
            ]
          : []),
        { label: "Child relief (1st / 2nd / 3rd+)", value: p.childRelief.map(bgn).join(" / ") },
        ...(et === "employee"
          ? [{ label: "Employer contributions", value: pc(p.employerRate, 2) }]
          : [{ label: "Statutory expenses", value: pc(p.selfEmployed.expenseRate) }]),
      ];
    },
  },
};
