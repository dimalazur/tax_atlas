import { combineBrackets, progressiveTax, selectRegion } from "../brackets";
import type {
  Bracket,
  ContributionLine,
  CountryResult,
  EligibilityCheck,
  HouseholdInput,
  RegionOption,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { bracketRows, eur, pc } from "./format";
import { priorYear } from "./history";
import type { CountryModule, ParameterRow } from "./types";

// ---------------------------------------------------------------------------
// Spain — IRPF on a combined state + autonomic scale, relieved by the minimums
// ---------------------------------------------------------------------------

export interface ESRegion extends RegionOption {
  /** the community's own (autonómica) half of the IRPF scale */
  brackets: Bracket[];
}

export interface ESParams {
  /** the state (estatal) half of the IRPF scale */
  stateBrackets: Bracket[];
  regions: ESRegion[];
  personalMinimum: number;
  childMinimums: number[]; // 1st, 2nd, 3rd, 4th+
  otherExpensesDeduction: number;
  jointReduction: number;
  employee: { rate: number; ceilingAnnual: number };
  employerRate: number;
  employerCeilingAnnual: number;
  autonomo: {
    monthlyQuotaTiers: { upToMonthlyNet: number | null; quota: number }[];
    /** gastos de difícil justificación, a share of the net before it */
    expenseRate: number;
    /** the euro ceiling that share is allowed to reach in a year */
    expenseCap: number;
  };
}

const regionalScaleNote = (community: string) =>
  `Autonomic IRPF scale for ${community} (unchanged since 2023) reconstructed from the community's published table; not individually verified against an official calculator.`;

export const esRegions: ESRegion[] = [
  {
    code: "AVG",
    name: "National average (supplementary scale)",
    default: true,
    brackets: [
      { upTo: 12450, rate: 0.095 },
      { upTo: 20200, rate: 0.12 },
      { upTo: 35200, rate: 0.15 },
      { upTo: 60000, rate: 0.185 },
      { upTo: null, rate: 0.225 },
    ],
  },
  {
    code: "MD",
    name: "Madrid",
    note: regionalScaleNote("Madrid"),
    brackets: [
      { upTo: 13362.22, rate: 0.085 },
      { upTo: 19004.63, rate: 0.107 },
      { upTo: 35425.68, rate: 0.128 },
      { upTo: 57320.4, rate: 0.174 },
      { upTo: null, rate: 0.205 },
    ],
  },
  {
    code: "CT",
    name: "Catalonia",
    note: regionalScaleNote("Catalonia"),
    brackets: [
      { upTo: 12450, rate: 0.105 },
      { upTo: 17707.2, rate: 0.12 },
      { upTo: 21000, rate: 0.14 },
      { upTo: 33007.2, rate: 0.15 },
      { upTo: 53407.2, rate: 0.188 },
      { upTo: 90000, rate: 0.215 },
      { upTo: 120000, rate: 0.235 },
      { upTo: 175000, rate: 0.245 },
      { upTo: null, rate: 0.255 },
    ],
  },
  {
    code: "AN",
    name: "Andalusia",
    note: regionalScaleNote("Andalusia"),
    brackets: [
      { upTo: 13000, rate: 0.095 },
      { upTo: 21000, rate: 0.12 },
      { upTo: 35200, rate: 0.15 },
      { upTo: 50000, rate: 0.185 },
      { upTo: null, rate: 0.225 },
    ],
  },
];

const params2025: ESParams = {
  stateBrackets: [
    { upTo: 12450, rate: 0.095 },
    { upTo: 20200, rate: 0.12 },
    { upTo: 35200, rate: 0.15 },
    { upTo: 60000, rate: 0.185 },
    { upTo: 300000, rate: 0.225 },
    { upTo: null, rate: 0.245 },
  ],
  regions: esRegions,
  personalMinimum: 5550,
  childMinimums: [2400, 2700, 4000, 4500],
  otherExpensesDeduction: 2000,
  jointReduction: 3400,
  employee: { rate: 0.0648, ceilingAnnual: 58914 },
  employerRate: 0.313,
  employerCeilingAnnual: 58914,
  autonomo: {
    monthlyQuotaTiers: [
      { upToMonthlyNet: 670, quota: 200 },
      { upToMonthlyNet: 900, quota: 220 },
      { upToMonthlyNet: 1166.7, quota: 260 },
      { upToMonthlyNet: 1300, quota: 291 },
      { upToMonthlyNet: 1700, quota: 294 },
      { upToMonthlyNet: 1850, quota: 310 },
      { upToMonthlyNet: 2030, quota: 315 },
      { upToMonthlyNet: 2330, quota: 320 },
      { upToMonthlyNet: 2760, quota: 330 },
      { upToMonthlyNet: 3190, quota: 350 },
      { upToMonthlyNet: 3620, quota: 370 },
      { upToMonthlyNet: 4050, quota: 390 },
      { upToMonthlyNet: 6000, quota: 420 },
      { upToMonthlyNet: null, quota: 590 },
    ],
    expenseRate: 0.07,
    expenseCap: 2000,
  },
};

const params2024: ESParams = {
  ...params2025,
  employee: { rate: 0.0647, ceilingAnnual: 56646 },
  employerRate: 0.3098,
  employerCeilingAnnual: 56646,
  autonomo: {
    monthlyQuotaTiers: [
      { upToMonthlyNet: 670, quota: 230 },
      { upToMonthlyNet: 900, quota: 250 },
      { upToMonthlyNet: 1166.7, quota: 267 },
      { upToMonthlyNet: 1300, quota: 291 },
      { upToMonthlyNet: 1700, quota: 294 },
      { upToMonthlyNet: 1850, quota: 320 },
      { upToMonthlyNet: 2030, quota: 325 },
      { upToMonthlyNet: 2330, quota: 330 },
      { upToMonthlyNet: 2760, quota: 340 },
      { upToMonthlyNet: 3190, quota: 360 },
      { upToMonthlyNet: 3620, quota: 380 },
      { upToMonthlyNet: 4050, quota: 400 },
      { upToMonthlyNet: 6000, quota: 445 },
      { upToMonthlyNet: null, quota: 530 },
    ],
    expenseRate: 0.07,
    expenseCap: 2000,
  },
};

function esChildMinimum(p: ESParams, children: number): number {
  let total = 0;
  for (let i = 0; i < children; i++) {
    total += p.childMinimums[Math.min(i, p.childMinimums.length - 1)];
  }
  return total;
}

/** state scale plus the selected community's scale, as one combined scale */
export function esScale(p: ESParams, regionCode?: string): Bracket[] {
  const region = selectRegion(p.regions ?? [], regionCode);
  return region ? combineBrackets(p.stateBrackets, region.brackets) : p.stateBrackets;
}

function calcES(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ESParams;
  const notes = [...rule.assumptions];
  const region = selectRegion(p.regions ?? [], input.region);
  if (region?.note) notes.push(region.note);
  const scale = esScale(p, input.region);
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  let contributions: ContributionLine[];
  let taxBase: number;

  if (input.employmentType === "self_employed") {
    // Two different 7% reductions meet here and only one of them is capped.
    // The tramo table is read on the LGSS sense of net income, which takes a
    // flat 7% and adds the quota back — the quota being the only expense
    // modeled, that addition cancels out and leaves plain gross to reduce.
    const netMonthly = (grossTotal * (1 - p.autonomo.expenseRate)) / 12;
    const tier =
      p.autonomo.monthlyQuotaTiers.find(
        (t) => t.upToMonthlyNet === null || netMonthly <= t.upToMonthlyNet,
      ) ?? p.autonomo.monthlyQuotaTiers[p.autonomo.monthlyQuotaTiers.length - 1];
    const quota = tier.quota * 12;
    contributions = [{ name: "Autónomo social security quota", amount: quota }];
    // The income-tax base takes the same share as gastos de difícil
    // justificación, which art. 30.2.4ª LIRPF caps at €2,000 a year.
    const netOfQuota = Math.max(0, grossTotal - quota);
    taxBase =
      netOfQuota - Math.min(netOfQuota * p.autonomo.expenseRate, p.autonomo.expenseCap);
  } else {
    const ssOf = (gross: number) => Math.min(gross, p.employee.ceilingAnnual) * p.employee.rate;
    const ss = ssOf(input.grossAnnual) + (married ? ssOf(input.spouseGrossAnnual) : 0);
    contributions = [{ name: "Social security (employee)", amount: ss }];
    taxBase = Math.max(
      0,
      grossTotal - ss - p.otherExpensesDeduction * (married && input.spouseGrossAnnual > 0 ? 2 : 1),
    );
  }

  if (married) taxBase = Math.max(0, taxBase - p.jointReduction);

  const minimum = p.personalMinimum * (married ? 2 : 1) + esChildMinimum(p, input.children);
  const taxOnBase = progressiveTax(scale, taxBase);
  const minimumRelief = progressiveTax(scale, Math.min(minimum, taxBase));
  const incomeTax = Math.max(0, taxOnBase - minimumRelief);

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee"
      ? grossTotal +
        (Math.min(input.grossAnnual, p.employerCeilingAnnual) +
          (married ? Math.min(input.spouseGrossAnnual, p.employerCeilingAnnual) : 0)) *
          p.employerRate
      : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    { label: "Tax base", amount: taxBase },
    { label: "Tax on base (scale)", amount: taxOnBase },
    { label: "Relief for personal & family minimum", amount: -minimumRelief },
    { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
    { label: "Net income", amount: net },
  ];

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employerCost,
    notes,
    steps,
  };
}

