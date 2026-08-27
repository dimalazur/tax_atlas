import { progressiveTax, selectRegion } from "../brackets";
import type {
  Bracket,
  CountryResult,
  HouseholdInput,
  RegionOption,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { municipalNote } from "./common";
import { bracketRows, eur, pc } from "./format";
import { priorYear } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Belgium — steep brackets, a marital quotient, and a municipal surcharge
// ---------------------------------------------------------------------------

export interface BERegion extends RegionOption {
  /** additional municipal tax as a share of the assessed income tax */
  municipalRate: number;
}

export interface BEParams {
  brackets: Bracket[];
  taxFreeAllowance: number;
  /** extra tax-free allowance for the first, second, third… child */
  childAllowance: number[];
  socialRate: number;
  professionalExpenses: { rate: number; cap: number };
  maritalQuotient: { rate: number; cap: number };
  employerRate: number;
  selfEmployed: { socialRate: number; ceilingAnnual: number };
  regions: BERegion[];
}

const beChildAllowance = (steps: number[], children: number) =>
  children <= 0 ? 0 : steps[Math.min(children - 1, steps.length - 1)];

function calcBE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as BEParams;
  const region = selectRegion((p.regions ?? []) as BERegion[], input.region);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";
  const employee = input.employmentType === "employee";
  const spouse = married ? input.spouseGrossAnnual : 0;
  const grossTotal = input.grossAnnual + spouse;

  const socialOf = (gross: number) =>
    employee
      ? gross * p.socialRate
      : Math.min(gross, p.selfEmployed.ceilingAnnual) * p.selfEmployed.socialRate;
  const netTaxableOf = (gross: number) => {
    if (gross <= 0) return 0;
    const social = socialOf(gross);
    const expenses = Math.min((gross - social) * p.professionalExpenses.rate, p.professionalExpenses.cap);
    return Math.max(0, gross - social - expenses);
  };

  let bases = [netTaxableOf(input.grossAnnual), ...(married ? [netTaxableOf(spouse)] : [])];
  if (married) {
    // quotient conjugal: part of the higher income is taxed in the other's hands
    const [high, low] = [...bases].sort((a, b) => b - a);
    const transfer = Math.min(high * p.maritalQuotient.rate, p.maritalQuotient.cap) - low;
    if (transfer > 0) bases = [high - transfer, low + transfer];
  }

  const allowance = p.taxFreeAllowance + beChildAllowance(p.childAllowance, input.children);
  const lowestRate = p.brackets[0].rate;
  const beforeSurcharge = bases.reduce(
    (a, base) => a + Math.max(0, progressiveTax(p.brackets, base) - allowance * lowestRate),
    0,
  );
  const municipal = beforeSurcharge * (region?.municipalRate ?? 0);
  const incomeTax = beforeSurcharge + municipal;

  const social = socialOf(input.grossAnnual) + (married ? socialOf(spouse) : 0);
  const contributions = [
    { name: employee ? "Social security (employee)" : "Social contributions (INASTI)", amount: social },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employee ? grossTotal * (1 + p.employerRate) : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: social, kind: "deduction" as const },
      { label: "Taxable income after professional expenses", amount: bases.reduce((a, b) => a + b, 0) },
      { label: "Tax before the municipal surcharge", amount: beforeSurcharge },
      { label: "Municipal surcharge", amount: municipal },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const beRegions: BERegion[] = [
  {
    code: "AVG",
    name: "National average (7.5%)",
    default: true,
    municipalRate: 0.075,
  },
  {
    code: "BRU",
    name: "Brussels (7%)",
    municipalRate: 0.07,
    note: municipalNote("the Brussels-Capital Region", "Additional municipal tax"),
  },
  {
    code: "ANT",
    name: "Antwerp (8%)",
    municipalRate: 0.08,
    note: municipalNote("the city of Antwerp", "Additional municipal tax"),
  },
];

const beParams: BEParams = {
  brackets: [
    { upTo: 16320, rate: 0.25 },
    { upTo: 28800, rate: 0.4 },
    { upTo: 49840, rate: 0.45 },
    { upTo: null, rate: 0.5 },
  ],
  taxFreeAllowance: 10910,
  childAllowance: [1920, 4950, 11090, 17960],
  socialRate: 0.1307,
  professionalExpenses: { rate: 0.3, cap: 5750 },
  maritalQuotient: { rate: 0.3, cap: 12150 },
  employerRate: 0.25,
  selfEmployed: { socialRate: 0.205, ceilingAnnual: 105000 },
  regions: beRegions,
};

// Income year 2024, which Belgium assesses as aanslagjaar 2025: every figure
// below is that assessment year's indexed amount.
const beParams2024: BEParams = {
  ...beParams,
  brackets: [
    { upTo: 15820, rate: 0.25 },
    { upTo: 27920, rate: 0.4 },
    { upTo: 48320, rate: 0.45 },
    { upTo: null, rate: 0.5 },
  ],
  taxFreeAllowance: 10570,
  childAllowance: [1920, 4950, 11090, 17940],
  maritalQuotient: { rate: 0.3, cap: 13050 },
  // 20.5% to €73,447.52 and 14.16% from there to the €108,238.40 ceiling; this
  // model charges the first rate throughout, so the ceiling is what it carries
  selfEmployed: { socialRate: 0.205, ceilingAnnual: 108238.4 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "BE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Werknemer / travailleur salarié",
    params: beParams,
    sourceName: "FOD Financiën / SPF Finances",
    sourceUrl: "https://financien.belgium.be/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Lump-sum professional expenses at 30% up to the statutory cap; actual expenses are not modeled.",
      "The marital quotient transfers up to 30% of the higher income to a lower-earning spouse, capped.",
      "The tax-free allowance and child supplements are granted at the lowest bracket rate.",
      "Municipal surcharge defaults to the national average; picking a municipality applies its own rate.",
      "The special social security contribution and the werkbonus are not modeled.",
    ],
  },
  {
    countryCode: "BE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Zelfstandige / indépendant",
    params: beParams,
    sourceName: "FOD Financiën / RSVZ",
    sourceUrl: "https://financien.belgium.be/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Social contributions at the standard rate on net professional income up to the highest bracket ceiling; quarterly minimums are not enforced.",
      "The same lump-sum professional expenses are applied as for employees, which understates real business costs.",
    ],
  },
];

