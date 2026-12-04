import type { RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, sum, type PersonContext } from "./common";
import { pc, ron } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

export interface ROParams {
  rate: number;
  casRate: number;
  cassRate: number;
  employerRate: number;
  minimumWageMonthly: number;
  deduction: {
    basePercent: number[];
    stepPercent: number;
    stepGross: number;
    reach: number;
    perChildMonthly: number;
  };
  minimumWageRelief: { monthly: number; grossCeilingMonthly: number };
  selfEmployed: {
    casRate: number;
    cassRate: number;
    casBaseMonths: number[];
    casThresholdMonths: number[];
    cassFloorMonths: number;
    cassCeilingMonths: number;
  };
}

const roDeductionMonthly = (p: ROParams, monthlyGross: number, dependants: number) => {
  const d = p.deduction;
  const above = monthlyGross - p.minimumWageMonthly;
  if (above > d.reach) return 0;
  const bands = Math.max(0, Math.ceil(above / d.stepGross - 1e-9));
  const base = d.basePercent[Math.min(dependants, d.basePercent.length - 1)];
  return Math.max(0, base - bands * d.stepPercent) * p.minimumWageMonthly;
};

function assessRO(p: ROParams, { gross, employmentType, children }: PersonContext) {
  const idle = gross <= 0.2 * p.minimumWageMonthly * 12;
  const nothing = { cas: 0, cass: 0, relief: 0, base: 0, employer: 0 };
  const priced = { deduction: 0, taxable: 0, tax: 0 };
  if (gross <= 0)
    return { ...nothing, ...priced, idle, dependants: 0, atDependants: [priced] };

  if (employmentType === "self_employed") {
    const se = p.selfEmployed;
    const step = se.casThresholdMonths.findIndex(
      (months) => gross < months * p.minimumWageMonthly,
    );
    const months =
      step === -1
        ? se.casBaseMonths[se.casBaseMonths.length - 1]
        : (se.casBaseMonths[step - 1] ?? 0);
    const cas = months * p.minimumWageMonthly * se.casRate;
    const cassBase = Math.min(
      Math.max(gross, se.cassFloorMonths * p.minimumWageMonthly),
      se.cassCeilingMonths * p.minimumWageMonthly,
    );
    const cass = cassBase * se.cassRate;
    const taxable = Math.max(0, gross - cas - cass);
    const self = { deduction: 0, taxable, tax: taxable * p.rate };
    return {
      ...nothing,
      cas,
      cass,
      base: gross,
      ...self,
      idle,
      dependants: 0,
      atDependants: [self],
    };
  }

  const monthly = gross / 12;
  const r = p.minimumWageRelief;
  const relief =
    monthly >= p.minimumWageMonthly && monthly <= r.grossCeilingMonthly ? r.monthly * 12 : 0;
  const base = gross - relief;
  const cas = base * p.casRate;
  const cass = base * p.cassRate;
  const net = Math.max(0, base - cas - cass);

  const at = (dependants: number) => {
    const monthlyDeduction =
      roDeductionMonthly(p, monthly, dependants) + children * p.deduction.perChildMonthly;
    const deduction = Math.min(net, monthlyDeduction * 12);
    const taxable = net - deduction;
    return { deduction, taxable, tax: taxable * p.rate };
  };
  const atDependants = p.deduction.basePercent.map((_, n) => at(n));

  return {
    cas,
    cass,
    relief,
    base,
    employer: base * p.employerRate,
    idle,
    dependants: children,
    atDependants,
    ...atDependants[Math.min(children, atDependants.length - 1)],
  };
}