// ---------------------------------------------------------------------------
// Beckham law — flat scale on employment income, taxed per person
// ---------------------------------------------------------------------------

export interface ESBeckhamParams {
  brackets: Bracket[];
  employee: { rate: number; ceilingAnnual: number };
  employerRate: number;
  employerCeilingAnnual: number;
}

const beckhamParams2025: ESBeckhamParams = {
  brackets: [
    { upTo: 600000, rate: 0.24 },
    { upTo: null, rate: 0.47 },
  ],
  employee: params2025.employee,
  employerRate: params2025.employerRate,
  employerCeilingAnnual: params2025.employerCeilingAnnual,
};

const beckhamParams2024: ESBeckhamParams = {
  ...beckhamParams2025,
  employee: params2024.employee,
  employerRate: params2024.employerRate,
  employerCeilingAnnual: params2024.employerCeilingAnnual,
};

export const beckhamEligibility: EligibilityCheck[] = [
  {
    id: "es-beckham-employee",
    kind: "employmentType",
    employmentType: "employee",
    label: "Moving to Spain as an employee (the regime is not open to the self-employed).",
  },
  {
    id: "es-beckham-not-resident",
    kind: "notRecentlyResident",
    years: 5,
    label: "Not tax-resident in Spain in the five tax years before the move.",
  },
  {
    id: "es-beckham-window",
    kind: "maxYearsResident",
    years: 6,
    label: "Within the year of the move plus the following five tax years.",
  },
  {
    id: "es-beckham-activity",
    kind: "declared",
    label:
      "The move is linked to a qualifying employment contract, a directorship, or a recognised highly-qualified activity.",
  },
];

