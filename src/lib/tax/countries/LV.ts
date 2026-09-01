import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Latvia — a ceiling the employee never actually reaches
// ---------------------------------------------------------------------------

/**
 * What the year leaves untaxed. Since 2025 it is one figure for everyone; before
 * that it was withdrawn as income rose, and the withdrawal is the whole
 * difference between the two shapes — a Latvian on twice the minimum wage in
 * 2024 kept barely half the allowance a Latvian on the minimum wage kept.
 */
export type LVNonTaxable =
  | { kind: "flat"; monthly: number }
  | {
      kind: "differentiated";
      /** the most the year grants, before any of it is taken back */
      maxAnnual: number;
      /** the annual income up to which that maximum is granted whole */
      fullTo: number;
      /** the annual income at which nothing is left */
      zeroAt: number;
      /** what each further euro costs, as the Cabinet publishes the coefficient */
      k: number;
    };

export interface LVParams {
  brackets: Bracket[];
  nonTaxable: LVNonTaxable;
  dependantMonthly: number;
  employeeRate: number;
  employerRate: number;
  /** where the mandatory contribution ends and the solidarity tax takes over */
  socialCeiling: number;
  /** what the state keeps above that ceiling, after the employer's overpayment is refunded */
  solidarityRate: number;
  selfEmployed: {
    /** charged on the minimum base, and on nothing above it */
    rate: number;
    /** pension insurance alone, which is what the income above that base meets */
    pensionRate: number;
    minimumBaseMonthly: number;
  };
}

/** the flat shape's monthly figure, or null where the year had a slope instead */
export const flatMonthlyOrNull = (n: LVNonTaxable) => (n.kind === "flat" ? n.monthly : null);

/** the sloped shape, or null where the year had one figure for everyone */
export const differentiatedOrNull = (n: LVNonTaxable) =>
  n.kind === "differentiated" ? n : null;

/**
 * The regulation applies its formula to taxable income — pay less the mandatory
 * contributions, before this allowance and before the dependant ones — and not
 * to the gross wage. Ten and a half percent is the whole difference between the
 * two readings, and it moves where the allowance runs out by about €2,000.
 */
function nonTaxableAt(n: LVNonTaxable, afterContributions: number): number {
  if (n.kind === "flat") return n.monthly * 12;
  // Both bounds are published, and rounding the coefficient to the five places
  // the Cabinet prints leaves them seven cents apart at the far end — so where
  // the allowance stops is read off AImax rather than inferred from the slope.
  if (afterContributions >= n.zeroAt) return 0;
  const withdrawn = n.k * Math.max(0, afterContributions - n.fullTo);
  return Math.max(0, n.maxAnnual - withdrawn);
}

interface LVPerson {
  social: number;
  allowances: number;
  taxable: number;
  tax: number;
  /** the part of pay the employer's full rate is charged on */
  underCeiling: number;
  overCeiling: number;
}

function assessLV(p: LVParams, { gross, employmentType, children }: PersonContext): LVPerson {
  const nothing = {
    social: 0,
    allowances: 0,
    taxable: 0,
    tax: 0,
    underCeiling: 0,
    overCeiling: 0,
  };
  if (gross <= 0) return nothing;

  const se = p.selfEmployed;
  const minimumBase = se.minimumBaseMonthly * 12;

  // The employee's 10.5% has no ceiling to reach: above it the same rate is
  // withheld as solidarity tax, and the recalculation at 25% refunds the
  // employer, not the person. A self-employed household meets the two rates the
  // other way round — the full rate on the minimum base and pension insurance
  // alone on everything above it.
  const social =
    employmentType === "employee"
      ? gross * p.employeeRate
      : gross >= minimumBase
        ? minimumBase * se.rate + (gross - minimumBase) * se.pensionRate
        : gross * se.pensionRate;

  const afterContributions = Math.max(0, gross - social);
  const allowances =
    nonTaxableAt(p.nonTaxable, afterContributions) + p.dependantMonthly * children * 12;
  const taxable = Math.max(0, afterContributions - allowances);
  return {
    social,
    allowances,
    taxable,
    tax: progressiveTax(p.brackets, taxable),
    underCeiling: Math.min(gross, p.socialCeiling),
    overCeiling: Math.max(0, gross - p.socialCeiling),
  };
}

