import { selectRegion } from "../brackets";
import type { RegionOption, RuleSeed } from "../types";
import {
  COMMON_ASSUMPTIONS,
  municipalNote,
  perPerson,
  type PersonContext,
} from "./common";
import { dkk, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Denmark — 8% off the top, then municipal, bottom and top-bracket tax
// ---------------------------------------------------------------------------

export interface DKRegion extends RegionOption {
  municipalRate: number;
  /** church tax, paid only by members of the Folkekirke */
  churchRate: number;
}

/** a deduction of a share of earned income, stopping at a fixed amount */
export interface DKAllowance {
  rate: number;
  cap: number;
  /** and, where the allowance only starts once income has passed a point */
  from?: number;
}

export interface DKParams {
  labourMarketRate: number;
  bottomRate: number;
  topRate: number;
  topThreshold: number;
  personalAllowance: number;
  /** ligningsmæssige fradrag: these reach the municipality's base and nothing else */
  employmentAllowance: DKAllowance;
  /** and again, to a parent bringing up children alone */
  loneParentAllowance: DKAllowance;
  jobAllowance: DKAllowance;
  /** the highest the municipal, bottom and top rates may come to together */
  taxCeiling: number;
  /** the employer's whole statutory cost, a fixed annual amount */
  employerAnnual: number;
  regions: DKRegion[];
}

const dkAllowance = (a: DKAllowance, income: number) =>
  Math.min(Math.max(0, income - (a.from ?? 0)) * a.rate, a.cap);

function assessDK(p: DKParams, { gross, children, region }: PersonContext<DKRegion>) {
  // A spouse with no income of their own is the case the transfer below exists
  // for, so the whole of their personfradrag has to be reported as unused here
  // rather than falling out of an early return as a zero.
  if (gross <= 0)
    return {
      am: 0,
      base: 0,
      taxable: 0,
      tax: 0,
      unused: p.personalAllowance,
      allowanceRate: 0,
      alone: { taxable: 0, tax: 0 },
    };

  // A sole trader outside the virksomhedsordning pays the labour market
  // contribution on profit exactly as an employee pays it on salary, and earns
  // the same employment allowance on it. The two regimes really do coincide
  // here; what separates them in Denmark is the scheme this model leaves out.
  const am = gross * p.labourMarketRate;
  const base = gross - am;
  const municipalRate = region?.municipalRate ?? 0;
  const localRate = municipalRate + (region?.churchRate ?? 0);

  const employment = dkAllowance(p.employmentAllowance, base);
  const job = dkAllowance(p.jobAllowance, base);
  const loneParent = children > 0 ? dkAllowance(p.loneParentAllowance, base) : 0;

  // §19 personskatteloven: where the three rates come to more than the ceiling,
  // it is the top-bracket rate that gives way. Church tax sits outside it.
  const over = Math.max(0, municipalRate + p.bottomRate + p.topRate - p.taxCeiling);
  const price = (localDeductions: number) => {
    const taxable = Math.max(0, base - localDeductions - p.personalAllowance);
    const bottom = Math.max(0, base - p.personalAllowance) * p.bottomRate;
    const top = Math.max(0, base - p.topThreshold) * (p.topRate - over);
    return { taxable, tax: taxable * localRate + bottom + top };
  };

  return {
    am,
    base,
    /** what this person's own income could not absorb of their personfradrag */
    unused: Math.max(0, p.personalAllowance - base),
    /** and what a krone of somebody else's is worth once it arrives here */
    allowanceRate: localRate + p.bottomRate,
    ...price(employment + job + loneParent),
    // priced again without the allowance only a parent on their own may have,
    // since a single assessment cannot see whether there is a spouse
    alone: price(employment + job),
  };
}

const calcDK = perPerson({
  assess: assessDK,
  // §5A kildeskatteloven: a personfradrag its owner cannot use passes to their
  // spouse. It arrives as a deduction, so it is worth the municipal and
  // bottom-bracket rates together — and only up to the tax there is to cancel.
  adjust: (people) => {
    if (people.length < 2) return people;
    let spare = people.reduce((a, x) => a + x.unused, 0);
    return people.map((person) => {
      const couple = { ...person, ...person.alone };
      if (person.allowanceRate <= 0) return couple;
      const extra = Math.min(
        couple.tax / person.allowanceRate,
        Math.max(0, spare - person.unused),
      );
      spare -= extra;
      return { ...couple, tax: couple.tax - extra * person.allowanceRate };
    });
  },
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
  employmentAllowance: { rate: 0.123, cap: 55600 },
  loneParentAllowance: { rate: 0.115, cap: 48300 },
  jobAllowance: { rate: 0.045, cap: 2900, from: 224500 },
  taxCeiling: 0.5207,
  employerAnnual: 2376,
  regions: dkRegions,
};

// 2024, before the amounts below were indexed and before the employment
// allowance and the lone parent's were both raised outright — the rates as
// well as the ceilings, which is why 2024 relieves a working income at 10.65%
// and 6.25% where the current year relieves it at 12.30% and 11.50%.
const dkParams2024: DKParams = {
  ...dkParams,
  topThreshold: 588900,
  personalAllowance: 49700,
  employmentAllowance: { rate: 0.1065, cap: 45100 },
  loneParentAllowance: { rate: 0.0625, cap: 25300 },
  // the floor the job allowance is counted from is 216,100 in 2024, not the
  // round 210,000 the reconstruction carried: §20 regulates it like any other
  // threshold and it has never been a round number
  jobAllowance: { rate: 0.045, cap: 2800, from: 216100 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "DK",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lønmodtager (A-indkomst)",
    params: dkParams,
    sourceName: "Skattestyrelsen — beskæftigelses- og jobfradrag, satser 2025",
    sourceUrl:
      "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The 8% labour market contribution is taken first; every later tax is charged on what remains.",
      "Municipal tax defaults to the national average; church tax applies only if the church-member option is chosen.",
      "The employment, job and lone-parent allowances reduce the municipal base only, as ligningsmæssige fradrag do; the personal allowance reduces both bases.",
      "A parent shown as single with children is assumed to qualify for the extra employment allowance, which requires the additional child allowance.",
      "Pension deductions and the ATP contribution the employee pays are not modeled.",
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
    sourceName: "Skattestyrelsen — beskæftigelses- og jobfradrag, satser 2025",
    sourceUrl:
      "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is business profit, on which the labour market contribution is charged and the employment allowance earned exactly as on salary.",
      "Modeled outside the virksomhedsordning, which most Danish sole traders use and which changes the outcome substantially.",
    ],
  },
];

export const DK: CountryModule = {
  country: { code: "DK", name: "Denmark", currency: "DKK", flag: "🇩🇰", active: true },
  calculator: calcDK,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": dkParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: bothTypes(
        "https://skm.dk/tal-og-metode/satser/regulering-af-beloebsgraenser/beloebsgraenser-i-skattelovgivningen-der-reguleres-efter-personskattelovens-20-2023-2024",
      ),
      sourceName: bothTypes(
        "Skatteministeriet — beløbsgrænser reguleret efter personskattelovens § 20, 2023-2024",
      ),
      notes: {
        "": [
          "Municipal and church rates are carried over from the current year rather than transcribed for 2024; what the state charges beside them — 12.01% bottom tax, 15% top tax and the 52.07% ceiling on the two together — is 2024's own and unchanged.",
          "The ATP contribution the employer pays had already reached 198 kroner a month in 2024, so the same 2,376 a year stands in both years.",
        ],
      },
    }),
  ],
  content: {
    regionLabel: "Municipality & church",
    mechanism: {
      employee: [
        "The 8% labour market contribution comes off the top of gross pay before anything else; every other Danish tax is charged on what is left.",
        "Municipal tax of roughly 25% does most of the work, with a 12.01% bottom-bracket state tax on top and a 15% top-bracket tax above the threshold.",
        "Three allowances come off the municipal base and nothing else — the employment allowance, the job allowance, and an extra one for a parent bringing children up alone. The personal allowance comes off both bases, and a spouse who cannot use theirs hands it over.",
        "A statutory ceiling caps the municipal, bottom and top rates taken together; where they exceed it, the top-bracket rate is the one that gives way.",
        "Church tax is paid only by members of the Folkekirke; employer costs are famously near zero, which is the flip side of the high employee burden.",
      ],
      self_employed: [
        "A sole trader outside the virksomhedsordning is taxed exactly as an employee: the same 8% labour market contribution on profit, and the same employment allowance earned on it. The two curves on this page sit on top of each other for that reason.",
        "The virksomhedsordning, which most Danish sole traders use to defer and smooth tax, is what actually separates the two — and it is not modeled.",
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
          value: `${pc(p.employmentAllowance.rate, 2)} up to ${dkk(p.employmentAllowance.cap)}`,
        },
        {
          label: "Job allowance",
          value: `${pc(p.jobAllowance.rate, 2)} above ${dkk(p.jobAllowance.from ?? 0)}, up to ${dkk(p.jobAllowance.cap)}`,
        },
        {
          label: "Lone parent allowance",
          value: `${pc(p.loneParentAllowance.rate, 2)} up to ${dkk(p.loneParentAllowance.cap)}`,
        },
        { label: "Tax ceiling", value: pc(p.taxCeiling, 2) },
        { label: "Employer cost on top", value: `${dkk(p.employerAnnual)} per year (ATP)` },
      ];
    },
  },
};