function calcESBeckham(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ESBeckhamParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const ssOf = (gross: number) => Math.min(gross, p.employee.ceilingAnnual) * p.employee.rate;
  const ss = ssOf(input.grossAnnual) + (married ? ssOf(input.spouseGrossAnnual) : 0);
  const contributions = [{ name: "Social security (employee)", amount: ss }];

  const taxOf = (gross: number) => progressiveTax(p.brackets, Math.max(0, gross));
  const incomeTax = taxOf(input.grossAnnual) + (married ? taxOf(input.spouseGrossAnnual) : 0);

  const net = grossTotal - incomeTax - ss;
  const employerCost =
    grossTotal +
    (Math.min(input.grossAnnual, p.employerCeilingAnnual) +
      (married ? Math.min(input.spouseGrossAnnual, p.employerCeilingAnnual) : 0)) *
      p.employerRate;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employerCost,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: ss, kind: "deduction" as const },
      { label: "Employment income taxed at the flat scale", amount: grossTotal },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const AEAT = {
  sourceName: "Agencia Tributaria",
  sourceUrl: "https://sede.agenciatributaria.gob.es/",
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "ES",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (state + regional scale)",
    params: params2025,
    ...AEAT,
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "State scale plus the chosen community's autonomic scale; the default is the supplementary scale used where a community sets none.",
      "Basque Country and Navarre run their own foral IRPF systems and are not modeled; regional personal minimums, deductions and credits are not modeled either.",
      "Reduction for low salaries (rendimientos del trabajo) not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "ES",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Autónomo (estimación directa simplificada)",
    params: params2025,
    sourceName: "Seguridad Social / Agencia Tributaria",
    sourceUrl: "https://portal.seg-social.gob.es/",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "RETA quota read from the income-based table; the tramo is fixed for the year rather than regularised against actual income.",
      "Gastos de difícil justificación at 7% of the net after the quota, capped at €2,000 (art. 30.2.4ª LIRPF); no other business expenses are deducted.",
      "State scale plus the chosen community's autonomic scale; Basque Country and Navarre run their own foral systems and are not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "ES",
    taxYear: 2025,
    employmentType: "employee",
    regime: "beckham",
    regimeName: "Beckham law (régimen de impatriados)",
    eligibility: beckhamEligibility,
    params: beckhamParams2025,
    sourceName: "Agencia Tributaria — art. 93 Ley 35/2006",
    sourceUrl: "https://sede.agenciatributaria.gob.es/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Applies for the year of the move plus the five following tax years (6 years total).",
      "Requires not having been Spanish tax resident in the five tax years before the move, and a move linked to an employment contract or qualifying activity.",
      "Flat 24% on employment income up to €600,000 and 47% above; no personal or family minimums, no joint filing, contributions not deductible.",
      "Only Spanish-source employment income is modeled; the regime's treatment of foreign income and wealth tax is not.",
    ],
  },
];

