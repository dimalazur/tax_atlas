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
import { bracketRows, eur, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Portugal — progressive scale, quociente conjugal, per-child credit
// ---------------------------------------------------------------------------

export interface PTParams {
  brackets: Bracket[];
  specificDeduction: number;
  childCredit: number;
  employeeSocialRate: number;
  employerRate: number;
  selfEmployed: { taxableCoefficient: number; socialEffectiveRate: number };
}

function calcPT(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PTParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  let contributions: ContributionLine[];
  let taxableTotal: number;

  if (input.employmentType === "self_employed") {
    contributions = [
      {
        name: "Social security (independent worker)",
        amount: grossTotal * p.selfEmployed.socialEffectiveRate,
      },
    ];
    taxableTotal = grossTotal * p.selfEmployed.taxableCoefficient;
  } else {
    contributions = [
      { name: "Social security (employee)", amount: grossTotal * p.employeeSocialRate },
    ];
    // dedução específica: the higher of the fixed amount and the earner's own SS
    const taxableOf = (gross: number) =>
      gross > 0
        ? Math.max(0, gross - Math.max(p.specificDeduction, gross * p.employeeSocialRate))
        : 0;
    taxableTotal =
      taxableOf(input.grossAnnual) + (married ? taxableOf(input.spouseGrossAnnual) : 0);
  }

  const divisor = married ? 2 : 1;
  const taxBeforeCredits = progressiveTax(p.brackets, taxableTotal / divisor) * divisor;
  const childCredit = Math.min(taxBeforeCredits, input.children * p.childCredit);
  const incomeTax = Math.max(0, taxBeforeCredits - childCredit);

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    { label: "Taxable income", amount: taxableTotal },
    { label: "Tax before credits", amount: taxBeforeCredits },
    { label: "Child tax credit", amount: -childCredit || 0 },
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
// Portugal — IFICI: flat rate on eligible employment income
// ---------------------------------------------------------------------------

export interface PTIficiParams {
  flatRate: number;
  employeeSocialRate: number;
  /** art. 58.º-A taxes the *net* category income, so the same deduction applies */
  specificDeduction: number;
  employerRate: number;
}

function calcPTIfici(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PTIficiParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const ss = grossTotal * p.employeeSocialRate;
  const contributions = [{ name: "Social security (employee)", amount: ss }];
  // art. 58.º-A EBF taxes "os rendimentos líquidos das categorias A e B" — the
  // net income, which for a salary means after the dedução específica of art.
  // 25.º CIRS. The flat rate replaces the scale, not the deduction under it.
  const taxableOf = (gross: number) =>
    gross > 0
      ? Math.max(0, gross - Math.max(p.specificDeduction, gross * p.employeeSocialRate))
      : 0;
  const taxable =
    taxableOf(input.grossAnnual) + (married ? taxableOf(input.spouseGrossAnnual) : 0);
  const incomeTax = taxable * p.flatRate;
  const net = grossTotal - incomeTax - ss;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: grossTotal * (1 + p.employerRate),
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: ss, kind: "deduction" as const },
      { label: "Eligible income taxed at the flat rate", amount: taxable },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const ptParams: PTParams = {
  brackets: [
    { upTo: 8059, rate: 0.125 },
    { upTo: 12160, rate: 0.16 },
    { upTo: 17233, rate: 0.215 },
    { upTo: 22306, rate: 0.244 },
    { upTo: 28400, rate: 0.314 },
    { upTo: 41629, rate: 0.349 },
    { upTo: 44987, rate: 0.431 },
    { upTo: 83696, rate: 0.446 },
    { upTo: null, rate: 0.48 },
  ],
  specificDeduction: 4462.15,
  childCredit: 600,
  employeeSocialRate: 0.11,
  employerRate: 0.2375,
  selfEmployed: { taxableCoefficient: 0.75, socialEffectiveRate: 0.1498 },
};

// The rates 2024 actually ended with, not the ones it began with: Lei 33/2024
// of 7 August cut six of the nine, back to 1 January, and the withholding
// tables of September and October caught the year up. A reconstruction from
// the budget law alone stops a month too early.
const ptParams2024: PTParams = {
  brackets: [
    { upTo: 7703, rate: 0.13 },
    { upTo: 11623, rate: 0.165 },
    { upTo: 16472, rate: 0.22 },
    { upTo: 21321, rate: 0.25 },
    { upTo: 27146, rate: 0.32 },
    { upTo: 39791, rate: 0.355 },
    { upTo: 43000, rate: 0.435 },
    { upTo: 80000, rate: 0.45 },
    { upTo: null, rate: 0.48 },
  ],
  // art. 25.º: 8.54 × the IAS, which stood at €509.26 in 2024. The €4,104 the
  // reconstruction carried is the fixed floor the article names first, and it
  // has been the smaller of the two since 2023.
  specificDeduction: 4349.08,
  childCredit: 600,
  employeeSocialRate: 0.11,
  employerRate: 0.2375,
  selfEmployed: { taxableCoefficient: 0.75, socialEffectiveRate: 0.1498 },
};

const ificiEligibility: EligibilityCheck[] = [
  {
    id: "pt-ifici-employee",
    kind: "employmentType",
    employmentType: "employee",
    label: "Earning employment income in Portugal (self-employment is modeled separately).",
  },
  {
    id: "pt-ifici-not-resident",
    kind: "notRecentlyResident",
    years: 5,
    label: "Not Portuguese tax-resident in the five years before registering.",
  },
  {
    id: "pt-ifici-window",
    kind: "maxYearsResident",
    years: 10,
    label: "Within ten consecutive years of registering as a Portuguese tax resident.",
  },
  {
    id: "pt-ifici-activity",
    kind: "declared",
    label:
      "Working in a listed eligible activity — scientific research, innovation, or a qualifying company or role.",
  },
];

const ptIficiParams: PTIficiParams = {
  flatRate: 0.2,
  employeeSocialRate: ptParams.employeeSocialRate,
  specificDeduction: ptParams.specificDeduction,
  employerRate: ptParams.employerRate,
};

const ptIficiParams2024: PTIficiParams = {
  ...ptIficiParams,
  specificDeduction: ptParams2024.specificDeduction,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "PT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (IRS geral)",
    params: ptParams,
    // the redação-anterior snapshot, not the live article: art. 68.º now shows
    // 2026's table, and a link to it would refute the nine rates below rather
    // than publish them. Its 2024 sibling is pinned the same way.
    sourceName: "art. 68.º CIRS na redação da Lei n.º 55-A/2025, de 22 de julho",
    sourceUrl:
      "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/ra/Pages/irs68ra_202512.aspx",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Continental scale as the year finally stood, mid-year rate cuts included — Lei 33/2024 for 2024 and Lei 55-A/2025 for 2025; bracket math computed progressively (parcela a abater equivalent).",
      "Dedução específica replaced by employee SS contributions when higher (art. 25.º/2 CIRS).",
      "General family expense deductions beyond child credit not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "PT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Trabalhador independente (regime simplificado)",
    params: ptParams,
    sourceName: "Autoridade Tributária / Segurança Social",
    sourceUrl: "https://www.seg-social.pt/trabalhadores-independentes",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "75% coefficient (services); social security at 21.4% on 70% of income.",
      "First-year social security exemption not modeled; the contribution base is uncapped here, where the law caps it at 12× the IAS per month.",
      "The 25% left untaxed by the coefficient is granted in full; the requirement to justify expenses against part of it is not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-19",
  },
  {
    countryCode: "PT",
    taxYear: 2025,
    employmentType: "employee",
    regime: "ifici",
    regimeName: "IFICI (NHR successor)",
    eligibility: ificiEligibility,
    params: ptIficiParams,
    sourceName: "art. 58.º-A EBF — taxa especial de 20% sobre os rendimentos líquidos das categorias A e B",
    sourceUrl:
      "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/bf_rep/Pages/ebf58a.aspx",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Applies for ten consecutive years from the year of registration as a Portuguese tax resident.",
      "Requires not having been Portuguese tax resident in the previous five years, and employment in a listed eligible activity or entity.",
      "Flat 20% on the net eligible income — the dedução específica still applies, since art. 58.º-A taxes rendimentos líquidos — but no child credit, no quociente conjugal, and no solidarity surcharge.",
      "Income outside the eligible activity is taxed on the general scale and is not modeled here.",
    ],
  },
];

