import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Cyprus — a wide zero band, and two ceilings at very different heights
// ---------------------------------------------------------------------------

export interface CYParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  ghsEmployeeRate: number;
  /** the maximum insurable emoluments, which stops social insurance and nothing else */
  socialCeiling: number;
  /** the health system's own ceiling, nearly three times as high */
  ghsCeiling: number;
  /** the share of income the deduction for contributions may not exceed */
  deductionCap: number;
  employer: {
    social: number;
    ghs: number;
    redundancy: number;
    training: number;
    /** the social cohesion fund, charged on the whole of pay */
    cohesion: number;
  };
  selfEmployed: { socialRate: number; ghsRate: number };
}

interface CYPerson {
  social: number;
  ghs: number;
  deduction: number;
  taxable: number;
  tax: number;
  underCeiling: number;
  underGhsCeiling: number;
}

function assessCY(p: CYParams, { gross, employmentType }: PersonContext): CYPerson {
  const nothing = {
    social: 0,
    ghs: 0,
    deduction: 0,
    taxable: 0,
    tax: 0,
    underCeiling: 0,
    underGhsCeiling: 0,
  };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const underCeiling = Math.min(gross, p.socialCeiling);
  const underGhsCeiling = Math.min(gross, p.ghsCeiling);

  const social = underCeiling * (self ? p.selfEmployed.socialRate : p.employeeSocialRate);
  const ghs = underGhsCeiling * (self ? p.selfEmployed.ghsRate : p.ghsEmployeeRate);

  // Contributions are deductible, but only up to a fifth of income. An employee
  // paying 11.45% is nowhere near that limit; a self-employed person paying
  // 20.6% is past it, and the excess is taxed as though it had been kept.
  const deduction = Math.min(social + ghs, gross * p.deductionCap);
  const taxable = Math.max(0, gross - deduction);
  return {
    social,
    ghs,
    deduction,
    taxable,
    tax: progressiveTax(p.brackets, taxable),
    underCeiling,
    underGhsCeiling,
  };
}

const calcCY = perPerson<CYParams, CYPerson>({
  assess: assessCY,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    const ghs = total((x) => x.ghs);
    const e = p.employer;
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name: employmentType === "employee" ? "Social insurance" : "Social insurance (self-employed)",
          amount: social,
        },
        { name: "General Healthcare System (GHS)", amount: ghs },
      ],
      employerCost:
        grossTotal * (1 + e.cohesion) +
        total((x) => x.underCeiling) * (e.social + e.redundancy + e.training) +
        total((x) => x.underGhsCeiling) * e.ghs,
      steps: [
        { label: "Social insurance & GHS", amount: social + ghs, kind: "deduction" },
        { label: "Deductible contributions", amount: total((x) => x.deduction) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

const cyParams: CYParams = {
  brackets: [
    { upTo: 19500, rate: 0 },
    { upTo: 28000, rate: 0.2 },
    { upTo: 36300, rate: 0.25 },
    { upTo: 60000, rate: 0.3 },
    { upTo: null, rate: 0.35 },
  ],
  employeeSocialRate: 0.088,
  ghsEmployeeRate: 0.0265,
  socialCeiling: 66612,
  ghsCeiling: 180000,
  deductionCap: 0.2,
  employer: {
    social: 0.088,
    ghs: 0.029,
    redundancy: 0.012,
    training: 0.005,
    cohesion: 0.02,
  },
  selfEmployed: { socialRate: 0.166, ghsRate: 0.04 },
};

// 2024 differed in one figure: the maximum insurable emoluments, which the
// rates and the bands were unchanged around.
const cyParams2024: CYParams = { ...cyParams, socialCeiling: 62868 };

const rules2025: RuleSeed[] = [
  {
    countryCode: "CY",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Employment (income tax 0–35%)",
    params: cyParams,
    sourceName: "Cyprus Tax Department",
    sourceUrl: "https://www.mof.gov.cy/mof/tax/taxdep.nsf/index_en/index_en",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Social insurance and GHS contributions are deducted from taxable income, together capped at one fifth of income — a limit an employee's own contributions never reach.",
      "Social insurance stops at the maximum insurable emoluments of €66,612; the GHS contribution runs to €180,000 of income, and the social cohesion fund has no ceiling at all.",
      "Cyprus grants no allowance for children or for a spouse in the income tax, so a household's size does not change the figures here.",
      "Provident fund, life assurance and medical fund contributions, which share the same one-fifth cap, are not modeled.",
      "The 50% and 20% exemptions for first employment in Cyprus are separate reliefs and are not modeled.",
      "The bands and rates are those in force for 2025; a reform raising the zero band takes effect from 2026.",
    ],
  },
  {
    countryCode: "CY",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Self-employed (social insurance 16.6%)",
    params: cyParams,
    sourceName: "Social Insurance Services, Ministry of Labour",
    sourceUrl: "https://www.mlsi.gov.cy/mlsi/sid/sid.nsf/index_en/index_en",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Contributions are charged on actual income up to the maximum insurable emoluments; the notional minimum income the law sets for each occupational category is not applied.",
      "The 16.6% and 4% together come to 20.6%, which is past the one-fifth cap on the deduction — so a self-employed person is taxed on part of what they paid in contributions.",
      "Income entered is business income: expenses other than the contributions are assumed already deducted.",
    ],
  },
];

