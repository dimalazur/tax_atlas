import { progressiveTax } from "../brackets";
import type { Bracket, RegionOption, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYear } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Finland — four taxes on one base, and a credit that unwinds twice
// ---------------------------------------------------------------------------

export interface FIRegion extends RegionOption {
  municipalRate: number;
  churchRate: number;
}

/**
 * The work income credit: a share of earned income up to a ceiling, unwound at
 * one rate from €24,250 and at a steeper one from €42,550, so the Finnish
 * marginal rate rises twice on its way up without any band changing.
 */
export interface FIWorkCredit {
  rate: number;
  max: number;
  /** what each minor child adds to the ceiling */
  perChild: number;
  reduceFrom: number;
  reduceRate: number;
  higherFrom: number;
  higherRate: number;
}

export interface FIParams {
  brackets: Bracket[];
  /** the standard deduction against wage income for the cost of earning it */
  incomeAcquisition: number;
  /** the deduction that takes small incomes out of tax entirely */
  basicDeduction: { max: number; taper: number };
  workCredit: FIWorkCredit;
  pensionRate: number;
  unemploymentRate: number;
  /** charged only once wage income reaches the threshold, and then on all of it */
  dailyAllowance: { rate: number; from: number };
  /** the medical care contribution, which is assessed like a tax on the same base */
  medicalCareRate: number;
  broadcastTax: { rate: number; from: number; max: number };
  /** what an employer adds, for a payroll under the unemployment-rate threshold */
  employerRate: number;
  selfEmployed: {
    /** the entrepreneur's pension contribution, for anyone under 53 */
    yelRate: number;
    yelMinimum: number;
    yelMaximum: number;
    /** the entrepreneur's own daily allowance rate, which carries a supplement */
    dailyAllowanceRate: number;
  };
  regions: FIRegion[];
}

const basicDeductionAt = (d: FIParams["basicDeduction"], income: number) =>
  income <= d.max ? income : Math.max(0, d.max - d.taper * (income - d.max));

function workCreditAt(c: FIWorkCredit, earned: number, net: number, children: number): number {
  const ceiling = c.max + c.perChild * children;
  const lost =
    c.reduceRate * Math.max(0, Math.min(net, c.higherFrom) - c.reduceFrom) +
    c.higherRate * Math.max(0, net - c.higherFrom);
  return Math.max(0, Math.min(c.rate * earned, ceiling) - lost);
}

interface FIPerson {
  /** pension, unemployment and daily allowance: the three withheld from pay */
  insurance: number;
  /** the medical care contribution, after whatever the credit absorbed */
  medicalCare: number;
  taxable: number;
  /** state, municipal and church tax, after the credit */
  tax: number;
  broadcast: number;
  deductions: number;
}

function assessFI(
  p: FIParams,
  { gross, employmentType, children, region }: PersonContext<FIRegion>,
): FIPerson {
  const nothing = {
    insurance: 0,
    medicalCare: 0,
    taxable: 0,
    tax: 0,
    broadcast: 0,
    deductions: 0,
  };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const se = p.selfEmployed;

  let insurance: number;
  let acquisition: number;
  if (self) {
    // YEL is compulsory only once the confirmed income reaches the lower limit;
    // a business under it insures nobody and pays nothing.
    const yel = gross >= se.yelMinimum ? Math.min(gross, se.yelMaximum) : 0;
    insurance = yel * (se.yelRate + se.dailyAllowanceRate);
    acquisition = 0;
  } else {
    const daily = gross >= p.dailyAllowance.from ? gross * p.dailyAllowance.rate : 0;
    insurance = gross * (p.pensionRate + p.unemploymentRate) + daily;
    acquisition = Math.min(p.incomeAcquisition, gross);
  }

  const net = gross - acquisition - insurance;
  const basic = basicDeductionAt(p.basicDeduction, net);
  const taxable = Math.max(0, net - basic);

  const state = progressiveTax(p.brackets, taxable);
  const local = taxable * ((region?.municipalRate ?? 0) + (region?.churchRate ?? 0));
  const medicalCare = taxable * p.medicalCareRate;

  // The credit is set against all four charges on this base, so where it runs
  // past the taxes it goes on to absorb the medical care contribution — which
  // is why that contribution is reported net of it rather than in full.
  const credit = workCreditAt(p.workCredit, gross, net, children);
  const againstTax = Math.min(credit, state + local);
  const againstCare = Math.min(medicalCare, credit - againstTax);

  const b = p.broadcastTax;
  return {
    insurance,
    medicalCare: medicalCare - againstCare,
    taxable,
    tax: state + local - againstTax,
    broadcast: Math.min(b.max, b.rate * Math.max(0, net - b.from)),
    deductions: acquisition + basic,
  };
}

