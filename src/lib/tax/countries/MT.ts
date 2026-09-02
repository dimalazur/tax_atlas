import type { CountryResult, HouseholdInput, RuleSeed, TaxRuleDoc } from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { BracketRow, CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Malta — three rate tables, and which one you are on is a family question
// ---------------------------------------------------------------------------

/**
 * A Maltese band is written as a rate on the whole of income less a fixed
 * subtraction, not as a slice. The subtractions are what make the table
 * continuous, and checking that each band meets the next at its own threshold
 * is the check that a table was transcribed as a set.
 */
export interface MTBand {
  upTo: number | null;
  rate: number;
  subtract: number;
}

export interface MTParams {
  /** the three computations: which one applies is decided by the household */
  single: MTBand[];
  married: MTBand[];
  parent: MTBand[];
  classOne: { rate: number; maximum: number };
  employerRate: number;
  classTwo: { rate: number; maximumIncome: number };
}

const taxOn = (bands: MTBand[], income: number) => {
  if (income <= 0) return 0;
  const band = bands.find((b) => b.upTo === null || income <= b.upTo)!;
  return Math.max(0, income * band.rate - band.subtract);
};

/** the computation a household is assessed under, in Malta's own terms */
const tableFor = (p: MTParams, input: HouseholdInput) =>
  input.maritalStatus === "married"
    ? { bands: p.married, name: "Married rates" }
    : input.children > 0
      ? { bands: p.parent, name: "Parent rates" }
      : { bands: p.single, name: "Single rates" };

function calcMT(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as MTParams;
  const self = input.employmentType === "self_employed";
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  // Class 1 is capped per person, not per household, so a couple reaches the
  // ceiling twice; Class 2 is a share of income up to its own maximum.
  const contributionOf = (gross: number) =>
    gross <= 0
      ? 0
      : self
        ? Math.min(gross, p.classTwo.maximumIncome) * p.classTwo.rate
        : Math.min(gross * p.classOne.rate, p.classOne.maximum);
  const employerOf = (gross: number) =>
    gross <= 0 ? 0 : Math.min(gross * p.employerRate, p.classOne.maximum);

  const social =
    contributionOf(input.grossAnnual) + (married ? contributionOf(input.spouseGrossAnnual) : 0);

  // Contributions are not deductible in Malta: the rate table meets the gross.
  const { bands, name } = tableFor(p, input);
  const incomeTax = taxOn(bands, grossTotal);
  const net = grossTotal - social - incomeTax;

  return {
    incomeTax,
    contributions: [
      { name: self ? "Social security (Class 2)" : "Social security (Class 1)", amount: social },
    ],
    netAnnual: net,
    employerCostAnnual: self
      ? null
      : grossTotal +
        employerOf(input.grossAnnual) +
        (married ? employerOf(input.spouseGrossAnnual) : 0),
    notes: [...rule.assumptions, `Assessed under the ${name.toLowerCase()}.`],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social security", amount: social, kind: "deduction" as const },
      { label: `Chargeable income (${name.toLowerCase()})`, amount: grossTotal },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const mtParams: MTParams = {
  single: [
    { upTo: 12000, rate: 0, subtract: 0 },
    { upTo: 16000, rate: 0.15, subtract: 1800 },
    { upTo: 60000, rate: 0.25, subtract: 3400 },
    { upTo: null, rate: 0.35, subtract: 9400 },
  ],
  married: [
    { upTo: 15000, rate: 0, subtract: 0 },
    { upTo: 23000, rate: 0.15, subtract: 2250 },
    { upTo: 60000, rate: 0.25, subtract: 4550 },
    { upTo: null, rate: 0.35, subtract: 10550 },
  ],
  parent: [
    { upTo: 13000, rate: 0, subtract: 0 },
    { upTo: 17500, rate: 0.15, subtract: 1950 },
    { upTo: 60000, rate: 0.25, subtract: 3700 },
    { upTo: null, rate: 0.35, subtract: 9700 },
  ],
  classOne: { rate: 0.1, maximum: 2830.36 },
  employerRate: 0.1,
  classTwo: { rate: 0.15, maximumIncome: 28303.35 },
};

// 2024, before the widening announced in the 2025 budget — which was the
// largest change to the Maltese tables in years, moving the single zero band
// from €9,100 to €12,000.
//
// Each 2024 computation has five rows rather than four, and the extra one is
// easy to miss because it does not change the rate: the 25% band is cut in two
// and the subtraction falls at the cut — €2,815 to €2,725 for a single person
// at €19,500. That step is the tax rebate finishing its withdrawal, and dropping
// it understates the tax of everyone above the cut by the difference. The 2025
// widening absorbed the step, which is why the current year has four rows.
const mtParams2024: MTParams = {
  ...mtParams,
  single: [
    { upTo: 9100, rate: 0, subtract: 0 },
    { upTo: 14500, rate: 0.15, subtract: 1365 },
    { upTo: 19500, rate: 0.25, subtract: 2815 },
    { upTo: 60000, rate: 0.25, subtract: 2725 },
    { upTo: null, rate: 0.35, subtract: 8725 },
  ],
  married: [
    { upTo: 12700, rate: 0, subtract: 0 },
    { upTo: 21200, rate: 0.15, subtract: 1905 },
    { upTo: 28700, rate: 0.25, subtract: 4025 },
    { upTo: 60000, rate: 0.25, subtract: 3905 },
    { upTo: null, rate: 0.35, subtract: 9905 },
  ],
  parent: [
    { upTo: 10500, rate: 0, subtract: 0 },
    { upTo: 15800, rate: 0.15, subtract: 1575 },
    { upTo: 21200, rate: 0.25, subtract: 3155 },
    { upTo: 60000, rate: 0.25, subtract: 3050 },
    { upTo: null, rate: 0.35, subtract: 9050 },
  ],
  // €53.23 a week in 2024 rather than €54.43, and the Class 2 ceiling the
  // income at which 15% of it reaches €79.84 a week rather than €81.64
  classOne: { ...mtParams.classOne, maximum: 2767.96 },
  classTwo: { ...mtParams.classTwo, maximumIncome: 27679.35 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "MT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Employment (single, married or parent rates)",
    params: mtParams,
    sourceName: "Commissioner for Tax and Customs",
    sourceUrl: "https://cfr.gov.mt/en/individuals/Pages/Tax-Rates.aspx",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "A married household is assessed jointly under the married rates; a couple may instead elect separate computations, which is better where both earn similar amounts.",
      "A single person with children is assessed under the parent rates, which is what those rates exist for.",
      "Social security contributions are not deducted from chargeable income — Maltese tax meets the gross.",
      "Class 1 contributions are 10% of the basic wage, capped per person at the maximum for someone born on or after 1 January 1962; those born earlier have a lower ceiling.",
      "The employer's maternity fund contribution of 0.3% is not included in the employer cost.",
      "The bands are those widened by the 2025 budget, the largest change to the Maltese tables in years.",
    ],
  },
  {
    countryCode: "MT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Self-occupied (Class 2 contributions)",
    params: mtParams,
    sourceName: "Department of Social Security",
    sourceUrl: "https://socialsecurity.gov.mt/en/contributory-social-security-contributions/",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Class 2 contributions are 15% of income up to the statutory maximum; the law charges them on the previous year's net income, which is taken here to equal the current year's.",
      "The statutory minimum weekly Class 2 contribution, which applies to a very small business, is not modeled.",
      "Income entered is business income: expenses are assumed already deducted, and contributions are not deductible in any case.",
      "The same three rate tables apply to business income as to a salary.",
    ],
  },
];

/** a Maltese table as rows, with the subtraction written into the range */
const bandRows = (bands: MTBand[]): BracketRow[] => {
  let lower = 0;
  return bands.map((b) => {
    const range = b.upTo === null ? `above ${eur0(lower)}` : `${eur0(lower)} – ${eur0(b.upTo)}`;
    lower = b.upTo ?? lower;
    return {
      range,
      rate: b.subtract ? `${pc(b.rate)} less ${eur0(b.subtract)}` : pc(b.rate),
    };
  });
};

export const MT: CountryModule = {
  country: { code: "MT", name: "Malta", currency: "EUR", flag: "🇲🇹", active: true },
  calculator: calcMT,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": mtParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://mtca.gov.mt/personal-tax/tax-rates/tax-ratesindividuals/2024",
          name: "Malta Tax and Customs Administration",
        },
        self_employed: {
          url: "https://mtca.gov.mt/personal-tax/fss/social-security-contribution-rates/class-2---social-security-contribution-rates/2024",
          name: "Malta Tax and Customs Administration",
        },
      },
      notes: {
        "": [
          "The bands are 2024's, before the 2025 budget widened them: the zero band ended at €9,100 single, €12,700 married and €10,500 parent.",
          "Each 2024 computation carries a fifth row the 2025 tables do not — the 25% band split at €19,500 single, €28,700 married and €21,200 parent, where the subtraction falls as the tax rebate finishes withdrawing.",
          "Class 1 was capped at €53.23 a week in 2024, and Class 2's 15% stopped at €27,679.35 of income rather than €28,303.35.",
        ],
      },
    }),
  ],
  content: {
    // the Class 2 ceiling moved between the years, so the figure the trade's
    // contribution stops at is computed from the year's own parameters
    mechanism: (params, et) => {
      const p = params as MTParams;
      if (et === "self_employed")
        return [
          `A self-occupied person pays Class 2 contributions at ${pc(p.classTwo.rate, 0)} of income, up to a maximum income of ${eur(p.classTwo.maximumIncome)} — so the contribution stops at ${eur(p.classTwo.rate * p.classTwo.maximumIncome)} however large the business.`,
          "That is half again what an employee pays, but it replaces both sides of the payslip rather than only one.",
          "The income tax tables are the same three as an employee's, and contributions are no more deductible here than there.",
        ];
      return [
        "Malta has three rate tables rather than one, and which applies is a question about the household: single, married, or parent for someone bringing up children alone.",
        "Each band is written as a rate on the whole of income less a fixed sum, which is why the tables look odd and behave exactly like ordinary bands.",
        "The married table is a joint assessment on the couple's combined income, so it helps a single-earner household and can cost a two-earner one — which is why a couple may elect to be computed separately instead.",
        "Contributions are 10% for the employee and 10% for the employer, each capped, and neither is deductible from chargeable income.",
      ];
    },
    bracketTable: (params) => ({
      title: "Income tax — single rates",
      rows: bandRows((params as MTParams).single),
      note: "Married and parent computations use their own tables, with wider zero bands.",
    }),
    parameters: (params, et) => {
      const p = params as MTParams;
      return [
        { label: "Zero band (single)", value: eur0(p.single[0].upTo ?? 0) },
        { label: "Zero band (married)", value: eur0(p.married[0].upTo ?? 0) },
        { label: "Zero band (parent)", value: eur0(p.parent[0].upTo ?? 0) },
        ...(et === "employee"
          ? [
              { label: "Class 1 (employee)", value: pc(p.classOne.rate) },
              { label: "Class 1 annual maximum", value: eur(p.classOne.maximum) },
              { label: "Employer contributions", value: pc(p.employerRate) },
            ]
          : [
              { label: "Class 2 rate", value: pc(p.classTwo.rate) },
              { label: "Maximum income charged", value: eur(p.classTwo.maximumIncome) },
              {
                label: "Maximum contribution",
                value: eur(p.classTwo.maximumIncome * p.classTwo.rate),
              },
            ]),
      ];
    },
  },
};
