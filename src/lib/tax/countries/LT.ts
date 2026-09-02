import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Lithuania — a tax-exempt amount that shrinks twice, at two different speeds
// ---------------------------------------------------------------------------

/**
 * The NPD is a monthly figure the law writes as two straight lines: one falling
 * steeply from the minimum wage, one falling gently from a point below it. They
 * meet at `upperFrom`, which is why that number is published rather than
 * derived — and the crossing is exact, which is the check that the three
 * coefficients have been transcribed correctly.
 */
export interface LTExemption {
  max: number;
  /** the minimum monthly wage, where the first line starts falling */
  mma: number;
  taper: number;
  /** the monthly income at which the second line takes over */
  upperFrom: number;
  upperBase: number;
  upperOffset: number;
  upperTaper: number;
}

export interface LTParams {
  brackets: Bracket[];
  exemption: LTExemption;
  /** state social insurance, the only employee contribution the ceiling stops */
  pensionRate: number;
  /** compulsory health insurance, charged on every euro */
  healthRate: number;
  /** 60 average wages: where the employee's VSD stops and the 32% rate starts */
  socialCeiling: number;
  employerRate: number;
  selfEmployed: {
    /** the statutory flat deduction a sole trader may take instead of real expenses */
    expenseRate: number;
    rate: number;
    /** the share of taxable profit contributions are charged on */
    contributionShare: number;
    /** 43 average wages, which is a lower ceiling than an employee's 60 */
    socialCeiling: number;
    /** the minimum monthly wage, which health insurance is owed on however little was earned */
    minimumHealthBaseMonthly: number;
    /** the credit that holds the effective rate at 5% until it starts unwinding */
    creditRate: number;
    creditFrom: number;
    creditTo: number;
  };
}

/** the monthly tax-exempt amount at a monthly income, by the published formula */
function exemptionAt(p: LTExemption, monthly: number): number {
  if (monthly <= p.mma) return p.max;
  if (monthly <= p.upperFrom) return Math.max(0, p.max - p.taper * (monthly - p.mma));
  return Math.max(0, p.upperBase - p.upperTaper * (monthly - p.upperOffset));
}

/** the credit's rate at a profit: flat, then unwinding linearly to nothing */
function creditRateAt(se: LTParams["selfEmployed"], profit: number): number {
  if (profit <= se.creditFrom) return se.creditRate;
  const slope = se.creditRate / (se.creditTo - se.creditFrom);
  return Math.max(0, se.creditRate - slope * (profit - se.creditFrom));
}

interface LTPerson {
  pension: number;
  health: number;
  exemption: number;
  expenses: number;
  taxable: number;
  tax: number;
}

function assessLT(p: LTParams, { gross, employmentType }: PersonContext): LTPerson {
  const nothing = { pension: 0, health: 0, exemption: 0, expenses: 0, taxable: 0, tax: 0 };
  if (gross <= 0) return nothing;

  if (employmentType === "employee") {
    const exemption = 12 * exemptionAt(p.exemption, gross / 12);
    const taxable = Math.max(0, gross - exemption);
    return {
      // the ceiling stops the state social insurance and nothing else: above it
      // an employee still pays 6.98% health on every further euro
      pension: Math.min(gross, p.socialCeiling) * p.pensionRate,
      health: gross * p.healthRate,
      exemption,
      expenses: 0,
      taxable,
      tax: progressiveTax(p.brackets, taxable),
    };
  }

  const se = p.selfEmployed;
  const expenses = gross * se.expenseRate;
  const taxable = gross - expenses;
  const base = Math.min(taxable * se.contributionShare, se.socialCeiling);
  return {
    pension: base * p.pensionRate,
    health: Math.max(base, se.minimumHealthBaseMonthly * 12) * p.healthRate,
    exemption: 0,
    expenses,
    taxable,
    // the credit is written as a deduction from the tax, which is the same
    // thing as a rate between 5% and 15% — the law's way round is kept
    tax: Math.max(0, taxable * (se.rate - creditRateAt(se, taxable))),
  };
}

