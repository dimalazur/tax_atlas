import { progressiveTax } from "../brackets";
import type { Bracket, RegionOption, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, gbp, gbp0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// United Kingdom — one allowance, two polities, and a taper worth 60%
// ---------------------------------------------------------------------------

/** rUK and Scotland share the allowance and National Insurance; only the scale differs */
export interface GBRegion extends RegionOption {
  brackets: Bracket[];
}

/** a National Insurance class: nothing to the lower limit, the main rate to the upper, a little above */
export interface GBInsurance {
  lowerLimit: number;
  upperLimit: number;
  mainRate: number;
  upperRate: number;
}

export interface GBParams {
  personalAllowance: number;
  /** the income limit; £1 of allowance is withdrawn for each £2 above it */
  taperFrom: number;
  /** Class 1, primary — what the employee pays */
  nationalInsurance: GBInsurance;
  /** Class 1, secondary — the employer's, with no upper limit */
  employer: { threshold: number; rate: number };
  /** Class 4 — what a sole trader pays instead */
  selfEmployed: GBInsurance;
  regions: GBRegion[];
}

const insuranceOn = (ni: GBInsurance, income: number) =>
  Math.max(0, Math.min(income, ni.upperLimit) - ni.lowerLimit) * ni.mainRate +
  Math.max(0, income - ni.upperLimit) * ni.upperRate;

interface GBPerson {
  allowance: number;
  taxable: number;
  tax: number;
  insurance: number;
  employerInsurance: number;
}

function assessGB(
  p: GBParams,
  { gross, employmentType, region }: PersonContext<GBRegion>,
): GBPerson {
  const nothing = { allowance: 0, taxable: 0, tax: 0, insurance: 0, employerInsurance: 0 };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  // The withdrawal is what makes £100,000 the most expensive place on the
  // curve: each £2 of pay pulls £1 of allowance into the 40% band, so the
  // stretch to £125,140 is taxed at an effective 60% before National Insurance.
  const allowance = Math.max(0, p.personalAllowance - Math.max(0, gross - p.taperFrom) / 2);
  const taxable = Math.max(0, gross - allowance);

  return {
    allowance,
    taxable,
    // the region is always resolved before this runs: an unknown or absent
    // choice has already fallen back to the default scale
    tax: progressiveTax(region!.brackets, taxable),
    insurance: insuranceOn(self ? p.selfEmployed : p.nationalInsurance, gross),
    // charged per employment with no upper limit, which is why the employer's
    // side keeps rising long after the employee's has flattened to 2%
    employerInsurance: self ? 0 : Math.max(0, gross - p.employer.threshold) * p.employer.rate,
  };
}

const calcGB = perPerson<GBParams, GBPerson, GBRegion>({
  assess: assessGB,
  household: (_p, { grossTotal, employmentType, total }) => {
    const insurance = total((x) => x.insurance);
    const self = employmentType === "self_employed";
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name: self ? "National Insurance (Class 4)" : "National Insurance (Class 1)",
          amount: insurance,
        },
      ],
      employerCost: grossTotal + total((x) => x.employerInsurance),
      steps: [
        { label: "Personal allowance", amount: total((x) => x.allowance) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
        { label: "National Insurance", amount: insurance, kind: "deduction" },
      ],
    };
  },
});

// Set in taxable income, after whatever allowance survives the taper — which is
// why the additional rate's £125,140 of taxable income and the taper's end at
// £125,140 of gross are the same number wearing two meanings.
const gbRegions: GBRegion[] = [
  {
    code: "RUK",
    name: "England, Wales & Northern Ireland",
    default: true,
    brackets: [
      { upTo: 37700, rate: 0.2 },
      { upTo: 125140, rate: 0.4 },
      { upTo: null, rate: 0.45 },
    ],
  },
  {
    code: "SCO",
    name: "Scotland",
    brackets: [
      { upTo: 2827, rate: 0.19 },
      { upTo: 14921, rate: 0.2 },
      { upTo: 31092, rate: 0.21 },
      { upTo: 62430, rate: 0.42 },
      { upTo: 112570, rate: 0.45 },
      { upTo: null, rate: 0.48 },
    ],
    note: "Scottish rates and bands are set by the Scottish Parliament and transcribed from the 2025/26 Scottish Budget; National Insurance and the personal allowance are UK-wide.",
  },
];

const gbParams: GBParams = {
  personalAllowance: 12570,
  taperFrom: 100000,
  nationalInsurance: { lowerLimit: 12570, upperLimit: 50270, mainRate: 0.08, upperRate: 0.02 },
  employer: { threshold: 5000, rate: 0.15 },
  selfEmployed: { lowerLimit: 12570, upperLimit: 50270, mainRate: 0.06, upperRate: 0.02 },
  regions: gbRegions,
};

