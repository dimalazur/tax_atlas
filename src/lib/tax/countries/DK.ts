import { selectRegion } from "../brackets";
import type { RegionOption, RuleSeed } from "../types";
import {
  COMMON_ASSUMPTIONS,
  municipalNote,
  perPerson,
  type PersonContext,
} from "./common";
import { dkk, pc } from "./format";
import { priorYear } from "./history";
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

function assessDK(p: DKParams, { gross, employmentType, region }: PersonContext<DKRegion>) {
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

const calcDK = perPerson({
  assess: assessDK,
  household: (p, { grossTotal, total }) => {
    const am = total((x) => x.am);
    return {
      incomeTax: total((x) => x.tax),
      contributions: am > 0 ? [{ name: "Arbejdsmarkedsbidrag (8%)", amount: am }] : [],
      employerCost: grossTotal + p.employerAnnual,
      steps: [
        ...(am > 0
          ? [{ label: "Labour market contribution", amount: am, kind: "deduction" as const }]
          : []),
        { label: "Taxable income after allowances", amount: total((x) => x.taxable) },
      ],
    };
  },
});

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

// 2024, before the 3.5% wage-indexation of the amounts below.
const dkParams2024: DKParams = {
  ...dkParams,
  topThreshold: 588900,
  personalAllowance: 49700,
  employmentAllowance: { rate: 0.1065, cap: 45100 },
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
  rules: [
    ...rules2025,
    ...priorYear(
      rules2025,
      { "": dkParams2024 },
      {},
      {
        "": [
          "Municipal and church rates are carried over from the current year rather than transcribed for 2024.",
        ],
      },
    ),
  ],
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