const calcLT = perPerson<LTParams, LTPerson>({
  assess: assessLT,
  household: (p, { grossTotal, employmentType, total }) => {
    const pension = total((x) => x.pension);
    const health = total((x) => x.health);
    const self = employmentType === "self_employed";
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        { name: self ? "State social insurance (VSD)" : "Social insurance (VSD)", amount: pension },
        { name: "Health insurance (PSD)", amount: health },
      ],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        ...(self ? [{ label: "Statutory expenses", amount: total((x) => x.expenses) }] : []),
        { label: "Social & health insurance", amount: pension + health, kind: "deduction" as const },
        ...(self ? [] : [{ label: "Tax-exempt amount (NPD)", amount: total((x) => x.exemption) }]),
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

// The two ceilings are written as the annual figures Sodra publishes rather
// than as multiples of the average wage, because that is what the authority
// prints and what a reader checking this would look up: 60 and 43 times
// €2,108.88 a month in 2025, and €1,902.70 in 2024.
const CEILING_60_VDU_2025 = 126532.8;
const CEILING_43_VDU_2025 = 90681.84;
const CEILING_60_VDU_2024 = 114162;
const CEILING_43_VDU_2024 = 81816.1;

const ltParams: LTParams = {
  brackets: [
    { upTo: CEILING_60_VDU_2025, rate: 0.2 },
    { upTo: null, rate: 0.32 },
  ],
  exemption: {
    max: 747,
    mma: 1038,
    taper: 0.49,
    upperFrom: 2387.29,
    upperBase: 400,
    upperOffset: 642,
    upperTaper: 0.18,
  },
  pensionRate: 0.1252,
  healthRate: 0.0698,
  socialCeiling: CEILING_60_VDU_2025,
  employerRate: 0.0177,
  selfEmployed: {
    expenseRate: 0.3,
    rate: 0.15,
    contributionShare: 0.9,
    socialCeiling: CEILING_43_VDU_2025,
    minimumHealthBaseMonthly: 1038,
    creditRate: 0.1,
    creditFrom: 20000,
    creditTo: 35000,
  },
};

// 2024 moved both ceilings with the average wage, and the NPD's first line fell
// half a euro per euro from a lower minimum wage rather than 49 cents from a
// higher one — so the crossing sat at €2,167 instead of €2,387.29.
const ltParams2024: LTParams = {
  ...ltParams,
  brackets: [
    { upTo: CEILING_60_VDU_2024, rate: 0.2 },
    { upTo: null, rate: 0.32 },
  ],
  exemption: { ...ltParams.exemption, mma: 924, taper: 0.5, upperFrom: 2167 },
  socialCeiling: CEILING_60_VDU_2024,
  selfEmployed: {
    ...ltParams.selfEmployed,
    socialCeiling: CEILING_43_VDU_2024,
    minimumHealthBaseMonthly: 924,
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "LT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Darbo santykiai (GPM 20/32%)",
    params: ltParams,
    sourceName: "Valstybinė mokesčių inspekcija",
    sourceUrl: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokestis2",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The monthly tax-exempt amount is applied to one twelfth of annual pay and taken twelve times, which is what the annual formula does.",
      "Employee state social insurance of 12.52% stops at 60 average wages; health insurance of 6.98% has no ceiling and neither does the employer's contribution.",
      "The 32% rate is applied above 60 average wages, where the tax-exempt amount has long since run out, so it makes no difference whether the threshold is read against income or against the taxable base.",
      "The employee is assumed not to have joined additional pension accumulation, which adds 3% on top at the employee's own election.",
      "The employer contribution is taken at the rate for an open-ended contract; a fixed-term contract carries 2.49%.",
      "Children give a cash benefit rather than tax relief in Lithuania, so they do not change the tax computed here.",
    ],
  },
  {
    countryCode: "LT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Individuali veikla (GPM 5–15%)",
    params: ltParams,
    sourceName: "Valstybinė mokesčių inspekcija",
    sourceUrl: "https://www.vmi.lt/evmi/pajamu-apmokestinimas-deklaravimas",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The 30% statutory deduction is taken rather than actual expenses; a trader who deducts real costs cannot also take this one, and pays contributions on what is left after them.",
      "Contributions are charged on 90% of taxable profit, the state social insurance part stopping at 43 average wages — a lower ceiling than an employee's 60.",
      "Health insurance is owed on at least the minimum monthly wage however small the profit, on the assumption the activity is the person's only cover.",
      "The income tax credit is applied by the published formula, holding the effective rate at 5% up to €20,000 of profit and unwinding to the full 15% at €35,000.",
    ],
  },
];

