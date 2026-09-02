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
import { bracketRows, eur, eur0, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule, ParameterRow } from "./types";

// ---------------------------------------------------------------------------
// Netherlands — box 1 with general & labour tax credits (individual taxation)
// ---------------------------------------------------------------------------

export interface NLParams {
  brackets: Bracket[];
  generalCredit: { max: number; phaseOutFrom: number; phaseOutRate: number };
  labourCredit: {
    pieces: { upTo: number | null; rate: number }[]; // build-up/phase-out segments
  };
  employerRate: number;
  employerRateCeiling: number;
  selfEmployed: {
    entrepreneurDeduction: number;
    profitExemptionRate: number;
    zvwRate: number;
    zvwCeiling: number;
  };
}

function nlLabourCredit(p: NLParams, income: number): number {
  let credit = 0;
  let lower = 0;
  for (const piece of p.labourCredit.pieces) {
    const upper = piece.upTo ?? Infinity;
    if (income <= lower) break;
    const slice = Math.min(income, upper) - lower;
    credit += slice * piece.rate;
    lower = upper;
  }
  return Math.max(0, credit);
}

function calcNLPerson(p: NLParams, gross: number, employmentType: string) {
  if (gross <= 0)
    return {
      tax: 0,
      contributions: [] as ContributionLine[],
      employerExtra: 0,
      taxableIncome: 0,
      grossTax: 0,
      credits: 0,
    };

  let taxableIncome = gross;
  const contributions: ContributionLine[] = [];

  if (employmentType === "self_employed") {
    const afterDeduction = Math.max(0, gross - p.selfEmployed.entrepreneurDeduction);
    taxableIncome = afterDeduction * (1 - p.selfEmployed.profitExemptionRate);
    contributions.push({
      name: "Zvw health contribution",
      amount: Math.min(taxableIncome, p.selfEmployed.zvwCeiling) * p.selfEmployed.zvwRate,
    });
  }

  const grossTax = progressiveTax(p.brackets, taxableIncome);
  const generalCredit = Math.max(
    0,
    p.generalCredit.max -
      Math.max(0, taxableIncome - p.generalCredit.phaseOutFrom) * p.generalCredit.phaseOutRate,
  );
  const labourCredit = nlLabourCredit(p, taxableIncome);
  const tax = Math.max(0, grossTax - generalCredit - labourCredit);

  const employerExtra =
    employmentType === "employee"
      ? Math.min(gross, p.employerRateCeiling) * p.employerRate
      : 0;

  return {
    tax,
    contributions,
    employerExtra,
    taxableIncome,
    grossTax,
    credits: Math.min(grossTax, generalCredit + labourCredit),
  };
}

