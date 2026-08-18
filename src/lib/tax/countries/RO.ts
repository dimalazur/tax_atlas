import type {
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { pc, ron } from "./format";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Romania — flat 10% after contributions, which carry most of the burden
// ---------------------------------------------------------------------------

export interface ROParams {
  rate: number;
  casRate: number;
  cassRate: number;
  employerRate: number;
  selfEmployed: {
    casRate: number;
    cassRate: number;
    minimumWageMonthly: number;
    /** months of minimum wage forming the pension base at each income step */
    casBaseMonths: number[];
    casThresholdMonths: number[];
  };
}

function calcROPerson(p: ROParams, gross: number, employmentType: string) {
  if (gross <= 0) return { cas: 0, cass: 0, taxable: 0, tax: 0 };

  if (employmentType === "self_employed") {
    const minimumWage = p.selfEmployed.minimumWageMonthly;
    const step = p.selfEmployed.casThresholdMonths.findIndex(
      (months) => gross < months * minimumWage,
    );
    const months =
      step === -1
        ? p.selfEmployed.casBaseMonths[p.selfEmployed.casBaseMonths.length - 1]
        : (p.selfEmployed.casBaseMonths[step - 1] ?? 0);
    const cas = months * minimumWage * p.selfEmployed.casRate;
    const cass = gross * p.selfEmployed.cassRate;
    const taxable = Math.max(0, gross - cas - cass);
    return { cas, cass, taxable, tax: taxable * p.rate };
  }

  const cas = gross * p.casRate;
  const cass = gross * p.cassRate;
  const taxable = Math.max(0, gross - cas - cass);
  return { cas, cass, taxable, tax: taxable * p.rate };
}

function calcRO(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ROParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcROPerson(p, input.grossAnnual, input.employmentType),
    ...(married ? [calcROPerson(p, input.spouseGrossAnnual, input.employmentType)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const incomeTax = total((x) => x.tax);
  const contributions = [
    { name: "Pension contribution (CAS)", amount: total((x) => x.cas) },
    { name: "Health contribution (CASS)", amount: total((x) => x.cass) },
  ];
  const net = grossTotal - incomeTax - sum(contributions);

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Pension & health contributions", amount: sum(contributions), kind: "deduction" as const },
      { label: "Taxable income", amount: total((x) => x.taxable) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const roParams: ROParams = {
  rate: 0.1,
  casRate: 0.25,
  cassRate: 0.1,
  employerRate: 0.0225,
  selfEmployed: {
    casRate: 0.25,
    cassRate: 0.1,
    minimumWageMonthly: 4050,
    casThresholdMonths: [12, 24],
    casBaseMonths: [12, 24],
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "RO",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Salariat (impozit 10%)",
    params: roParams,
    sourceName: "Agenția Națională de Administrare Fiscală",
    sourceUrl: "https://www.anaf.ro/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Personal deduction, which phases out with income and dependants, is not modeled.",
      "The IT sector income-tax exemption is treated as ended and is not applied.",
      "Employer pays only the work-insurance contribution (CAM); the burden sits almost entirely on the employee.",
      "Figures are in Romanian lei.",
    ],
  },
  {
    countryCode: "RO",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "PFA (sistem real)",
    params: roParams,
    sourceName: "Agenția Națională de Administrare Fiscală",
    sourceUrl: "https://www.anaf.ro/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Pension contribution charged on a base of 12 or 24 minimum wages according to income, not on actual income.",
      "Health contribution charged on income without the statutory floor and ceiling.",
      "Business expenses beyond contributions are not deducted.",
    ],
  },
];

export const RO: CountryModule = {
  country: { code: "RO", name: "Romania", currency: "RON", flag: "🇷🇴", active: true },
  calculator: calcRO,
  rules: rules2025,
  content: {
    mechanism: {
      employee: [
        "A single 10% rate on income after contributions — but the contributions are where the money goes: 25% pension and 10% health, both paid by the employee.",
        "That structure gives Romania a low headline rate and an employee burden of about 41% all the same, while the employer pays only the 2.25% work-insurance contribution.",
        "The personal deduction, which tapers with income and dependants, is not modeled, so low incomes are shown slightly worse than they are.",
      ],
      self_employed: [
        "A PFA pays the same 10% on income after contributions, but the pension contribution is charged on a fixed base of 12 or 24 minimum wages rather than on actual income.",
        "That makes the effective rate fall as income rises — the opposite shape to a progressive system.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income", rate: pc((params as ROParams).rate) }],
      note: "Applied after pension and health contributions.",
    }),
    parameters: (params, et) => {
      const p = params as ROParams;
      if (et === "self_employed") {
        return [
          { label: "Pension (CAS)", value: `${pc(p.selfEmployed.casRate)} of 12 or 24 minimum wages` },
          { label: "Health (CASS)", value: pc(p.selfEmployed.cassRate) },
          { label: "Minimum wage", value: `${ron(p.selfEmployed.minimumWageMonthly)} / month` },
        ];
      }
      return [
        { label: "Pension (CAS)", value: pc(p.casRate) },
        { label: "Health (CASS)", value: pc(p.cassRate) },
        { label: "Income tax", value: pc(p.rate) },
        { label: "Employer contribution (CAM)", value: pc(p.employerRate, 2) },
      ];
    },
  },
};