const calcRO = perPerson({
  assess: assessRO,
  adjust: (people) => {
    const dependent = people.filter((x) => x.idle).length;
    if (people.length < 2 || dependent === 0) return people;
    return people.map((person) =>
      person.idle
        ? person
        : {
            ...person,
            ...person.atDependants[
              Math.min(person.dependants + dependent, person.atDependants.length - 1)
            ],
          },
    );
  },
  household: (p, { grossTotal, total }) => {
    const contributions = [
      { name: "Pension contribution (CAS)", amount: total((x) => x.cas) },
      { name: "Health contribution (CASS)", amount: total((x) => x.cass) },
    ];
    const deduction = total((x) => x.deduction);
    const relief = total((x) => x.relief);
    return {
      incomeTax: total((x) => x.tax),
      contributions,
      employerCost: grossTotal + total((x) => x.employer),
      steps: [
        ...(relief > 0 ? [{ label: "Exempt at the minimum wage", amount: -relief }] : []),
        {
          label: "Pension & health contributions",
          amount: sum(contributions),
          kind: "deduction" as const,
        },
        ...(deduction > 0 ? [{ label: "Personal deduction", amount: -deduction }] : []),
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

const roParams: ROParams = {
  rate: 0.1,
  casRate: 0.25,
  cassRate: 0.1,
  employerRate: 0.0225,
  minimumWageMonthly: 4050,
  deduction: {
    basePercent: [0.2, 0.25, 0.3, 0.35, 0.45],
    stepPercent: 0.005,
    stepGross: 50,
    reach: 2000,
    perChildMonthly: 100,
  },
  minimumWageRelief: { monthly: 300, grossCeilingMonthly: 4300 },
  selfEmployed: {
    casRate: 0.25,
    cassRate: 0.1,
    casThresholdMonths: [12, 24],
    casBaseMonths: [12, 24],
    cassFloorMonths: 6,
    cassCeilingMonths: 60,
  },
};

const roParams2024: ROParams = {
  ...roParams,
  minimumWageMonthly: 3300,
  minimumWageRelief: { monthly: 300, grossCeilingMonthly: 4000 },
};

const CF_EMPLOYEE = "Codul fiscal (Legea 227/2015), art. 77 și titlul V";
const CF_SELF_EMPLOYED = "Codul fiscal (Legea 227/2015), art. 148 și art. 170";

const HG_SALARIU_2025 = "https://static.anaf.ro/static/10/Anaf/legislatie/HG_1506_2024.pdf";
const SALARIU_2025 = "HG nr. 1.506/2024 — salariul minim brut de 4.050 lei de la 1 ianuarie 2025";

const HG_SALARIU_2024 = "https://static.anaf.ro/static/10/Anaf/legislatie/HG_900_2023.pdf";
const SALARIU_2024 = "HG nr. 900/2023 — salariul minim brut de 3.300 lei, în vigoare în ianuarie 2024";

const rules2025: RuleSeed[] = [
  {
    countryCode: "RO",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Salariat (impozit 10%)",
    params: roParams,
    sourceName: `${SALARIU_2025} / ${CF_EMPLOYEE}`,
    sourceUrl: HG_SALARIU_2025,
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The personal deduction assumes the employer is the earner's basic function (funcția de bază), which is where art. 77 allows it at all.",
      "Children are assumed to be under 18 and enrolled in education, which is what the supplementary deduction of 100 lei a month is conditioned on.",
      "Where the household has two earners, the children are counted as dependants on the first assessment only; the law lets both parents count a minor child.",
      "The 300 lei taken out of the base at the minimum wage assumes the contractual base salary is itself the minimum wage, which the model cannot see.",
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
    sourceName: `${SALARIU_2025} / ${CF_SELF_EMPLOYED}`,
    sourceUrl: HG_SALARIU_2025,
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is net income (venit net), so business expenses beyond contributions are assumed already deducted.",
      "Pension contribution charged on a base of 12 or 24 minimum wages according to income, not on actual income.",
      "Health contribution charged on net income between a floor of 6 and a ceiling of 60 minimum wages.",
      "A PFA holding a salaried job alongside is exempt from the pension contribution; the model charges it regardless.",
      "Figures are in Romanian lei.",
    ],
  },
];

export const RO: CountryModule = {
  country: { code: "RO", name: "Romania", currency: "RON", flag: "🇷🇴", active: true },
  calculator: calcRO,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": roParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: { url: HG_SALARIU_2024, name: `${SALARIU_2024} / ${CF_EMPLOYEE}` },
        self_employed: { url: HG_SALARIU_2024, name: `${SALARIU_2024} / ${CF_SELF_EMPLOYED}` },
      },
      notes: {
        "": [
          "The minimum wage rose from RON 3,300 to RON 3,700 on 1 July 2024 and the sum exempt at it from 200 to 300 lei. The contribution bases carry the January figure because art. 170 pins them to it; the exempt sum carries the July one, on the standing convention that a rule holding one figure for the year takes the one in force for the last nine months.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "A single 10% rate on income after contributions — but the contributions are where the money goes: 25% pension and 10% health, both paid by the employee.",
        "That structure gives Romania a low headline rate and an employee burden of about 41% all the same, while the employer pays only the 2.25% work-insurance contribution.",
        "Below the minimum wage plus 2,000 lei there is a personal deduction, and it is the one progressive thing in the system: a percentage of the minimum wage that starts higher the more people you support and falls by half a point for every 50 lei you earn above the minimum. Each child at school adds a flat 100 lei a month on top, whatever the income.",
      ],
      self_employed: [
        "A PFA pays the same 10% on income after contributions, but the pension contribution is charged on a fixed base of 12 or 24 minimum wages rather than on actual income, and nothing at all below 12.",
        "The health contribution does follow income, but only between a floor of 6 minimum wages and a ceiling of 60 — so a small income pays more than 10% of it, and a large one pays less.",
        "Both bounds together make the effective rate fall as income rises — the opposite shape to a progressive system.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income", rate: pc((params as ROParams).rate) }],
      note: "Applied after pension and health contributions, and after the personal deduction.",
    }),
    parameters: (params, et) => {
      const p = params as ROParams;
      const minimum = { label: "Minimum wage", value: `${ron(p.minimumWageMonthly)} / month` };
      if (et === "self_employed") {
        const se = p.selfEmployed;
        return [
          { label: "Pension (CAS)", value: `${pc(se.casRate)} of 12 or 24 minimum wages` },
          {
            label: "Health (CASS)",
            value: `${pc(se.cassRate)} of net income, ${se.cassFloorMonths}–${se.cassCeilingMonths} minimum wages`,
          },
          minimum,
        ];
      }
      const d = p.deduction;
      return [
        { label: "Pension (CAS)", value: pc(p.casRate) },
        { label: "Health (CASS)", value: pc(p.cassRate) },
        { label: "Income tax", value: pc(p.rate) },
        {
          label: "Personal deduction",
          value: `${pc(d.basePercent[0])}–${pc(d.basePercent[d.basePercent.length - 1])} of the minimum wage, to ${ron(p.minimumWageMonthly + d.reach)} / month`,
        },
        { label: "Per child at school", value: `${ron(d.perChildMonthly)} / month` },
        { label: "Exempt at the minimum wage", value: `${ron(p.minimumWageRelief.monthly)} / month` },
        minimum,
        { label: "Employer contribution (CAM)", value: pc(p.employerRate, 2) },
      ];
    },
  },
};