// 2024/25: the income tax figures were frozen, so only two things moved into
// 2025/26 — the employer's threshold fell from £9,100 to £5,000 as the rate
// rose from 13.8% to 15%, and Scotland widened its starter and basic bands.
const gbParams2024: GBParams = {
  ...gbParams,
  employer: { threshold: 9100, rate: 0.138 },
  regions: [
    gbRegions[0],
    {
      ...gbRegions[1],
      note: "Scottish rates and bands are set by the Scottish Parliament and transcribed from the 2024/25 Scottish Budget; National Insurance and the personal allowance are UK-wide.",
      brackets: [
        { upTo: 2306, rate: 0.19 },
        { upTo: 13991, rate: 0.2 },
        { upTo: 31092, rate: 0.21 },
        { upTo: 62430, rate: 0.42 },
        { upTo: 112570, rate: 0.45 },
        { upTo: null, rate: 0.48 },
      ],
    },
  ],
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "GB",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Employment (PAYE income tax & Class 1 NI)",
    params: gbParams,
    sourceName: "HM Revenue & Customs",
    sourceUrl:
      "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The UK tax year runs 6 April to 5 April; each rule carries the figures for the tax year beginning in the year it is labelled with — 2025/26 for 2025, 2024/25 for 2024 — on the convention that a rule holding one set for the year carries the one in force for the last nine months of it.",
      "The personal allowance is withdrawn by £1 for every £2 of income above £100,000, producing a 60% effective band between £100,000 and £125,140.",
      "England, Wales and Northern Ireland share one scale; Scotland's own six bands are offered as a region. National Insurance and the allowance are UK-wide either way.",
      "Spouses are taxed independently; the marriage allowance transfer of £1,260, the High Income Child Benefit Charge, and student loan repayments are not modeled.",
      "Class 1 National Insurance is charged per person with no joint ceiling; the employer's 15% above £5,000 has no upper limit, and the per-employer Employment Allowance is not modeled.",
      "Workplace pension contributions under automatic enrolment are contractual rather than statutory deductions and are not modeled.",
    ],
  },
  {
    countryCode: "GB",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Self-employment (Class 4 NI)",
    params: gbParams,
    sourceName: "HM Revenue & Customs",
    sourceUrl: "https://www.gov.uk/self-employed-national-insurance-rates",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is trading profit: expenses are assumed already deducted.",
      "Class 4 contributions run at 6% between £12,570 and £50,270 of profit and 2% above; the same income tax scale applies as to a salary.",
      "Compulsory Class 2 contributions were abolished from April 2024: profits above the small profits threshold earn state pension entitlement with nothing to pay, so no Class 2 line appears.",
      "The trading allowance, the cash basis, and payments on account are timing and de minimis matters and are not modeled.",
    ],
  },
];

export const GB: CountryModule = {
  country: { code: "GB", name: "United Kingdom", currency: "GBP", flag: "🇬🇧", active: true },
  calculator: calcGB,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": gbParams2024 }, {
      verifiedAt: "2026-08-31",
      notes: {
        "": [
          "Income tax and employee National Insurance were frozen into 2025/26; what moved was the employer's threshold and rate, and Scotland's starter and basic bands.",
        ],
      },
      // the current year's self-employed page shows only the current year; the
      // rates publication is the one that keeps the older tables
      source: {
        self_employed: {
          url: "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions",
          name: "HM Revenue & Customs — rates and allowances: National Insurance contributions",
        },
      },
    }),
  ],
  content: {
    regionLabel: "Where in the UK",
    mechanism: {
      employee: [
        "One allowance and three rates in most of the UK — 20%, 40% and 45% — but the allowance itself is withdrawn above £100,000, which quietly makes the stretch to £125,140 the most heavily taxed pay in the country at an effective 60%.",
        "Scotland sets its own scale: six bands from 19% to 48%, with the higher rates starting lower, so a £60,000 salary pays about £1,800 more tax in Edinburgh than in London while a £30,000 one pays slightly less.",
        "National Insurance is the second tax on the same payslip and is UK-wide: 8% between £12,570 and £50,270 and 2% above, charged per person with no family dimension at all.",
        "The employer pays 15% above a threshold of only £5,000 with no upper limit — since 2025 much the largest part of the gap between what a hire costs and what the payslip shows.",
      ],
      self_employed: [
        "A sole trader pays the same income tax on profits as an employee pays on a salary, allowance, taper and all.",
        "Class 1 is replaced by Class 4 at 6% between the same limits and 2% above — two points less than an employee, with no employer's side at all.",
        "Compulsory Class 2 was abolished in 2024, so above the small profits threshold state pension entitlement is now free; the flat weekly charge older guides mention is gone.",
      ],
    },
    bracketTable: (params, _et, regionCode) => {
      const p = params as GBParams;
      const region = p.regions.find((r) => r.code === regionCode) ?? p.regions.find((r) => r.default)!;
      return {
        title: `Income tax — ${region.name}`,
        rows: bracketRows(region.brackets, gbp),
        note: "Set in taxable income, after whatever personal allowance survives the withdrawal above £100,000.",
      };
    },
    parameters: (params, et) => {
      const p = params as GBParams;
      return [
        { label: "Personal allowance", value: gbp0(p.personalAllowance) },
        { label: "Allowance withdrawn above", value: gbp0(p.taperFrom) },
        ...(et === "employee"
          ? [
              {
                label: "Class 1 NI (employee)",
                value: `${pc(p.nationalInsurance.mainRate)} to ${gbp0(p.nationalInsurance.upperLimit)}, then ${pc(p.nationalInsurance.upperRate)}`,
              },
              {
                label: "Employer NI",
                value: `${pc(p.employer.rate)} above ${gbp0(p.employer.threshold)}`,
              },
            ]
          : [
              {
                label: "Class 4 NI",
                value: `${pc(p.selfEmployed.mainRate)} between ${gbp0(p.selfEmployed.lowerLimit)} and ${gbp0(p.selfEmployed.upperLimit)}, then ${pc(p.selfEmployed.upperRate)}`,
              },
            ]),
      ];
    },
  },
};
