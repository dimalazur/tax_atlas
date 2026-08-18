import { selectRegion } from "../brackets";
import type {
  CountryResult,
  HouseholdInput,
  RegionOption,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { municipalNote } from "./common";
import { dkk, pc } from "./format";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Denmark — 8% off the top, then municipal, bottom and top-bracket tax
// ---------------------------------------------------------------------------

export interface DKRegion extends RegionOption {
  municipalRate: number;
  /** church tax, paid only by members of the Folkekirke */
  churchRate: number;
}

export interface DKParams {
  labourMarketRate: number;
  bottomRate: number;
  topRate: number;
  topThreshold: number;
  personalAllowance: number;
  employmentAllowance: { rate: number; cap: number };
  taxCeiling: number;
  /** the employer's whole statutory cost, a fixed annual amount */
  employerAnnual: number;
  regions: DKRegion[];
}

function calcDKPerson(p: DKParams, gross: number, employmentType: string, region?: DKRegion) {
  if (gross <= 0) return { am: 0, base: 0, taxable: 0, tax: 0 };
  const employee = employmentType === "employee";
  const am = employee ? gross * p.labourMarketRate : 0;
  const base = gross - am;
  const employmentAllowance = employee
    ? Math.min(base * p.employmentAllowance.rate, p.employmentAllowance.cap)
    : 0;
  const taxable = Math.max(0, base - employmentAllowance - p.personalAllowance);

  const municipal = taxable * ((region?.municipalRate ?? 0) + (region?.churchRate ?? 0));
  const bottom = Math.max(0, base - p.personalAllowance) * p.bottomRate;
  const top = Math.max(0, base - p.topThreshold) * p.topRate;
  const tax = Math.min(municipal + bottom + top, base * p.taxCeiling);
  return { am, base, taxable, tax };
}

function calcDK(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as DKParams;
  const region = selectRegion((p.regions ?? []) as DKRegion[], input.region);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcDKPerson(p, input.grossAnnual, input.employmentType, region),
    ...(married ? [calcDKPerson(p, input.spouseGrossAnnual, input.employmentType, region)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const am = total((x) => x.am);
  const incomeTax = total((x) => x.tax);
  const contributions = am > 0 ? [{ name: "Arbejdsmarkedsbidrag (8%)", amount: am }] : [];
  const net = grossTotal - incomeTax - am;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal + p.employerAnnual : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      ...(am > 0
        ? [{ label: "Labour market contribution", amount: am, kind: "deduction" as const }]
        : []),
      { label: "Taxable income after allowances", amount: total((x) => x.taxable) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const dkRegions: DKRegion[] = [
  {
    code: "AVG",
    name: "National average (25.07%, no church tax)",
    default: true,
    municipalRate: 0.25068,
    churchRate: 0,
  },
  {
    code: "CPH",
    name: "Copenhagen (23.50%)",
    municipalRate: 0.235,
    churchRate: 0,
    note: municipalNote("Copenhagen municipality", "Kommuneskat"),
  },
  {
    code: "AVGC",
    name: "National average, church member (+0.65%)",
    municipalRate: 0.25068,
    churchRate: 0.0065,
    note: "Kirkeskat is paid only by members of the Folkekirke and varies by parish.",
  },
];

const dkParams: DKParams = {
  labourMarketRate: 0.08,
  bottomRate: 0.1201,
  topRate: 0.15,
  topThreshold: 611800,
  personalAllowance: 51600,
  employmentAllowance: { rate: 0.108, cap: 55600 },
  taxCeiling: 0.5207,
  employerAnnual: 2376,
  regions: dkRegions,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "DK",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lønmodtager (A-indkomst)",
    params: dkParams,
    sourceName: "Skattestyrelsen",
    sourceUrl: "https://skat.dk/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The 8% labour market contribution is taken first; every later tax is charged on what remains.",
      "Municipal tax defaults to the national average; church tax applies only if the church-member option is chosen.",
      "The employment allowance and personal allowance are applied; the job allowance and pension deductions are not.",
      "The tax ceiling caps the combined rate.",
      "The employer's statutory cost is little more than ATP — Danish employer contributions are famously low.",
      "Figures are in Danish kroner.",
    ],
  },
  {
    countryCode: "DK",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selvstændig (personlig virksomhed)",
    params: dkParams,
    sourceName: "Skattestyrelsen",
    sourceUrl: "https://skat.dk/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Modeled outside the virksomhedsordning, which most Danish sole traders use and which changes the outcome substantially.",
      "No labour market contribution or employment allowance is applied to business profit.",
    ],
  },
];

export const DK: CountryModule = {
  country: { code: "DK", name: "Denmark", currency: "DKK", flag: "🇩🇰", active: true },
  calculator: calcDK,
  rules: rules2025,
  content: {
    regionLabel: "Municipality & church",
    mechanism: {
      employee: [
        "The 8% labour market contribution comes off the top of gross pay before anything else; every other Danish tax is charged on what is left.",
        "Municipal tax of roughly 25% does most of the work, with a 12.01% bottom-bracket state tax on top and a 15% top-bracket tax above the threshold.",
        "The personal allowance and the employment allowance reduce what is taxed, and a statutory ceiling caps the combined rate.",
        "Church tax is paid only by members of the Folkekirke; employer costs are famously near zero, which is the flip side of the high employee burden.",
      ],
      self_employed: [
        "Business profit is taxed on the same scales but carries no labour market contribution or employment allowance in this model.",
        "The virksomhedsordning, which most Danish sole traders use to defer and smooth tax, is not modeled.",
      ],
    },
    bracketTable: (params, et, regionCode) => {
      const p = params as DKParams;
      const region = selectRegion((p.regions ?? []) as DKRegion[], regionCode);
      return {
        title: "Rates",
        rows: [
          { range: "labour market contribution (on gross)", rate: pc(p.labourMarketRate) },
          { range: `municipal (${region?.name ?? "average"})`, rate: pc(region?.municipalRate ?? 0, 2) },
          { range: "bottom-bracket state tax", rate: pc(p.bottomRate, 2) },
          { range: `top-bracket tax above ${dkk(p.topThreshold)}`, rate: pc(p.topRate) },
        ],
        note: `Combined tax is capped at ${pc(p.taxCeiling, 2)}.`,
      };
    },
    parameters: (params) => {
      const p = params as DKParams;
      return [
        { label: "Personal allowance", value: dkk(p.personalAllowance) },
        {
          label: "Employment allowance",
          value: `${pc(p.employmentAllowance.rate, 1)} up to ${dkk(p.employmentAllowance.cap)}`,
        },
        { label: "Tax ceiling", value: pc(p.taxCeiling, 2) },
        { label: "Employer cost on top", value: `${dkk(p.employerAnnual)} per year (ATP)` },
      ];
    },
  },
};