const calcFI = perPerson<FIParams, FIPerson, FIRegion>({
  assess: assessFI,
  household: (p, { grossTotal, employmentType, total }) => {
    const insurance = total((x) => x.insurance);
    const medicalCare = total((x) => x.medicalCare);
    return {
      incomeTax: total((x) => x.tax) + total((x) => x.broadcast),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "Pension, unemployment & daily allowance"
              : "Entrepreneur's pension (YEL) & daily allowance",
          amount: insurance,
        },
        { name: "Medical care contribution", amount: medicalCare },
      ],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        { label: "Insurance contributions", amount: insurance, kind: "deduction" },
        { label: "Deductions from earned income", amount: total((x) => x.deductions) },
        { label: "Taxable earned income", amount: total((x) => x.taxable) },
        { label: "Medical care contribution", amount: medicalCare, kind: "deduction" },
      ],
    };
  },
});

const fiRegions: FIRegion[] = [
  {
    code: "AVG",
    name: "National average (7.54%, no church tax)",
    default: true,
    municipalRate: 0.0754,
    churchRate: 0,
  },
  {
    code: "AVGC",
    name: "National average, church member (+1.38%)",
    municipalRate: 0.0754,
    churchRate: 0.0138,
    // church tax is paid only by members of the two national churches and is
    // set parish by parish, from about 1% to 2%
    note: "Kirkollisvero is paid only by members of the national churches; the rate is set by each parish and runs from about 1% to 2%.",
  },
];

const fiParams: FIParams = {
  brackets: [
    { upTo: 21200, rate: 0.1264 },
    { upTo: 31500, rate: 0.19 },
    { upTo: 52100, rate: 0.3025 },
    { upTo: 88200, rate: 0.34 },
    { upTo: 150000, rate: 0.4175 },
    { upTo: null, rate: 0.4425 },
  ],
  incomeAcquisition: 750,
  basicDeduction: { max: 4115, taper: 0.18 },
  workCredit: {
    rate: 0.18,
    max: 3225,
    perChild: 50,
    reduceFrom: 24250,
    reduceRate: 0.0222,
    higherFrom: 42550,
    higherRate: 0.0344,
  },
  pensionRate: 0.0715,
  unemploymentRate: 0.0059,
  dailyAllowance: { rate: 0.0084, from: 16862 },
  medicalCareRate: 0.0106,
  broadcastTax: { rate: 0.025, from: 15150, max: 160 },
  // TyEL 17.38 + health 1.87 + unemployment 0.20 + group life 0.06 + accident 0.54
  employerRate: 0.2005,
  selfEmployed: {
    yelRate: 0.241,
    yelMinimum: 9208.43,
    yelMaximum: 209125,
    dailyAllowanceRate: 0.0104,
  },
  regions: fiRegions,
};

// 2024, before the work income credit absorbed the abolished municipal earned
// income deduction and grew from €2,140 to €3,225, and before the medical care
// contribution doubled. The earned income deduction that existed alongside it
// that year is not reconstructed, so 2024 understates the relief at low
// incomes; the brackets and the basic deduction are the 2025 figures carried,
// since the prior year's table was not transcribed.
const fiParams2024: FIParams = {
  ...fiParams,
  workCredit: { ...fiParams.workCredit, max: 2140, perChild: 0 },
  dailyAllowance: { ...fiParams.dailyAllowance, rate: 0.0101 },
  medicalCareRate: 0.0051,
  unemploymentRate: 0.0079,
  broadcastTax: { rate: 0.025, from: 14000, max: 163 },
  employerRate: 0.1936,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "FI",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Palkkatyö (valtion- ja kunnallisvero)",
    params: fiParams,
    sourceName: "Verohallinto",
    sourceUrl: "https://www.vero.fi/tietoa-verohallinnosta/tilastot/verotulojen-kehitys/muutokset-veroperusteisiin-verovuosittain/2025/",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The municipal rate is the national average weighted by taxable income, 7.54%; actual rates run from 4.7% to 10.9% and the choice is offered as a region.",
      "The work income credit is set against state tax, municipal tax, church tax and the medical care contribution together, which is why the contribution is shown net of whatever the credit reached.",
      "Each minor child raises the credit's ceiling by €50; the doubled amount for a lone parent is not modeled.",
      "The employee's pension contribution is the 7.15% rate for someone under 53 or over 63; those aged 53 to 62 pay 8.65%.",
      "The employer's contribution is the average TyEL rate with health insurance, group life and accident cover, and the 0.20% unemployment rate for a payroll under €2,455,500.",
      "The public broadcasting tax is applied to net earned income; capital income, which also counts towards it, is not modeled.",
    ],
  },
  {
    countryCode: "FI",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Yrittäjä (YEL-vakuutettu)",
    params: fiParams,
    sourceName: "Verohallinto",
    sourceUrl: "https://www.vero.fi/",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The confirmed YEL income is taken to equal the business income, bounded by the statutory minimum and maximum; in practice an entrepreneur sets it themselves and many set it lower.",
      "Below the €9,208.43 lower limit there is no YEL obligation at all, so a very small business pays no pension contribution and insures nothing.",
      "The entrepreneur's daily allowance contribution carries the 0.20-point supplement, giving 1.04%.",
      "The whole of the business result is treated as earned income; the capital-income share a sole trader may allocate against net assets is not modeled.",
      "Income entered is business income: expenses other than the contributions are assumed already deducted.",
    ],
  },
];

