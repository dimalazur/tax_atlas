import { progressiveTax } from "../brackets";
import type {
  Bracket,
  ContributionLine,
  CountryResult,
  EligibilityCheck,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { bracketRows, pc, pln, pln0 } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Poland — employee (skala podatkowa) and self-employed (linear 19%)
// ---------------------------------------------------------------------------

export interface PLParams {
  employee: {
    zusRate: number;
    zusPensionDisabilityCeiling: number;
    zusPensionDisabilityRate: number;
    healthRate: number;
    workCostsAnnual: number;
    brackets: Bracket[];
    taxReducing: number; // kwota zmniejszająca podatek
    childCredits: number[]; // per child: 1st, 2nd, 3rd, 4th+
  };
  employerRate: number;
  linear: {
    rate: number;
    zusAnnual: number;
    healthRate: number;
    healthDeductibleLimit: number;
  };
}

function plEmployeeTax(p: PLParams["employee"], base: number): number {
  return Math.max(0, progressiveTax(p.brackets, base) - p.taxReducing);
}

function calcPLPerson(p: PLParams, gross: number) {
  const e = p.employee;
  const pdBase = Math.min(gross, e.zusPensionDisabilityCeiling);
  const zus =
    pdBase * e.zusPensionDisabilityRate + gross * (e.zusRate - e.zusPensionDisabilityRate);
  const health = (gross - zus) * e.healthRate;
  const taxBase = Math.max(0, gross - zus - e.workCostsAnnual);
  return { zus, health, taxBase };
}

function calcPL(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PLParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  if (input.employmentType === "self_employed") {
    const l = p.linear;
    const perPerson = (gross: number) => {
      if (gross <= 0) return { zus: 0, health: 0, tax: 0 };
      const zus = l.zusAnnual;
      const health = Math.max(0, (gross - zus) * l.healthRate);
      const healthDeductible = Math.min(health, l.healthDeductibleLimit);
      const base = Math.max(0, gross - zus - healthDeductible);
      return { zus, health, tax: base * l.rate };
    };
    const a = perPerson(input.grossAnnual);
    const b = married ? perPerson(input.spouseGrossAnnual) : { zus: 0, health: 0, tax: 0 };
    const contributions: ContributionLine[] = [
      { name: "ZUS social contributions (flat)", amount: a.zus + b.zus },
      { name: "Health contribution (4.9%)", amount: a.health + b.health },
    ];
    const incomeTax = a.tax + b.tax;
    const net = grossTotal - incomeTax - sum(contributions);
    return {
      incomeTax,
      contributions,
      netAnnual: net,
      employerCostAnnual: null,
      notes: [...notes, "Linear 19% regime: no tax-free amount, no child credit, no joint filing."],
      steps: [
        { label: "Gross household income", amount: grossTotal },
        { label: "ZUS social contributions (flat)", amount: a.zus + b.zus, kind: "deduction" as const },
        { label: "Health contribution (4.9%)", amount: a.health + b.health, kind: "deduction" as const },
        { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
        { label: "Net income", amount: net },
      ],
    };
  }

  const a = calcPLPerson(p, input.grossAnnual);
  const b = married
    ? calcPLPerson(p, input.spouseGrossAnnual)
    : { zus: 0, health: 0, taxBase: 0 };

  let taxBeforeCredits: number;
  if (married) {
    taxBeforeCredits = 2 * plEmployeeTax(p.employee, (a.taxBase + b.taxBase) / 2);
  } else {
    taxBeforeCredits = plEmployeeTax(p.employee, a.taxBase);
  }

  let childCredit = 0;
  for (let i = 0; i < input.children; i++) {
    const credits = p.employee.childCredits;
    childCredit += credits[Math.min(i, credits.length - 1)];
  }
  childCredit = Math.min(childCredit, taxBeforeCredits);
  const incomeTax = Math.max(0, taxBeforeCredits - childCredit);

  const contributions: ContributionLine[] = [
    { name: "ZUS social contributions", amount: a.zus + b.zus },
    { name: "Health contribution (9%)", amount: a.health + b.health },
  ];

  const net = grossTotal - incomeTax - sum(contributions);
  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: grossTotal * (1 + p.employerRate),
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "ZUS social contributions", amount: a.zus + b.zus, kind: "deduction" as const },
      { label: "Health contribution (9%)", amount: a.health + b.health, kind: "deduction" as const },
      { label: "Tax base", amount: a.taxBase + b.taxBase },
      { label: "Tax before credits", amount: taxBeforeCredits },
      { label: "Child tax credit", amount: -childCredit || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Poland — ryczałt: flat rate on revenue, contributions by revenue tier
// ---------------------------------------------------------------------------

export interface PLRyczaltParams {
  rate: number;
  zusAnnual: number;
  healthDeductibleShare: number;
  healthTiers: { upToRevenue: number | null; monthly: number }[];
}

function calcPLRyczalt(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PLRyczaltParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const perPerson = (revenue: number) => {
    if (revenue <= 0) return { zus: 0, health: 0, tax: 0 };
    const tier =
      p.healthTiers.find((t) => t.upToRevenue === null || revenue <= t.upToRevenue) ??
      p.healthTiers[p.healthTiers.length - 1];
    const health = tier.monthly * 12;
    const base = Math.max(0, revenue - p.zusAnnual - health * p.healthDeductibleShare);
    return { zus: p.zusAnnual, health, tax: base * p.rate };
  };

  const a = perPerson(input.grossAnnual);
  const b = married ? perPerson(input.spouseGrossAnnual) : { zus: 0, health: 0, tax: 0 };

  const contributions: ContributionLine[] = [
    { name: "ZUS social contributions (flat)", amount: a.zus + b.zus },
    { name: "Health contribution (revenue tier)", amount: a.health + b.health },
  ];
  const incomeTax = a.tax + b.tax;
  const net = grossTotal - incomeTax - sum(contributions);

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Revenue", amount: grossTotal },
      { label: "ZUS social contributions (flat)", amount: a.zus + b.zus, kind: "deduction" as const },
      {
        label: "Health contribution (revenue tier)",
        amount: a.health + b.health,
        kind: "deduction" as const,
      },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const plParams: PLParams = {
  employee: {
    zusRate: 0.1371,
    zusPensionDisabilityCeiling: 260190,
    zusPensionDisabilityRate: 0.1126,
    healthRate: 0.09,
    workCostsAnnual: 3000,
    brackets: [
      { upTo: 120000, rate: 0.12 },
      { upTo: null, rate: 0.32 },
    ],
    taxReducing: 3600,
    childCredits: [1112.04, 1112.04, 2000.04, 2700],
  },
  employerRate: 0.2048,
  linear: {
    rate: 0.19,
    zusAnnual: 21287.52,
    healthRate: 0.049,
    healthDeductibleLimit: 12900,
  },
};

const plParams2024: PLParams = {
  employee: {
    ...plParams.employee,
    zusPensionDisabilityCeiling: 234720,
  },
  employerRate: 0.2048,
  linear: {
    rate: 0.19,
    zusAnnual: 19203.84,
    healthRate: 0.049,
    healthDeductibleLimit: 11600,
  },
};

const plRyczaltParams: PLRyczaltParams = {
  rate: 0.12,
  zusAnnual: plParams.linear.zusAnnual,
  healthDeductibleShare: 0.5,
  healthTiers: [
    { upToRevenue: 60000, monthly: 461.66 },
    { upToRevenue: 300000, monthly: 769.43 },
    { upToRevenue: null, monthly: 1384.97 },
  ],
};

const plRyczaltParams2024: PLRyczaltParams = {
  ...plRyczaltParams,
  zusAnnual: plParams2024.linear.zusAnnual,
  healthTiers: [
    { upToRevenue: 60000, monthly: 419.46 },
    { upToRevenue: 300000, monthly: 699.11 },
    { upToRevenue: null, monthly: 1258.39 },
  ],
};

const ryczaltEligibility = (revenueCapPln: number): EligibilityCheck[] => [
  {
    id: "pl-ryczalt-self-employed",
    kind: "employmentType",
    employmentType: "self_employed",
    label: "Running a business (działalność gospodarcza), not employed under a contract of work.",
  },
  {
    id: "pl-ryczalt-cap",
    kind: "maximumGross",
    amount: revenueCapPln,
    label: `Prior-year revenue below the €2m cap (${pln0(revenueCapPln)} at the conversion rate for this year).`,
  },
  {
    id: "pl-ryczalt-activity",
    kind: "declared",
    label:
      "The activity is IT services taxed at 12% (PKWiU 62.01/62.02) and is not one of the activities excluded from the regime.",
  },
];

const rules2025: RuleSeed[] = [
  {
    countryCode: "PL",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Umowa o pracę (skala podatkowa)",
    params: plParams,
    sourceName: "Ministerstwo Finansów — skala podatkowa i kwota zmniejszająca podatek",
    sourceUrl: "https://www.podatki.gov.pl/podatki-osobiste/pit/stawki-i-limity",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Standard work costs (250 PLN/month); PIT-0 reliefs (young, large family) not modeled.",
      "Child credit income cap for one child not enforced.",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "PL",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Działalność gospodarcza (podatek liniowy 19%)",
    params: plParams,
    sourceName: "Ministerstwo Finansów — stawki i limity PIT dla działalności gospodarczej (podatek liniowy 19%)",
    sourceUrl: "https://www.podatki.gov.pl/podatki-firmowe/pit/stawki-i-limity",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Full ZUS (duży ZUS) with sickness contribution; start-up reliefs not modeled.",
      "Health contribution at 4.9% of income, deductible up to the annual limit; the minimum charge at low income is not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-19",
  },
  {
    countryCode: "PL",
    taxYear: 2025,
    employmentType: "self_employed",
    regime: "ryczalt",
    regimeName: "Ryczałt ewidencjonowany (12% IT)",
    eligibility: ryczaltEligibility(8569200),
    params: plRyczaltParams,
    sourceName: "Ministerstwo Finansów — stawki ryczałtu od przychodów ewidencjonowanych (12% dla usług IT)",
    sourceUrl: "https://www.podatki.gov.pl/podatki-firmowe/pit/stawki-i-limity",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Available from the tax year the taxpayer opts in, while revenue stays below the €2m annual cap; the cap is not enforced in the calculator.",
      "12% rate for IT services (PKWiU 62.01/62.02); the 8.5% rate for other services is not modeled.",
      "Tax is charged on revenue — business costs are not deductible, so this regime suits contractors with few costs.",
      "Health contribution is a flat monthly amount by revenue tier — 9% of 60%, 100% and 180% of the average wage — settled on the year's actual revenue; half of it is deductible from revenue.",
    ],
  },
];

export const PL: CountryModule = {
  country: { code: "PL", name: "Poland", currency: "PLN", flag: "🇵🇱", active: true },
  calculator: calcPL,
  rules: [
    ...rules2025,
    ...priorYearVerified(
      rules2025,
      { "": plParams2024, ryczalt: plRyczaltParams2024 },
      {
        verifiedAt: "2026-08-31",
        eligibility: { ryczalt: ryczaltEligibility(9218200) },
        sourceUrl: bothTypes(
          "https://www.zus.pl/-/nowe-wysoko%C5%9Bci-sk%C5%82adek-na-ubezpieczenia-spo%C5%82eczne-w-2024-r.",
        ),
        // what moved into 2024 is the contribution side, so both rules are
        // pinned to ZUS — and named for it, since the current year's rows cite
        // the ministry's rate tables instead and those names would be false here
        sourceName: bothTypes("ZUS — nowe wysokości składek na ubezpieczenia społeczne w 2024 r."),
        notes: {
          "": [
            "The ceiling on the pension and disability contributions was 234,720 zł in 2024, and a trader's flat ZUS 19,203.84 zł against 2025's 21,287.52.",
          ],
        },
      },
    ),
  ],
  content: {
    mechanism: {
      employee: [
        "Employees are taxed on the skala podatkowa: 12% and 32%, with a tax-reducing amount of 3,600 zł (equivalent to a 30,000 zł tax-free amount).",
        "Married couples can file jointly (income halved, taxed, doubled) and each child gives a tax credit.",
        "ZUS social contributions (13.71%) come off gross first — the pension/disability part is capped at the 30-krotność ceiling — and the 9% health contribution is not deductible from tax.",
      ],
      self_employed: [
        "Modeled as the linear 19% regime (podatek liniowy) common for B2B contractors: flat 19% on income after flat ZUS contributions and a limited health-contribution deduction.",
        "The linear regime has no tax-free amount, no child credit, and no joint filing — the skala can be better at low incomes.",
      ],
    },
    bracketTable: (params, et) =>
      et === "employee"
        ? {
            title: "Skala podatkowa",
            rows: bracketRows((params as PLParams).employee.brackets, pln),
            note: "Before the 3,600 zł tax-reducing amount.",
          }
        : {
            title: "Linear regime",
            rows: [{ range: "all income", rate: pc((params as PLParams).linear.rate) }],
          },
    parameters: (params, et) => {
      const p = params as PLParams;
      if (et === "self_employed") {
        return [
          { label: "ZUS contributions (flat, annual)", value: pln(p.linear.zusAnnual) },
          { label: "Health contribution", value: `${pc(p.linear.healthRate)} of income after ZUS` },
          { label: "Health deductible up to", value: pln(p.linear.healthDeductibleLimit) },
        ];
      }
      return [
        { label: "Employee ZUS", value: pc(p.employee.zusRate, 2) },
        { label: "Pension/disability ceiling (30-krotność)", value: pln(p.employee.zusPensionDisabilityCeiling) },
        { label: "Health contribution", value: `${pc(p.employee.healthRate)} (not deductible)` },
        { label: "Tax-reducing amount", value: pln(p.employee.taxReducing) },
        {
          label: "Child credits (1st…4th+)",
          value: p.employee.childCredits.map((c) => pln(c)).join(" / "),
        },
        { label: "Employer ZUS", value: `≈ ${pc(p.employerRate, 1)}` },
      ];
    },
  },
  regimes: [
    {
      id: "ryczalt",
      calculator: calcPLRyczalt,
      content: {
        mechanism: [
          "Tax is a flat 12% of revenue for IT services — business costs are not deductible, which is why the regime suits contractors with few expenses.",
          "ZUS contributions are the same flat annual amount as the linear regime and are deducted from revenue before the rate applies.",
          "The health contribution is a fixed monthly amount that steps up at two revenue thresholds; half of what is paid is deductible from revenue.",
          "There is no tax-free amount, no child credit and no joint filing.",
        ],
        bracketTable: (params) => {
          const p = params as PLRyczaltParams;
          let lower = 0;
          return {
            title: "Health contribution by annual revenue",
            rows: p.healthTiers.map((t) => {
              const range =
                t.upToRevenue === null
                  ? `above ${pln(lower)}`
                  : `${pln(lower)} – ${pln(t.upToRevenue)}`;
              lower = t.upToRevenue ?? lower;
              return { range, rate: `${pln(t.monthly)} / month` };
            }),
            note: "Half of the health contribution is deductible from revenue.",
          };
      },
      parameters: (params) => {
        const p = params as PLRyczaltParams;
        return [
          { label: "Rate on revenue (IT services)", value: pc(p.rate) },
          { label: "ZUS contributions (flat, annual)", value: pln(p.zusAnnual) },
          { label: "Health contribution deductible", value: pc(p.healthDeductibleShare) },
        ];
      },
    },
    },
  ],
};