export const ES: CountryModule = {
  country: { code: "ES", name: "Spain", currency: "EUR", flag: "🇪🇸", active: true },
  calculator: calcES,
  rules: [
    ...rules2025,
    ...priorYear(rules2025, { "": params2024, beckham: beckhamParams2024 }),
  ],
  content: {
    regionLabel: "Autonomous community",
    mechanism: {
      employee: [
        "IRPF uses the combined state + regional scale. Instead of a tax-free bracket, Spain taxes the full base and then subtracts the tax computed on the personal and family minimum (mínimo personal y familiar) — €5,550 per adult plus rising amounts per child.",
        "Employees deduct social security and a flat €2,000 other-expenses deduction; joint filing adds a €3,400 reduction.",
        "Social security is a flat rate on gross up to a ceiling; the employer pays around 30% on top.",
      ],
      self_employed: [
        "Autónomos pay a monthly social security quota that depends on their net income tier (real-income system), plus IRPF on net income after a flat expense allowance.",
        "The personal and family minimums apply the same way as for employees.",
      ],
    },
    bracketTable: (params, _et, regionCode) => {
      const p = params as ESParams;
      const region = selectRegion(p.regions ?? [], regionCode);
      return {
        title: "IRPF scale (state + regional)",
        rows: bracketRows(esScale(p, regionCode), eur),
        note: `State scale combined with the autonomic scale of ${region?.name ?? "the default region"}.`,
      };
    },
    parameters: (params, et) => {
      const p = params as ESParams;
      const rows: ParameterRow[] = [
        { label: "Personal minimum", value: eur(p.personalMinimum) },
        {
          label: "Child minimums (1st…4th+)",
          value: p.childMinimums.map((m) => eur(m)).join(" / "),
        },
      ];
      if (et === "employee") {
        rows.push(
          { label: "Other-expenses deduction", value: eur(p.otherExpensesDeduction) },
          {
            label: "Employee social security",
            value: `${pc(p.employee.rate, 2)} up to ${eur(p.employee.ceilingAnnual)}`,
          },
          {
            label: "Employer social security",
            value: `${pc(p.employerRate, 2)} up to ${eur(p.employerCeilingAnnual)}`,
          },
        );
      } else {
        rows.push({
          label: "Flat expense allowance",
          value: `${pc(p.autonomo.expenseRate)}, cap ${eur(p.autonomo.expenseCap)}`,
        });
      }
      return rows;
    },
  },
  regimes: [
    {
      id: "beckham",
      calculator: calcESBeckham,
      content: {
        mechanism: [
          "Employment income is taxed at a flat 24% up to €600,000 and 47% above it, instead of the state plus autonomic progressive scale.",
          "The personal and family minimums, joint filing and the regional scale do not apply — every euro is taxed from the first one, so the regime only pays off above roughly €60,000.",
          "Social security is unchanged: the same contributions as any employee, and they are not deductible from the taxable base.",
        ],
        bracketTable: (params) => ({
          title: "Flat scale (régimen de impatriados)",
          rows: bracketRows((params as ESBeckhamParams).brackets, eur),
          note: "Applied to each person's employment income separately.",
        }),
        parameters: (params) => {
          const p = params as ESBeckhamParams;
          return [
            {
              label: "Social security (employee)",
              value: `${pc(p.employee.rate, 2)} up to ${eur(p.employee.ceilingAnnual)}`,
            },
            { label: "Employer social rate", value: pc(p.employerRate) },
          ];
        },
      },
    },
  ],
};