export const FI: CountryModule = {
  country: { code: "FI", name: "Finland", currency: "EUR", flag: "🇫🇮", active: true },
  calculator: calcFI,
  rules: [...rules2025, ...priorYear(rules2025, { "": fiParams2024 })],
  content: {
    regionLabel: "Municipality and church tax",
    mechanism: {
      employee: [
        "Four separate charges sit on the same base: a six-band state scale, a municipal rate averaging 7.54%, the medical care contribution, and church tax for those who belong to a church.",
        "Against all four runs the work income credit — 18% of earned income up to €3,225 — and it unwinds twice, at 2.22% from €24,250 and at 3.44% from €42,550. That second taper is why the Finnish marginal rate climbs steadily between the bands.",
        "The basic deduction takes small incomes out of tax altogether, and the public broadcasting tax adds a flat €160 once net earned income passes €15,150.",
        "Only 7.74% of pay is withheld as pension and unemployment insurance; the daily allowance contribution adds 0.84% once pay reaches €16,862, and the employer carries about 20% on top.",
      ],
      self_employed: [
        "An entrepreneur insures themselves under YEL at 24.10% of a confirmed income they declare, and everything downstream — pension, sick pay, unemployment cover — follows that figure rather than what the business actually earned.",
        "Below €9,208.43 there is no obligation at all, which is the one point in the Finnish system where earning less costs nothing extra.",
        "The income tax then works exactly as an employee's, credit included, so the difference between the two regimes is almost entirely on the insurance side.",
      ],
    },
    bracketTable: (params, _et, regionCode) => {
      const p = params as FIParams;
      const region = p.regions.find((r) => r.code === regionCode) ?? p.regions.find((r) => r.default)!;
      return {
        title: "Income tax",
        rows: [
          ...bracketRows(p.brackets, eur),
          { range: `municipal (${region.name})`, rate: pc(region.municipalRate, 2) },
          ...(region.churchRate ? [{ range: "church tax", rate: pc(region.churchRate, 2) }] : []),
          { range: "medical care contribution", rate: pc(p.medicalCareRate, 2) },
        ],
        note: "The state scale, the municipal rate and the medical care contribution all run on the same taxable earned income.",
      };
    },
    parameters: (params, et) => {
      const p = params as FIParams;
      const se = p.selfEmployed;
      return [
        { label: "Work income credit (maximum)", value: eur(p.workCredit.max) },
        {
          label: "Credit unwinds from",
          value: `${eur0(p.workCredit.reduceFrom)}, then ${eur0(p.workCredit.higherFrom)}`,
        },
        { label: "Basic deduction", value: eur(p.basicDeduction.max) },
        {
          label: "Broadcasting tax",
          value: `${pc(p.broadcastTax.rate, 1)} above ${eur0(p.broadcastTax.from)}, max ${eur(p.broadcastTax.max)}`,
        },
        ...(et === "employee"
          ? [
              { label: "Employee pension (TyEL)", value: pc(p.pensionRate, 2) },
              { label: "Unemployment insurance", value: pc(p.unemploymentRate, 2) },
              {
                label: "Daily allowance contribution",
                value: `${pc(p.dailyAllowance.rate, 2)} above ${eur0(p.dailyAllowance.from)}`,
              },
              { label: "Employer contributions", value: pc(p.employerRate, 2) },
            ]
          : [
              { label: "Entrepreneur's pension (YEL)", value: pc(se.yelRate, 2) },
              {
                label: "Confirmed income bounds",
                value: `${eur0(se.yelMinimum)} to ${eur0(se.yelMaximum)}`,
              },
              { label: "Daily allowance contribution", value: pc(se.dailyAllowanceRate, 2) },
            ]),
      ];
    },
  },
};
