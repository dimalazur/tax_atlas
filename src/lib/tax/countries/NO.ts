import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, nok, nok0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

export interface NOParams {
  generalRate: number;
  personalAllowance: number;
  standardDeduction: { rate: number; max: number };
  bracketTax: Bracket[];
  nationalInsurance: { employeeRate: number; threshold: number; levellingRate: number };
  employerRate: number;
  selfEmployed: { contributionRate: number };
}

interface NOPerson {
  deduction: number;
  ordinary: number;
  general: number;
  bracket: number;
  insurance: number;
}

function assessNO(p: NOParams, { gross, employmentType }: PersonContext): NOPerson {
  const nothing = { deduction: 0, ordinary: 0, general: 0, bracket: 0, insurance: 0 };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const deduction = self ? 0 : Math.min(p.standardDeduction.rate * gross, p.standardDeduction.max);
  const ordinary = Math.max(0, gross - deduction);
  const ni = p.nationalInsurance;
  const rate = self ? p.selfEmployed.contributionRate : ni.employeeRate;

  return {
    deduction,
    ordinary,
    general: p.generalRate * Math.max(0, ordinary - p.personalAllowance),
    bracket: progressiveTax(p.bracketTax, gross),
    insurance: Math.max(0, Math.min(rate * gross, ni.levellingRate * (gross - ni.threshold))),
  };
}

const calcNO = perPerson<NOParams, NOPerson>({
  assess: assessNO,
  household: (p, { grossTotal, employmentType, total }) => {
    const insurance = total((x) => x.insurance);
    const self = employmentType === "self_employed";
    return {
      incomeTax: total((x) => x.general) + total((x) => x.bracket),
      contributions: [{ name: "National insurance (trygdeavgift)", amount: insurance }],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        ...(self
          ? []
          : [{ label: "Minimum standard deduction", amount: total((x) => x.deduction) }]),
        { label: "Ordinary income", amount: total((x) => x.ordinary) },
        { label: "National insurance", amount: insurance, kind: "deduction" as const },
      ],
    };
  },
});

const noParams: NOParams = {
  generalRate: 0.22,
  personalAllowance: 108550,
  standardDeduction: { rate: 0.46, max: 92000 },
  bracketTax: [
    { upTo: 217400, rate: 0 },
    { upTo: 306050, rate: 0.017 },
    { upTo: 697150, rate: 0.04 },
    { upTo: 942400, rate: 0.137 },
    { upTo: 1410750, rate: 0.167 },
    { upTo: null, rate: 0.177 },
  ],
  nationalInsurance: { employeeRate: 0.077, threshold: 99650, levellingRate: 0.25 },
  employerRate: 0.141,
  selfEmployed: { contributionRate: 0.109 },
};

const noParams2024: NOParams = {
  ...noParams,
  personalAllowance: 88250,
  standardDeduction: { rate: 0.46, max: 104450 },
  bracketTax: [
    { upTo: 208050, rate: 0 },
    { upTo: 292850, rate: 0.017 },
    { upTo: 670000, rate: 0.04 },
    { upTo: 937900, rate: 0.136 },
    { upTo: 1350000, rate: 0.166 },
    { upTo: null, rate: 0.176 },
  ],
  nationalInsurance: { employeeRate: 0.078, threshold: 69650, levellingRate: 0.25 },
  selfEmployed: { contributionRate: 0.11 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "NO",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lønnstaker (skatt på alminnelig inntekt og trinnskatt)",
    params: noParams,
    sourceName: "Skatteetaten — bracket tax, rates for 2025",
    sourceUrl: "https://www.skatteetaten.no/en/rates/bracket-tax/?year=2025",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Ordinary income is taxed at 22% after the minimum standard deduction (46% of salary, capped at NOK 92,000) and the personal allowance of NOK 108,550; the bracket tax and the contribution are charged on gross personal income with neither deduction.",
      "The national insurance contribution of 7.7% is capped at 25% of the income exceeding NOK 99,650, which is what spares a small income the full rate.",
      "The employer's contribution is the zone 1 rate of 14.1%; the reduced regional zones are a subsidy scheme the employee never sees and are not modeled.",
      "Spouses are assessed individually; there is no joint assessment and no child allowance in the income tax, so children do not change the computation.",
      "Church membership does not affect Norwegian tax, and the wealth tax is not an income levy and is not modeled.",
    ],
  },
  {
    countryCode: "NO",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selvstendig næringsdrivende (enkeltpersonforetak)",
    params: noParams,
    sourceName: "Skatteetaten — National Insurance contributions, rates for 2025",
    sourceUrl: "https://www.skatteetaten.no/en/rates/national-insurance-contributions/?year=2025",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is business profit: expenses are assumed already deducted, and the minimum standard deduction is never given on business income.",
      "The contribution runs at 10.9% of profit — the higher rate that buys no unemployment cover — under the same 25% levelling rule as a salary, and is not deductible from ordinary income.",
      "The same 22% on ordinary income after the personal allowance, and the same bracket tax on gross profit, apply as to a salary.",
    ],
  },
];