function calcNL(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as NLParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";

  const primary = calcNLPerson(p, input.grossAnnual, input.employmentType);
  const spouse = married
    ? calcNLPerson(p, input.spouseGrossAnnual, input.employmentType)
    : {
        tax: 0,
        contributions: [],
        employerExtra: 0,
        taxableIncome: 0,
        grossTax: 0,
        credits: 0,
      };

  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const incomeTax = primary.tax + spouse.tax;
  const contributions = [...primary.contributions];
  const spouseContrib = sum(spouse.contributions);
  if (spouseContrib > 0)
    contributions.push({ name: "Spouse Zvw contribution", amount: spouseContrib });

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee"
      ? grossTotal + primary.employerExtra + spouse.employerExtra
      : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    {
      label: "Taxable income (each person taxed individually)",
      amount: primary.taxableIncome + spouse.taxableIncome,
    },
    { label: "Tax before credits", amount: primary.grossTax + spouse.grossTax },
    {
      label: "General & labour tax credits",
      amount: -(primary.credits + spouse.credits),
    },
    { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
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
// Netherlands — 30% ruling: part of the same gross salary paid tax-free
// ---------------------------------------------------------------------------

export interface NLRuling30Params extends NLParams {
  ruling: { exemptRate: number; salaryCap: number; minimumTaxableSalary: number };
}

function calcNLRuling30(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as NLRuling30Params;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const exemptOf = (gross: number) =>
    Math.min(Math.max(0, gross), p.ruling.salaryCap) * p.ruling.exemptRate;
  const exempt =
    exemptOf(input.grossAnnual) + (married ? exemptOf(input.spouseGrossAnnual) : 0);

  const primary = calcNLPerson(p, input.grossAnnual - exemptOf(input.grossAnnual), "employee");
  const spouse = married
    ? calcNLPerson(p, input.spouseGrossAnnual - exemptOf(input.spouseGrossAnnual), "employee")
    : { tax: 0, grossTax: 0, credits: 0, taxableIncome: 0 };

  const incomeTax = primary.tax + spouse.tax;
  const net = grossTotal - incomeTax;
  const employerExtraOf = (gross: number) =>
    Math.min(Math.max(0, gross), p.employerRateCeiling) * p.employerRate;
  const employerCost =
    grossTotal +
    employerExtraOf(input.grossAnnual) +
    (married ? employerExtraOf(input.spouseGrossAnnual) : 0);

  return {
    incomeTax,
    contributions: [],
    netAnnual: net,
    employerCostAnnual: employerCost,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Tax-free allowance (30% ruling)", amount: -exempt },
      { label: "Taxable income", amount: primary.taxableIncome + spouse.taxableIncome },
      { label: "Tax before credits", amount: primary.grossTax + spouse.grossTax },
      { label: "General & labour tax credits", amount: -(primary.credits + spouse.credits) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const nlParams: NLParams = {
  brackets: [
    { upTo: 38441, rate: 0.3582 },
    { upTo: 76817, rate: 0.3748 },
    { upTo: null, rate: 0.495 },
  ],
  generalCredit: { max: 3068, phaseOutFrom: 28406, phaseOutRate: 0.06337 },
  labourCredit: {
    pieces: [
      { upTo: 12169, rate: 0.08053 },
      { upTo: 26288, rate: 0.3003 },
      { upTo: 43071, rate: 0.02258 },
      { upTo: 129078, rate: -0.0651 },
      { upTo: null, rate: 0 },
    ],
  },
  employerRate: 0.18,
  employerRateCeiling: 75864,
  selfEmployed: {
    entrepreneurDeduction: 2470,
    profitExemptionRate: 0.127,
    zvwRate: 0.0526,
    zvwCeiling: 75864,
  },
};

const nlParams2024: NLParams = {
  brackets: [
    { upTo: 75518, rate: 0.3697 },
    { upTo: null, rate: 0.495 },
  ],
  generalCredit: { max: 3362, phaseOutFrom: 24812, phaseOutRate: 0.0663 },
  labourCredit: {
    pieces: [
      { upTo: 11490, rate: 0.08425 },
      { upTo: 24820, rate: 0.31433 },
      { upTo: 39957, rate: 0.02471 },
      { upTo: 124934, rate: -0.0651 },
      { upTo: null, rate: 0 },
    ],
  },
  employerRate: 0.18,
  employerRateCeiling: 71628,
  selfEmployed: {
    entrepreneurDeduction: 3750,
    profitExemptionRate: 0.1331,
    zvwRate: 0.0532,
    zvwCeiling: 71628,
  },
};

const nlRuling30Params: NLRuling30Params = {
  ...nlParams,
  ruling: { exemptRate: 0.3, salaryCap: 246000, minimumTaxableSalary: 46660 },
};

const nlRuling30Params2024: NLRuling30Params = {
  ...nlParams2024,
  ruling: { exemptRate: 0.3, salaryCap: 233000, minimumTaxableSalary: 46107 },
};

const ruling30Eligibility = (p: typeof nlRuling30Params): EligibilityCheck[] => [
  {
    id: "nl-ruling30-employee",
    kind: "employmentType",
    employmentType: "employee",
    label: "Employed by a Dutch withholding agent (the ruling does not apply to the self-employed).",
  },
  {
    id: "nl-ruling30-window",
    kind: "maxYearsResident",
    years: 5,
    label: "Within five years of the start of the Dutch employment.",
  },
  {
    id: "nl-ruling30-salary",
    kind: "minimumGross",
    amount: Math.round(p.ruling.minimumTaxableSalary / (1 - p.ruling.exemptRate)),
    label: `Gross salary of at least ${eur0(
      p.ruling.minimumTaxableSalary / (1 - p.ruling.exemptRate),
    )}, leaving the required taxable salary of ${eur0(p.ruling.minimumTaxableSalary)}.`,
  },
  {
    id: "nl-ruling30-recruited",
    kind: "declared",
    label:
      "Recruited from abroad, having lived more than 150 km from the Dutch border for at least 16 of the 24 months before starting.",
  },
];

// One annex carries the whole Dutch year: the box 1 brackets, both credits,
// the Zvw rate and ceiling, and the 30%-regeling's two thresholds. Its 2024
// sibling is the same publication, which is why both years read alike.
const ANNEX_2025 = "https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2025-lh2091b51fd.pdf";

const rules2025: RuleSeed[] = [
  {
    countryCode: "NL",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (Box 1)",
    params: nlParams,
    sourceName: "Belastingdienst — tarieven, bedragen en percentages loonheffingen vanaf 1 januari 2025",
    sourceUrl: ANNEX_2025,
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Taxed individually (no joint filing in NL); credits per earner.",
      "Child benefits (kinderbijslag/kindgebonden budget) are allowances, not tax — not modeled.",
      "Employer cost approximated at 18% up to premium ceiling.",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "NL",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Zelfstandige (with zelfstandigenaftrek)",
    params: nlParams,
    sourceName: "Belastingdienst — tarieven, bedragen en percentages loonheffingen vanaf 1 januari 2025",
    sourceUrl: ANNEX_2025,
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The year's zelfstandigenaftrek and mkb-winstvrijstelling are applied; the hours criterion is assumed met.",
      "Starter's deduction and the FOR are not modeled; the Zvw contribution is charged on taxable profit and is not itself deductible.",
    ],
    status: "verified",
    verifiedAt: "2026-08-19",
  },
  {
    countryCode: "NL",
    taxYear: 2025,
    employmentType: "employee",
    regime: "ruling30",
    regimeName: "30% ruling (30%-regeling)",
    eligibility: ruling30Eligibility(nlRuling30Params),
    params: nlRuling30Params,
    sourceName: "Belastingdienst — 30%-regeling: inkomensgrens €46.660 en aftopping op de WNT-norm van €246.000",
    sourceUrl: ANNEX_2025,
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Applies for a maximum of five years from the start of the employment.",
      "Requires recruitment from abroad (more than 150 km from the Dutch border for two of the preceding two years) and a taxable salary of at least the year's threshold.",
      "30% of salary paid tax-free, capped at the year's WNT norm; the reduction to 27% from 2027 is not modeled.",
      "The lower salary threshold for someone under 30 holding a master's degree is not modeled; the general threshold is applied to everyone.",
      "Employer cost is unchanged — the exemption is a reallocation of the same gross salary.",
    ],
  },
];

export const NL: CountryModule = {
  country: { code: "NL", name: "Netherlands", currency: "EUR", flag: "🇳🇱", active: true },
  calculator: calcNL,
  rules: [
    ...rules2025,
    ...priorYearVerified(
      rules2025,
      { "": nlParams2024, ruling30: nlRuling30Params2024 },
      {
        verifiedAt: "2026-08-31",
        eligibility: { ruling30: ruling30Eligibility(nlRuling30Params2024) },
        sourceUrl: bothTypes(
          "https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2024-lh2091b42fd.pdf",
        ),
        sourceName: bothTypes(
          "Belastingdienst — tarieven, bedragen en percentages loonheffingen vanaf 1 januari 2024",
        ),
        notes: {
          "": [
            "2024 still had two bands rather than three: 36.97% to €75,518 and 49.5% above, the first of them split in two only from 2025.",
            "The employer's 18% is the current year's rate carried; the ceiling under it is 2024's own €71,628, which is also the maximum income the Zvw contribution is charged on.",
          ],
        },
      },
    ),
  ],
  content: {
    // 2024 still had two brackets, the first split in two only from 2025, so
    // the count is read off the year's own table rather than written down
    mechanism: (params, et) => {
      const p = params as NLParams;
      if (et === "self_employed")
        return [
          "The self-employed deduct the entrepreneur allowance (zelfstandigenaftrek) and the SME profit exemption before the same box 1 brackets and credits.",
          "They pay the income-related Zvw health contribution themselves; there is no mandatory pension or unemployment insurance.",
        ];
      return [
        `Box 1 income tax has ${p.brackets.length === 3 ? "three" : "two"} brackets, but the real shape comes from two credits: the general tax credit (algemene heffingskorting), which phases out with income, and the labour tax credit (arbeidskorting), which builds up and then phases out.`,
        "The Netherlands taxes individuals — marriage does not change the household's total tax, and there is no child-driven income tax relief in this model.",
        "Employee social insurance is folded into the first bracket's rate; the employer pays insurance premiums on top.",
      ];
    },
    bracketTable: (params) => ({
      title: "Box 1 brackets",
      rows: bracketRows((params as NLParams).brackets, eur),
      note: "Credits (general + labour) are subtracted after applying the brackets.",
    }),
    parameters: (params, et) => {
      const p = params as NLParams;
      const rows: ParameterRow[] = [
        {
          label: "General tax credit",
          value: `max ${eur(p.generalCredit.max)}, phases out from ${eur(p.generalCredit.phaseOutFrom)}`,
        },
      ];
      if (et === "employee") {
        rows.push({
          label: "Employer premiums",
          value: `${pc(p.employerRate, 1)} up to ${eur(p.employerRateCeiling)}`,
        });
      } else {
        rows.push(
          { label: "Entrepreneur allowance", value: eur(p.selfEmployed.entrepreneurDeduction) },
          { label: "SME profit exemption", value: pc(p.selfEmployed.profitExemptionRate, 2) },
          { label: "Zvw health contribution", value: `${pc(p.selfEmployed.zvwRate, 2)} up to ${eur(p.selfEmployed.zvwCeiling)}` },
        );
      }
      return rows;
    },
  },
  regimes: [
    {
      id: "ruling30",
      calculator: calcNLRuling30,
      content: {
        mechanism: [
          "Up to 30% of the salary is paid as a tax-free allowance for extraterritorial costs; only the remaining 70% is taxed in box 1.",
          "The exemption is capped: 30% is taken of salary up to the WNT norm, so the benefit stops growing above that ceiling.",
          "Because the taxable salary falls, the general and labour tax credits are recomputed on the lower figure — part of the benefit is given back through credit phase-out.",
          "The employer pays the same gross salary either way; the ruling reallocates it rather than reducing it.",
        ],
        bracketTable: (params) => ({
          title: "Box 1 scale (applied to the taxed 70%)",
          rows: bracketRows((params as NLRuling30Params).brackets, eur),
        }),
        parameters: (params) => {
          const p = params as NLRuling30Params;
          return [
            { label: "Tax-free share of salary", value: pc(p.ruling.exemptRate) },
            { label: "Capped at salary of", value: eur(p.ruling.salaryCap) },
            { label: "Maximum tax-free amount", value: eur(p.ruling.salaryCap * p.ruling.exemptRate) },
            { label: "Minimum taxable salary required", value: eur(p.ruling.minimumTaxableSalary) },
            { label: "Employer social rate", value: pc(p.employerRate) },
          ];
      },
    },
    },
  ],
};