export const PT: CountryModule = {
  country: { code: "PT", name: "Portugal", currency: "EUR", flag: "🇵🇹", active: true },
  calculator: calcPT,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": ptParams2024, ifici: ptIficiParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: bothTypes(
        "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/ra/Pages/irs68ra_202412.aspx",
      ),
      sourceName: bothTypes("art. 68.º CIRS na redação da Lei n.º 33/2024, de 7 de agosto"),
      // the IFICI rate replaces the scale, so Lei 33/2024 says nothing about
      // it; the only figure that moved for that regime is the dedução
      // específica, which art. 25.º sets
      regimeSource: {
        ifici: {
          url: "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/Pages/irs25.aspx",
          name: "art. 25.º CIRS — dedução específica de 2024; a taxa do art. 58.º-A EBF não variou",
        },
      },
      notes: {
        "": [
          "Six of the nine rates were cut by Lei 33/2024 in August, with effect from the start of the year; the figures carried are the ones 2024 was finally assessed on, not the ones the budget law set in January.",
          "The specific deduction is 8.54 times the IAS of €509.26 that year, which is what art. 25.º grants wherever it exceeds the €4,104 floor.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "IRS uses a progressive scale. Employees deduct the dedução específica — the higher of the fixed amount and their own social security contributions.",
        "Married couples are taxed with the quociente conjugal: joint taxable income is halved, taxed, and doubled. Each child gives a fixed tax credit.",
        "Employee social security is 11% of gross; the employer pays 23.75% on top.",
      ],
      self_employed: [
        "Independent workers under the simplified regime are taxed on 75% of income (the 0.75 coefficient); social security is an effective rate on gross.",
        "The quociente conjugal and child credit apply the same way as for employees.",
      ],
    },
    bracketTable: (params) => ({
      title: "IRS scale",
      rows: bracketRows((params as PTParams).brackets, eur),
    }),
    parameters: (params, et) => {
      const p = params as PTParams;
      if (et === "self_employed") {
        return [
          { label: "Taxable coefficient (simplified regime)", value: pc(p.selfEmployed.taxableCoefficient) },
          { label: "Social security (effective)", value: pc(p.selfEmployed.socialEffectiveRate, 2) },
          { label: "Child tax credit", value: eur(p.childCredit) },
        ];
      }
      return [
        { label: "Dedução específica (minimum)", value: eur(p.specificDeduction) },
        { label: "Employee social security", value: pc(p.employeeSocialRate) },
        { label: "Employer social security", value: pc(p.employerRate, 2) },
        { label: "Child tax credit", value: eur(p.childCredit) },
      ];
    },
  },
  regimes: [
    {
      id: "ifici",
      calculator: calcPTIfici,
      content: {
        mechanism: [
          "Eligible employment income is taxed at a flat 20% instead of the progressive IRS scale, which tops out at 48%.",
          "The child credit and the quociente conjugal do not apply, but the dedução específica does: the flat rate replaces the scale, not the deduction beneath it.",
          "Social security is unchanged at the standard employee rate.",
        ],
        bracketTable: (params) => ({
          title: "Flat rate (IFICI)",
          rows: [{ range: "all eligible employment income", rate: pc((params as PTIficiParams).flatRate) }],
        }),
        parameters: (params) => {
          const p = params as PTIficiParams;
          return [
            { label: "Flat rate on eligible income", value: pc(p.flatRate) },
            { label: "Social security (employee)", value: pc(p.employeeSocialRate) },
            { label: "Employer social rate", value: pc(p.employerRate) },
          ];
      },
    },
    },
  ],
};