export const CY: CountryModule = {
  country: { code: "CY", name: "Cyprus", currency: "EUR", flag: "🇨🇾", active: true },
  calculator: calcCY,
  rules: [...rules2025, ...priorYearVerified(rules2025, { "": cyParams2024 }, {
      verifiedAt: "2026-08-31",
      notes: {
        "": [
          "The bands and rates stood in 2024 where they stand now; what differed is the maximum insurable emoluments, €62,868 rather than €66,612, and the contribution rates that rose to their present level on 1 January 2024.",
        ],
      },
    })],
  content: {
    mechanism: {
      employee: [
        "The first €19,500 is untaxed — the widest zero band in the Union — and the rates then climb in four steps to 35% above €60,000.",
        "The employee pays 8.8% social insurance and 2.65% GHS, both deductible, which is why the effective rate on an ordinary Cypriot salary is among the lowest in the EU.",
        "The two ceilings sit far apart: social insurance stops at €66,612 of pay while the health contribution runs to €180,000, so a high earner keeps paying one and not the other.",
        "The employer adds about 15.4%, of which the 2% social cohesion fund is charged on the whole of pay with no ceiling.",
      ],
      self_employed: [
        "A self-employed person pays 16.6% social insurance and 4% GHS — together 20.6%, nearly double what an employee is charged, because there is no employer beside them.",
        "That is also just past the point where the deduction stops: contributions are deductible only up to a fifth of income, so the last 0.6 points are paid out of taxed money.",
        "The income tax itself is identical to an employee's, wide zero band included.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax",
      rows: bracketRows((params as CYParams).brackets, eur),
      note: "Applied after social insurance and GHS contributions, up to one fifth of income.",
    }),
    parameters: (params, et) => {
      const p = params as CYParams;
      const e = p.employer;
      return [
        ...(et === "employee"
          ? [
              { label: "Social insurance (employee)", value: pc(p.employeeSocialRate, 1) },
              { label: "GHS (employee)", value: pc(p.ghsEmployeeRate, 2) },
              {
                label: "Employer contributions",
                value: pc(e.social + e.ghs + e.redundancy + e.training + e.cohesion, 1),
              },
            ]
          : [
              { label: "Social insurance", value: pc(p.selfEmployed.socialRate, 1) },
              { label: "GHS", value: pc(p.selfEmployed.ghsRate) },
            ]),
        { label: "Maximum insurable emoluments", value: eur0(p.socialCeiling) },
        { label: "GHS ceiling", value: eur0(p.ghsCeiling) },
        { label: "Deduction capped at", value: `${pc(p.deductionCap)} of income` },
      ];
    },
  },
};