export const NO: CountryModule = {
  country: { code: "NO", name: "Norway", currency: "NOK", flag: "🇳🇴", active: true },
  calculator: calcNO,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": noParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://www.skatteetaten.no/en/rates/bracket-tax/?year=2024",
          name: "Skatteetaten — bracket tax, rates for 2024",
        },
        self_employed: {
          url: "https://www.skatteetaten.no/en/rates/national-insurance-contributions/?year=2024",
          name: "Skatteetaten — National Insurance contributions, rates for 2024",
        },
      },
      notes: {
        "": [
          "The additional employer's contribution of 5% on pay above NOK 850,000, in force for 2024 and abolished since, is not included in the employer cost.",
        ],
      },
    }),
  ],
  content: {
    mechanism: (params, et) => {
      const p = params as NOParams;
      const steps = p.bracketTax;
      if (et === "self_employed")
        return [
          "A sole trader meets the same two income taxes as an employee, but the minimum standard deduction is a deduction on salaries — business profit never gets it, which costs about 20,000 kr of tax on an ordinary income.",
          `The contribution runs at ${pc(p.selfEmployed.contributionRate, 1)} instead of ${pc(p.nationalInsurance.employeeRate, 1)} — the surcharge buys no unemployment cover — and unlike most of Europe it is not deductible from the income the ${pc(p.generalRate, 0)} then taxes.`,
          "There is no employer's side at all, and no minimum base: a small profit pays a quarter of what exceeds the threshold, exactly as a small salary does.",
        ];
      return [
        `Norway taxes the same salary twice, by different readings: ${pc(p.generalRate, 0)} on ordinary income — what is left after the deductions — and the bracket tax on personal income, the salary untouched, in five steps from ${pc(steps[1].rate, 1)} to ${pc(steps[steps.length - 1].rate, 1)}.`,
        `The deductions are two: a minimum standard deduction of ${pc(p.standardDeduction.rate, 0)} of salary capped at ${nok0(p.standardDeduction.max)}, and a personal allowance of ${nok0(p.personalAllowance)} — and neither ever reaches the bracket tax or the contribution.`,
        `The national insurance contribution is ${pc(p.nationalInsurance.employeeRate, 1)} of gross pay, but never more than a quarter of what exceeds ${nok0(p.nationalInsurance.threshold)}, so it phases in rather than arriving all at once.`,
        `The employer pays ${pc(p.employerRate, 1)} on top of everything, and spouses are assessed entirely separately — marriage and children change nothing on a Norwegian tax return.`,
      ];
    },
    bracketTable: (params) => ({
      title: "Bracket tax (trinnskatt)",
      rows: bracketRows((params as NOParams).bracketTax, nok),
      note: "Charged on gross personal income; ordinary income is taxed separately at the flat rate after the deductions.",
    }),
    parameters: (params, et) => {
      const p = params as NOParams;
      return [
        { label: "Tax on ordinary income", value: pc(p.generalRate) },
        { label: "Personal allowance", value: nok0(p.personalAllowance) },
        ...(et === "employee"
          ? [
              {
                label: "Minimum standard deduction",
                value: `${pc(p.standardDeduction.rate)}, up to ${nok0(p.standardDeduction.max)}`,
              },
              { label: "National insurance", value: pc(p.nationalInsurance.employeeRate) },
              { label: "Employer's contribution (zone 1)", value: pc(p.employerRate) },
            ]
          : [
              { label: "National insurance", value: pc(p.selfEmployed.contributionRate) },
              {
                label: "Levelling rule",
                value: `at most ${pc(p.nationalInsurance.levellingRate)} of income above ${nok0(p.nationalInsurance.threshold)}`,
              },
            ]),
      ];
    },
  },
};
