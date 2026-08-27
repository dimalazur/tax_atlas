import { selectRegion } from "../brackets";
import type { RegionOption, RuleSeed } from "../types";
import {
  COMMON_ASSUMPTIONS,
  municipalNote,
  perPerson,
  type PersonContext,
} from "./common";
import { pc, sek } from "./format";
import { priorYear } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Sweden — municipal tax carries the burden; the state adds 20% at the top
// ---------------------------------------------------------------------------

export interface SERegion extends RegionOption {
  /** kommunalskatt, the rate that does most of the work */
  municipalRate: number;
}

export interface SEParams {
  stateRate: number;
  stateThreshold: number;
  basicAllowance: { min: number; max: number; phaseOutFrom: number; phaseOutRate: number };
  jobTaxCredit: { rate: number; cap: number; taperFrom: number; taperRate: number };
  employerRate: number;
  selfEmployed: { socialRate: number };
  regions: SERegion[];
}

const seBasicAllowance = (p: SEParams["basicAllowance"], income: number) =>
  Math.max(
    p.min,
    Math.min(p.max, p.max - Math.max(0, income - p.phaseOutFrom) * p.phaseOutRate),
  );

function assessSE(p: SEParams, { gross, employmentType, region }: PersonContext<SERegion>) {
  if (gross <= 0) return { social: 0, taxable: 0, tax: 0, credit: 0 };
  const municipalRate = region?.municipalRate ?? 0;
  const self = employmentType === "self_employed";
  const social = self ? gross * p.selfEmployed.socialRate : 0;
  const earned = Math.max(0, gross - social);
  const taxable = Math.max(0, earned - seBasicAllowance(p.basicAllowance, earned));
  const municipal = taxable * municipalRate;
  const state = Math.max(0, earned - p.stateThreshold) * p.stateRate;
  // the credit is withdrawn again as income rises past the state-tax threshold
  const credit = Math.min(
    municipal,
    Math.max(
      0,
      Math.min(p.jobTaxCredit.cap, earned * p.jobTaxCredit.rate) -
        Math.max(0, earned - p.jobTaxCredit.taperFrom) * p.jobTaxCredit.taperRate,
    ),
  );
  return { social, taxable, tax: Math.max(0, municipal + state - credit), credit };
}

const calcSE = perPerson({
  assess: assessSE,
  household: (p, { grossTotal, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax),
      contributions:
        social > 0 ? [{ name: "Egenavgifter (self-employed)", amount: social }] : [],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        ...(social > 0
          ? [{ label: "Social contributions", amount: social, kind: "deduction" as const }]
          : []),
        { label: "Taxable income after the basic allowance", amount: total((x) => x.taxable) },
        { label: "Jobbskatteavdrag", amount: -total((x) => x.credit) || 0 },
      ],
    };
  },
});

const seRegions: SERegion[] = [
  {
    code: "AVG",
    name: "National average (32.41%)",
    default: true,
    municipalRate: 0.3241,
  },
  {
    code: "STO",
    name: "Stockholm (29.98%)",
    municipalRate: 0.2998,
    note: municipalNote("Stockholm municipality", "Kommunalskatt including the regional part"),
  },
  {
    code: "GOT",
    name: "Gothenburg (33.06%)",
    municipalRate: 0.3306,
    note: municipalNote("Gothenburg municipality", "Kommunalskatt including the regional part"),
  },
];

const seParams: SEParams = {
  stateRate: 0.2,
  stateThreshold: 625800,
  basicAllowance: { min: 16800, max: 45300, phaseOutFrom: 180000, phaseOutRate: 0.1 },
  jobTaxCredit: { rate: 0.1, cap: 37000, taperFrom: 625800, taperRate: 0.03 },
  employerRate: 0.3142,
  selfEmployed: { socialRate: 0.2897 },
  regions: seRegions,
};

const seRegions2024: SERegion[] = seRegions.map((r) =>
  r.code === "AVG" ? { ...r, name: "National average (32.37%)", municipalRate: 0.3237 } : r,
);