const calcLV = perPerson<LVParams, LVPerson>({
  assess: assessLV,
  household: (p, { employmentType, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "State social insurance (VSAOI)"
              : "Social insurance (self-employed)",
          amount: social,
        },
      ],
      // above the ceiling the employer's share is what the 25% solidarity rate
      // leaves once the employee's 10.5% is taken out of it, which is less than
      // half what it pays below
      employerCost:
        total((x) => x.underCeiling) * (1 + p.employerRate) +
        total((x) => x.overCeiling) * (1 + p.solidarityRate - p.employeeRate),
      steps: [
        { label: "Social insurance", amount: social, kind: "deduction" },
        { label: "Non-taxable minimum & dependants", amount: total((x) => x.allowances) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

const lvParams: LVParams = {
  brackets: [
    { upTo: 105300, rate: 0.255 },
    { upTo: 200000, rate: 0.33 },
    // the extra three points the 2025 reform put on very high income
    { upTo: null, rate: 0.36 },
  ],
  nonTaxable: { kind: "flat", monthly: 510 },
  dependantMonthly: 250,
  employeeRate: 0.105,
  employerRate: 0.2359,
  socialCeiling: 105300,
  solidarityRate: 0.25,
  selfEmployed: { rate: 0.3107, pensionRate: 0.1, minimumBaseMonthly: 740 },
};

// 2024 is the year before the reform: three rates rather than two, a ceiling of
// €78,100, a minimum wage of €700 — and a non-taxable minimum that was not one
// number but a slope. €6,000 a year survived intact only up to €6,000 of taxable
// income; past that the Cabinet took 0.38462 of every further euro back, and by
// €21,600 there was nothing left to take. Carrying the maximum, as the
// reconstruction did, handed a full allowance to incomes the law gave none.
const lvParams2024: LVParams = {
  ...lvParams,
  brackets: [
    { upTo: 20004, rate: 0.2 },
    { upTo: 78100, rate: 0.23 },
    { upTo: null, rate: 0.31 },
  ],
  nonTaxable: {
    kind: "differentiated",
    maxAnnual: 6000,
    fullTo: 6000,
    zeroAt: 21600,
    k: 0.38462,
  },
  socialCeiling: 78100,
  selfEmployed: { ...lvParams.selfEmployed, minimumBaseMonthly: 700 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "LV",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Darba līgums (iedzīvotāju ienākuma nodoklis)",
    params: lvParams,
    sourceName: "Valsts ieņēmumu dienests",
    sourceUrl: "https://www.vid.gov.lv/lv/neapliekamais-minimums",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The 2025 reform replaced the differentiated non-taxable minimum with a flat €510 a month for every employee, which is what is applied here; the higher figure for working pensioners is not modeled.",
      "Each child is treated as a dependant worth €250 a month against the taxable base, claimed once per household.",
      "The employee's 10.5% is charged on the whole of pay: above the €105,300 ceiling the same rate is withheld as solidarity tax, and the recalculation at the 25% solidarity rate refunds the employer rather than the employee.",
      "Employer cost above that ceiling is therefore the 25% solidarity rate less the employee's 10.5%, which is the position after the refund rather than what is paid during the year.",
      "The rate bands are applied to taxable income after contributions and allowances; the law states the €105,300 threshold against income, and the two part company only in a narrow band around it.",
      "The additional 3% on income above €200,000 is applied as a third band, and capital income — which counts towards that threshold — is not modeled.",
    ],
  },
  {
    countryCode: "LV",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Saimnieciskā darbība (pašnodarbinātais)",
    params: lvParams,
    sourceName: "Valsts ieņēmumu dienests",
    sourceUrl: "https://www.vid.gov.lv/lv/pasnodarbinata-socialas-apdrosinasanas-iemaksas",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is business income: expenses other than the social contributions are assumed already deducted, and Latvia's cap of 80% of income on those expenses is not applied.",
      "Contributions are 31.07% of the minimum base and 10% pension insurance on income above it, which is the position for someone whose income reaches the minimum wage every month.",
      "Where annual income falls short of twelve minimum wages, only the 10% pension contribution is charged, on the actual income.",
      "The non-taxable minimum and dependant allowances are claimed in the annual declaration on the same terms as an employee's.",
      "Micro-enterprise tax, the flat 25% alternative on turnover, is a separate regime and is not modeled here.",
    ],
  },
];

export const LV: CountryModule = {
  country: { code: "LV", name: "Latvia", currency: "EUR", flag: "🇱🇻", active: true },
  calculator: calcLV,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": lvParams2024 }, {
      verifiedAt: "2026-08-31",
      sourceUrl: {
        employee: "https://likumi.lv/ta/id/295500",
        self_employed: "https://likumi.lv/ta/id/295500",
      },
      sourceName: {
        employee: "MK noteikumi Nr. 676 (2024. gada redakcija)",
        self_employed: "MK noteikumi Nr. 676 (2024. gada redakcija)",
      },
      notes: {
        "": [
          "The non-taxable minimum in 2024 was differentiated, not flat: €6,000 a year up to €6,000 of taxable income, withdrawn at the Cabinet's coefficient of 0.38462 per further euro, and nothing at all from €21,600.",
          "The formula is applied to taxable income — pay after the mandatory contributions, before this allowance and before the dependant ones — rather than to the gross wage.",
          "Three rates rather than two: 20% to €20,004, 23% to the €78,100 contribution ceiling, and 31% above it, with no further band at €200,000.",
          "The minimum contribution base for a sole trader was the 2024 minimum wage of €700 a month.",
        ],
      },
    }),
  ],
  content: {
    // the 2025 reform is the whole difference between the two years — two flat
    // rates instead of three, and one minimum for everyone instead of a taper —
    // so the scale and the allowance are read off the year's own parameters
    mechanism: (params, et) => {
      const p = params as LVParams;
      const [first, second] = p.brackets;
      if (et === "self_employed")
        return [
          `A sole trader pays ${pc(p.selfEmployed.rate, 2)} on the minimum wage and ${pc(p.selfEmployed.pensionRate, 0)} pension insurance on everything earned above it, which makes the contribution burden fall sharply as a share of income as the business grows.`,
          "Income tax then runs on what is left, at the same rates an employee meets, after the same non-taxable minimum and dependant allowances.",
          `Below twelve minimum wages a year only the ${pc(p.selfEmployed.pensionRate, 0)} pension contribution is owed — the one point where a small Latvian business is cheaper to run than a Latvian job.`,
        ];
      return [
        p.nonTaxable.kind === "flat"
          ? `Two rates since the 2025 reform — ${pc(first.rate, 1)} up to ${eur0(first.upTo!)} and ${pc(second.rate, 0)} above it — with three further points on anything past ${eur0(second.upTo!)}.`
          : `Three rates — ${pc(first.rate, 0)} to ${eur0(first.upTo!)}, ${pc(second.rate, 0)} to ${eur0(second.upTo!)} and ${pc(p.brackets[2].rate, 0)} above that — which the 2025 reform later collapsed into two.`,
        p.nonTaxable.kind === "flat"
          ? `The non-taxable minimum is ${eur0(p.nonTaxable.monthly)} a month for everyone. Until 2025 it shrank as pay rose, which made the effective curve much steeper in the middle; the flat figure is the single biggest change the reform made to an ordinary payslip.`
          : `The non-taxable minimum was differentiated: ${eur0(p.nonTaxable.maxAnnual)} a year granted whole up to ${eur0(p.nonTaxable.fullTo)} of taxable income, then withdrawn at ${p.nonTaxable.k} per further euro until nothing was left from ${eur0(p.nonTaxable.zeroAt)} — a taper that made the effective curve much steeper in the middle than the rates suggest.`,
        `The employee's ${pc(p.employeeRate, 1)} never stops. Above the contribution ceiling it is relabelled solidarity tax and withheld at exactly the same rate, and the refund that brings the combined rate down to ${pc(p.solidarityRate, 0)} goes to the employer — so a Latvian high earner sees no ceiling at all.`,
      ];
    },
    bracketTable: (params) => ({
      title: "Income tax (IIN)",
      rows: bracketRows((params as LVParams).brackets, eur),
      note: "Applied after social contributions, the non-taxable minimum and dependant allowances.",
    }),
    parameters: (params, et) => {
      const p = params as LVParams;
      const flat = flatMonthlyOrNull(p.nonTaxable);
      const sloped = differentiatedOrNull(p.nonTaxable);
      return [
        {
          label: "Non-taxable minimum",
          value: flat
            ? `${eur(flat)} / month`
            : `${eur0(sloped!.maxAnnual)} a year, gone by ${eur0(sloped!.zeroAt)}`,
        },
        { label: "Allowance per dependant", value: `${eur(p.dependantMonthly)} / month` },
        ...(et === "employee"
          ? [
              { label: "Employee contributions", value: pc(p.employeeRate, 2) },
              { label: "Employer contributions", value: pc(p.employerRate, 2) },
              { label: "Contribution ceiling", value: eur0(p.socialCeiling) },
              { label: "Solidarity tax above it", value: pc(p.solidarityRate) },
            ]
          : [
              { label: "Contributions on the minimum base", value: pc(p.selfEmployed.rate, 2) },
              { label: "Pension insurance above it", value: pc(p.selfEmployed.pensionRate) },
              {
                label: "Minimum contribution base",
                value: `${eur(p.selfEmployed.minimumBaseMonthly)} / month`,
              },
            ]),
      ];
    },
  },
};