export const BE: CountryModule = {
  country: { code: "BE", name: "Belgium", currency: "EUR", flag: "🇧🇪", active: true },
  calculator: calcBE,
  rules: [
    ...rules2025,
    ...priorYear(
      rules2025,
      { "": beParams2024 },
      {},
      {
        "": [
          "Municipal surcharges are carried over from the current year rather than transcribed for 2024.",
        ],
      },
    ),
  ],
  content: {
    regionLabel: "Municipal surcharge",
    mechanism: {
      employee: [
        "Belgium reaches its top 50% rate at under €50,000, which is why it sits at the heavy end of almost every comparison.",
        "Before tax, 13.07% social security and a lump-sum professional expense deduction of 30% come off, and the tax-free allowance is granted as a credit at the lowest bracket rate.",
        "A single-earner couple benefits from the quotient conjugal: up to 30% of the earner's income is taxed in the other spouse's hands, capped.",
        "Every municipality adds a surcharge on top of the federal tax — typically 6–9%.",
      ],
      self_employed: [
        "The self-employed pay the same scale after social contributions at their own rate, which is capped at a ceiling rather than charged on all income.",
        "Real business expenses, which most independents deduct instead of the lump sum, are not modeled here.",
      ],
    },
    bracketTable: (params) => ({
      title: "Federal brackets",
      rows: bracketRows((params as BEParams).brackets, eur),
      note: "Before the municipal surcharge and the tax-free allowance.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as BEParams;
      const region = selectRegion((p.regions ?? []) as BERegion[], regionCode);
      return [
        { label: "Tax-free allowance", value: eur(p.taxFreeAllowance) },
        { label: "Child supplements (1st…4th+)", value: p.childAllowance.map(eur).join(" / ") },
        {
          label: et === "employee" ? "Social security (employee)" : "Social contributions",
          value: et === "employee" ? pc(p.socialRate, 2) : pc(p.selfEmployed.socialRate, 1),
        },
        {
          label: "Professional expenses",
          value: `${pc(p.professionalExpenses.rate)} up to ${eur(p.professionalExpenses.cap)}`,
        },
        {
          label: "Marital quotient",
          value: `${pc(p.maritalQuotient.rate)} up to ${eur(p.maritalQuotient.cap)}`,
        },
        ...(region ? [{ label: `Municipal surcharge (${region.name})`, value: pc(region.municipalRate) }] : []),
        ...(et === "employee" ? [{ label: "Employer contributions", value: `≈ ${pc(p.employerRate)}` }] : []),
      ];
    },
  },
};