// 2024: the skiktgräns and the grundavdrag ceiling both a year behind.
const seParams2024: SEParams = {
  ...seParams,
  stateThreshold: 598500,
  basicAllowance: { ...seParams.basicAllowance, max: 44200 },
  // the credit is withdrawn from the skiktgräns up, so the taper moves with it
  jobTaxCredit: { ...seParams.jobTaxCredit, taperFrom: 598500 },
  regions: seRegions2024,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "SE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Anställd (kommunal- och statlig skatt)",
    params: seParams,
    sourceName: "Skatteverket",
    sourceUrl: "https://www.skatteverket.se/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Municipal tax defaults to the national average; picking a municipality applies its own rate.",
      "The grundavdrag is approximated by a straight taper between its statutory floor and ceiling rather than by the official table.",
      "The jobbskatteavdrag is approximated as a proportion of earned income up to a cap, withdrawn again above the state-tax threshold; the official formula depends on the price base amount and age.",
      "The employee's 7% pension contribution is fully credited against tax in practice and is therefore not shown.",
      "Figures are in Swedish krona.",
    ],
  },
  {
    countryCode: "SE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Enskild firma (egenavgifter)",
    params: seParams,
    sourceName: "Skatteverket",
    sourceUrl: "https://www.skatteverket.se/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Egenavgifter at the standard rate on profit; the reduced rate for new businesses is not modeled.",
      "Periodiseringsfond and expansionsfond, which most sole traders use to smooth profit, are not modeled.",
    ],
  },
];

export const SE: CountryModule = {
  country: { code: "SE", name: "Sweden", currency: "SEK", flag: "🇸🇪", active: true },
  calculator: calcSE,
  rules: [
    ...rules2025,
    ...priorYear(
      rules2025,
      { "": seParams2024 },
      {},
      {
        "": [
          "Only the national average municipal rate was transcribed for 2024; the two city rates and the jobbskatteavdrag build-up are carried over from the current year.",
        ],
      },
    ),
  ],
  content: {
    regionLabel: "Municipality",
    mechanism: {
      employee: [
        "Most Swedish income tax is municipal and roughly flat — around 32%, varying by a few points between municipalities.",
        "The state adds 20% only on income above the threshold, so the marginal rate jumps sharply at one point and is flat either side of it.",
        "Two things soften the flat rate at the bottom: the grundavdrag, a basic allowance that shrinks as income rises, and the jobbskatteavdrag, a credit on earned income that is withdrawn again at the top.",
        "Employer contributions of 31.42% sit on top of gross and are where much of Sweden's tax actually lands.",
      ],
      self_employed: [
        "A sole trader pays egenavgifter on profit instead of employer contributions, then the same municipal and state tax.",
        "The profit-smoothing funds that most Swedish sole traders use are not modeled here.",
      ],
    },
    bracketTable: (params, et, regionCode) => {
      const p = params as SEParams;
      const region = selectRegion((p.regions ?? []) as SERegion[], regionCode);
      return {
        title: "Rates",
        rows: [
          { range: `municipal (${region?.name ?? "average"})`, rate: pc(region?.municipalRate ?? 0, 2) },
          { range: `state tax above ${sek(p.stateThreshold)}`, rate: pc(p.stateRate) },
        ],
        note: "Municipal tax applies after the grundavdrag; state tax applies to earned income.",
      };
    },
    parameters: (params, et) => {
      const p = params as SEParams;
      return [
        { label: "State tax threshold", value: sek(p.stateThreshold) },
        {
          label: "Grundavdrag",
          value: `${sek(p.basicAllowance.max)} falling to ${sek(p.basicAllowance.min)}`,
        },
        { label: "Jobbskatteavdrag (max)", value: sek(p.jobTaxCredit.cap) },
        ...(et === "employee"
          ? [{ label: "Employer contributions", value: pc(p.employerRate, 2) }]
          : [{ label: "Egenavgifter", value: pc(p.selfEmployed.socialRate, 2) }]),
      ];
    },
  },
};