export const LT: CountryModule = {
  country: { code: "LT", name: "Lithuania", currency: "EUR", flag: "🇱🇹", active: true },
  calculator: calcLT,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": ltParams2024 }, {
      verifiedAt: "2026-08-31",
      // the contribution ceilings and bases are Sodra's to publish, not the tax
      // inspectorate's, and the 2024 rule links where they are
      source: {
        employee: {
          url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokescio-pakeitimai-nuo-2024-m.",
          name: "VMI — gyventojų pajamų mokesčio pakeitimai nuo 2024 m.",
        },
        self_employed: {
          url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
          name: "Valstybinio socialinio draudimo fondo valdyba (Sodra)",
        },
      },
      notes: {
        "": [
          "Both ceilings follow the €1,902.70 average wage announced for 2024 — the 32% rate and the employee's contributions at sixty times it, a trade's at forty-three.",
          "The exemption fell half a euro per euro of pay above the 2024 minimum wage of €924, and the second formula took over at €2,167 rather than €2,387.29.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "Two rates on the taxable base — 20%, then 32% above 60 average wages — but the real progressivity is in the tax-exempt amount, which shrinks as pay rises and is gone by about €2,864 a month.",
        "That taper is steep: through the band just above the minimum wage each extra euro costs 20% tax plus 49 cents of lost exemption at 20%, so the marginal rate runs near 30% long before the 32% band.",
        "The employee pays 19.5% in all, split between state social insurance and health. Only the 12.52% social part stops at the ceiling; health keeps running, and the employer's 1.77% is one of the smallest in the Union.",
      ],
      self_employed: [
        "Registered individual activity is taxed at 15%, cut by a credit that holds the effective rate at 5% while annual profit stays under €20,000 and unwinds to the full 15% by €35,000.",
        "A trader may deduct 30% of revenue as statutory expenses without proving any of it, or deduct real costs instead — never both.",
        "Contributions run on 90% of the profit: 12.52% social insurance up to 43 average wages, and 6.98% health with a floor at the minimum wage, so a very small activity still owes something.",
      ],
    },
    bracketTable: (params, employmentType) => {
      const p = params as LTParams;
      if (employmentType === "self_employed") {
        const se = p.selfEmployed;
        return {
          title: "Effective income tax rate",
          rows: [
            { range: `up to ${eur(se.creditFrom)} profit`, rate: pc(se.rate - se.creditRate) },
            {
              range: `${eur(se.creditFrom)} – ${eur(se.creditTo)}`,
              rate: `${pc(se.rate - se.creditRate)} → ${pc(se.rate)}`,
            },
            { range: `above ${eur(se.creditTo)}`, rate: pc(se.rate) },
          ],
          note: "The statutory rate is 15%; the credit is what makes the lower figures.",
        };
      }
      return {
        title: "Income tax (GPM)",
        rows: bracketRows(p.brackets, eur),
        note: "Applied after the tax-exempt amount, which shrinks as pay rises.",
      };
    },
    parameters: (params, et) => {
      const p = params as LTParams;
      const se = p.selfEmployed;
      return [
        ...(et === "employee"
          ? [
              { label: "Tax-exempt amount (maximum)", value: `${eur(p.exemption.max)} / month` },
              {
                label: "Exemption exhausted at",
                value: `${eur0(p.exemption.upperOffset + p.exemption.upperBase / p.exemption.upperTaper)} / month`,
              },
              { label: "Social insurance (VSD)", value: pc(p.pensionRate, 2) },
              { label: "Health insurance (PSD)", value: pc(p.healthRate, 2) },
              { label: "VSD ceiling", value: eur0(p.socialCeiling) },
              { label: "Employer contributions", value: pc(p.employerRate, 2) },
            ]
          : [
              { label: "Statutory expenses", value: pc(se.expenseRate) },
              { label: "Income tax rate", value: pc(se.rate) },
              {
                label: "Credit unwinds between",
                value: `${eur(se.creditFrom)} and ${eur(se.creditTo)}`,
              },
              { label: "Contributions charged on", value: pc(se.contributionShare) },
              { label: "VSD ceiling", value: eur0(se.socialCeiling) },
              {
                label: "Minimum health insurance base",
                value: `${eur(se.minimumHealthBaseMonthly)} / month`,
              },
            ]),
      ];
    },
  },
};
