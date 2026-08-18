import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, sum, type PersonContext } from "./common";
import { bracketRows, czk, pc } from "./format";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Czechia — two rates on gross, flat personal credit and per-child credits
// ---------------------------------------------------------------------------

export interface CZParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  employeeHealthRate: number;
  socialCeiling: number;
  employerSocialRate: number;
  employerHealthRate: number;
  personalCredit: number;
  /** credit for the first, second, third-and-later child */
  childCredits: number[];
  selfEmployed: {
    expenseRate: number;
    socialBaseShare: number;
    socialRate: number;
    healthBaseShare: number;
    healthRate: number;
  };
}

const czChildCredit = (credits: number[], children: number) => {
  let total = 0;
  for (let i = 0; i < children; i++) total += credits[Math.min(i, credits.length - 1)];
  return total;
};

function assessCZ(p: CZParams, { gross, employmentType, children }: PersonContext) {
  if (gross <= 0) return { social: 0, health: 0, taxable: 0, before: 0, credits: 0, tax: 0 };

  const self = employmentType === "self_employed";
  const profit = self ? gross * (1 - p.selfEmployed.expenseRate) : gross;
  const social = self
    ? profit * p.selfEmployed.socialBaseShare * p.selfEmployed.socialRate
    : Math.min(gross, p.socialCeiling) * p.employeeSocialRate;
  const health = self
    ? profit * p.selfEmployed.healthBaseShare * p.selfEmployed.healthRate
    : gross * p.employeeHealthRate;

  const taxable = profit;
  const before = progressiveTax(p.brackets, taxable);
  const credits = Math.min(before, p.personalCredit + czChildCredit(p.childCredits, children));
  return { social, health, taxable, before, credits, tax: Math.max(0, before - credits) };
}

const calcCZ = perPerson({
  assess: assessCZ,
  household: (p, { grossTotal, total }) => {
    const contributions = [
      { name: "Social insurance", amount: total((x) => x.social) },
      { name: "Health insurance", amount: total((x) => x.health) },
    ];
    return {
      incomeTax: total((x) => x.tax),
      contributions,
      employerCost: grossTotal * (1 + p.employerSocialRate + p.employerHealthRate),
      steps: [
        { label: "Social & health insurance", amount: sum(contributions), kind: "deduction" },
        { label: "Tax base", amount: total((x) => x.taxable) },
        { label: "Tax before credits", amount: total((x) => x.before) },
        { label: "Personal & child credits", amount: -total((x) => x.credits) || 0 },
      ],
    };
  },
});

const czParams: CZParams = {
  brackets: [
    { upTo: 1676052, rate: 0.15 },
    { upTo: null, rate: 0.23 },
  ],
  employeeSocialRate: 0.071,
  employeeHealthRate: 0.045,
  socialCeiling: 2234736,
  employerSocialRate: 0.248,
  employerHealthRate: 0.09,
  personalCredit: 30840,
  childCredits: [15204, 22320, 27840],
  selfEmployed: {
    expenseRate: 0.6,
    socialBaseShare: 0.55,
    socialRate: 0.292,
    healthBaseShare: 0.5,
    healthRate: 0.135,
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "CZ",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Zaměstnanec (daň z příjmů)",
    params: czParams,
    sourceName: "Finanční správa České republiky",
    sourceUrl: "https://www.financnisprava.cz/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Tax base is gross pay (the super-gross base was abolished in 2021).",
      "Personal credit and per-child credits applied; the child credit is capped at the tax due rather than paid out as a bonus.",
      "Social insurance capped at 48× the average wage; health insurance has no ceiling.",
      "Figures are in Czech koruna.",
    ],
  },
  {
    countryCode: "CZ",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "OSVČ (paušální výdaje 60 %)",
    params: czParams,
    sourceName: "Finanční správa / ČSSZ",
    sourceUrl: "https://www.financnisprava.cz/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Lump-sum expenses at 60% of revenue (živnost volná), without the statutory expense cap.",
      "Contribution bases at 55% of profit for social and 50% for health insurance; statutory minimum bases are not enforced.",
      "The paušální daň flat-tax regime is not modeled.",
    ],
  },
];

export const CZ: CountryModule = {
  country: { code: "CZ", name: "Czechia", currency: "CZK", flag: "🇨🇿", active: true },
  calculator: calcCZ,
  rules: rules2025,
  content: {
    mechanism: {
      employee: [
        "Two rates only: 15% on the tax base and 23% above 36× the average wage. The base is gross pay — the notorious super-gross base was abolished in 2021.",
        "Everyone gets the sleva na poplatníka, a flat credit of 30,840 Kč off the tax itself, which exempts modest incomes entirely.",
        "Children add further credits, rising with each child; social insurance is capped at 48× the average wage while health insurance is not capped at all.",
      ],
      self_employed: [
        "Modeled as a trade with 60% lump-sum expenses: only 40% of revenue is profit, and contributions are charged on a fraction of that profit again.",
        "That double reduction is why Czech contracting is taxed so lightly compared with employment; the paušální daň regime is not modeled here.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rates",
      rows: bracketRows((params as CZParams).brackets, czk),
    }),
    parameters: (params, et) => {
      const p = params as CZParams;
      if (et === "self_employed") {
        return [
          { label: "Lump-sum expenses", value: pc(p.selfEmployed.expenseRate) },
          { label: "Social insurance", value: `${pc(p.selfEmployed.socialRate, 1)} of ${pc(p.selfEmployed.socialBaseShare)} of profit` },
          { label: "Health insurance", value: `${pc(p.selfEmployed.healthRate, 1)} of ${pc(p.selfEmployed.healthBaseShare)} of profit` },
          { label: "Personal credit", value: czk(p.personalCredit) },
        ];
      }
      return [
        { label: "Social insurance (employee)", value: `${pc(p.employeeSocialRate, 1)} up to ${czk(p.socialCeiling)}` },
        { label: "Health insurance (employee)", value: pc(p.employeeHealthRate, 1) },
        { label: "Personal credit", value: czk(p.personalCredit) },
        { label: "Child credits (1st / 2nd / 3rd+)", value: p.childCredits.map(czk).join(" / ") },
        { label: "Employer contributions", value: pc(p.employerSocialRate + p.employerHealthRate, 1) },
      ];
    },
  },
};
