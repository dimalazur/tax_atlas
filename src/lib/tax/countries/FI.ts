import { progressiveTax } from "../brackets";
import type { Bracket, RegionOption, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

export interface FIRegion extends RegionOption {
  municipalRate: number;
  churchRate: number;
}

export interface FIWorkCredit {
  rate: number;
  max: number;
  perChild: number;
  reduceFrom: number;
  reduceRate: number;
  higherFrom: number;
  higherRate: number;
}

export interface FIEarnedIncomeDeduction {
  rate: number;
  from: number;
  to: number;
  upperRate: number;
  max: number;
  reduceFrom: number;
  reduceRate: number;
}

export interface FIParams {
  brackets: Bracket[];
  incomeAcquisition: number;
  basicDeduction: { max: number; taper: number };
  earnedIncomeDeduction: FIEarnedIncomeDeduction | null;
  workCredit: FIWorkCredit;
  pensionRate: number;
  unemploymentRate: number;
  dailyAllowance: { rate: number; from: number };
  medicalCareRate: number;
  broadcastTax: { rate: number; from: number; max: number };
  employerRate: number;
  selfEmployed: {
    yelRate: number;
    yelMinimum: number;
    yelMaximum: number;
    dailyAllowanceRate: number;
  };
  regions: FIRegion[];
}

const basicDeductionAt = (d: FIParams["basicDeduction"], income: number) =>
  income <= d.max ? income : Math.max(0, d.max - d.taper * (income - d.max));

function earnedIncomeDeductionAt(
  d: FIEarnedIncomeDeduction | null,
  earned: number,
  net: number,
): number {
  if (!d) return 0;
  const granted = Math.min(
    d.rate * Math.max(0, Math.min(earned, d.to) - d.from) +
      d.upperRate * Math.max(0, earned - d.to),
    d.max,
  );
  return Math.max(0, granted - d.reduceRate * Math.max(0, net - d.reduceFrom));
}

function workCreditAt(c: FIWorkCredit, earned: number, net: number, children: number): number {
  const ceiling = c.max + c.perChild * children;
  const lost =
    c.reduceRate * Math.max(0, Math.min(net, c.higherFrom) - c.reduceFrom) +
    c.higherRate * Math.max(0, net - c.higherFrom);
  return Math.max(0, Math.min(c.rate * earned, ceiling) - lost);
}

interface FIPerson {
  insurance: number;
  medicalCare: number;
  taxable: number;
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
    const yel = gross >= se.yelMinimum ? Math.min(gross, se.yelMaximum) : 0;
    insurance = yel * (se.yelRate + se.dailyAllowanceRate);
    acquisition = 0;
  } else {
    const daily = gross >= p.dailyAllowance.from ? gross * p.dailyAllowance.rate : 0;
    insurance = gross * (p.pensionRate + p.unemploymentRate) + daily;
    acquisition = Math.min(p.incomeAcquisition, gross);
  }

  const net = gross - acquisition - insurance;
  const earnedDeduction = earnedIncomeDeductionAt(p.earnedIncomeDeduction, gross, net);
  const afterEarned = Math.max(0, net - earnedDeduction);
  const basic = basicDeductionAt(p.basicDeduction, afterEarned);
  const taxable = Math.max(0, afterEarned - basic);

  const state = progressiveTax(p.brackets, taxable);
  const local = taxable * ((region?.municipalRate ?? 0) + (region?.churchRate ?? 0));
  const medicalCare = taxable * p.medicalCareRate;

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
    deductions: acquisition + earnedDeduction + basic,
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
  earnedIncomeDeduction: null,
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
  employerRate: 0.2005,
  selfEmployed: {
    yelRate: 0.241,
    yelMinimum: 9208.43,
    yelMaximum: 209125,
    dailyAllowanceRate: 0.0104,
  },
  regions: fiRegions,
};

const fiRegions2024: FIRegion[] = [
  { ...fiRegions[0], name: "National average (7.46%, no church tax)", municipalRate: 0.0746 },
  { ...fiRegions[1], name: "National average, church member (+1.38%)", municipalRate: 0.0746 },
];

const fiParams2024: FIParams = {
  ...fiParams,
  brackets: [
    { upTo: 20500, rate: 0.1264 },
    { upTo: 30500, rate: 0.19 },
    { upTo: 50400, rate: 0.3025 },
    { upTo: 88200, rate: 0.34 },
    { upTo: 150000, rate: 0.42 },
    { upTo: null, rate: 0.44 },
  ],
  basicDeduction: { max: 3980, taper: 0.18 },
  earnedIncomeDeduction: {
    rate: 0.51,
    from: 2500,
    to: 7230,
    upperRate: 0.28,
    max: 3570,
    reduceFrom: 14000,
    reduceRate: 0.045,
  },
  workCredit: {
    rate: 0.12,
    max: 2140,
    perChild: 0,
    reduceFrom: 23420,
    reduceRate: 0.0203,
    higherFrom: 71900,
    higherRate: 0.0121,
  },
  unemploymentRate: 0.0079,
  dailyAllowance: { rate: 0.0101, from: 16499 },
  medicalCareRate: 0.0051,
  broadcastTax: { rate: 0.025, from: 14000, max: 163 },
  employerRate: 0.1953,
  selfEmployed: {
    ...fiParams.selfEmployed,
    yelMinimum: 9010.28,
    yelMaximum: 204625,
    dailyAllowanceRate: 0.0123,
  },
  regions: fiRegions2024,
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
      "The municipal rate is the year's national average weighted by taxable income; actual rates run from about 4.7% to 10.9% and the choice is offered as a region.",
      "The work income credit is set against state tax, municipal tax, church tax and the medical care contribution together, which is why the contribution is shown net of whatever the credit reached.",
      "Each minor child raises the credit's ceiling by €50; the doubled amount for a lone parent is not modeled.",
      "The employee's pension contribution is the 7.15% rate for someone under 53 or over 63; those aged 53 to 62 pay 8.65%.",
      "The employer's contribution is the year's average TyEL rate with health insurance, group life and accident cover, and the lower unemployment rate, which applies to a payroll under the statutory threshold.",
      "The public broadcasting tax is applied to net earned income; capital income, which also counts towards it, is not modeled.",
    ],
  },
  {
    countryCode: "FI",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Yrittäjä (YEL-vakuutettu)",
    params: fiParams,
    sourceName: "Verohallinto — vakuutetun sairausvakuutusmaksu (2025: sairaanhoitomaksu 1,06 %, korotettu päivärahamaksu YEL-työtulosta 1,04 %)",
    sourceUrl:
      "https://www.vero.fi/syventavat-vero-ohjeet/ohje-hakusivu/338472/vakuutetun-sairausvakuutusmaksu2/",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The confirmed YEL income is taken to equal the business income, bounded by the statutory minimum and maximum; in practice an entrepreneur sets it themselves and many set it lower.",
      "Below the year's YEL lower limit there is no obligation at all, so a very small business pays no pension contribution and insures nothing.",
      "The entrepreneur's daily allowance contribution carries the year's supplement over the rate an employee pays.",
      "The whole of the business result is treated as earned income; the capital-income share a sole trader may allocate against net assets is not modeled.",
      "Income entered is business income: expenses other than the contributions are assumed already deducted.",
    ],
  },
];

export const FI: CountryModule = {
  country: { code: "FI", name: "Finland", currency: "EUR", flag: "🇫🇮", active: true },
  calculator: calcFI,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": fiParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://finlex.fi/fi/laki/alkup/2023/20231193",
          name: "Laki vuoden 2024 tuloveroasteikosta (1193/2023) ja tuloverolaki 105 a, 106 ja 125 §",
        },
        self_employed: {
          url: "https://www.etk.fi/ajankohtaista/tyoelakemaksut-vuonna-2024/",
          name: "Eläketurvakeskus — työeläkemaksut vuonna 2024 / YEL-työtulon rajat",
        },
      },
      notes: {
        "": [
          "2024 still had the earned income deduction of TVL 105 a §: 51% of what the work paid between €2,500 and €7,230 and 28% above it, at most €3,570, withdrawn at 4.5% of net earned income over €14,000. It was abolished from 2025 and its relief folded into the work income credit, which is why the credit is so much larger in the current year.",
          "The municipal rate is 2024's own weighted average of 7.46%; the church rate offered beside it is the current year's, parish rates for 2024 not having been transcribed.",
          "The employer's total is 2024's own components — 17.34% TyEL, 1.16% health, 0.27% unemployment, 0.06% group life and 0.70% accident cover — and the last two of those are market averages rather than statutory rates.",
        ],
      },
    }),
  ],
  content: {
    regionLabel: "Municipality and church tax",
    mechanism: (params, et) => {
      const p = params as FIParams;
      if (et === "self_employed")
        return [
          `An entrepreneur insures themselves under YEL at ${pc(p.selfEmployed.yelRate, 2)} of a confirmed income they declare, and everything downstream — pension, sick pay, unemployment cover — follows that figure rather than what the business actually earned.`,
          `Below ${eur(p.selfEmployed.yelMinimum)} there is no obligation at all, which is the one point in the Finnish system where earning less costs nothing extra.`,
          "The income tax then works exactly as an employee's, credit included, so the difference between the two regimes is almost entirely on the insurance side.",
        ];
      const avg = p.regions.find((r) => r.default)!;
      const c = p.workCredit;
      const e = p.earnedIncomeDeduction;
      return [
        `Four separate charges sit on the same base: a six-band state scale, a municipal rate averaging ${pc(avg.municipalRate, 2)}, the medical care contribution, and church tax for those who belong to a church.`,
        `Against all four runs the work income credit — ${pc(c.rate)} of earned income up to ${eur0(c.max)} — and it unwinds twice, at ${pc(c.reduceRate, 2)} from ${eur0(c.reduceFrom)} and at ${pc(c.higherRate, 2)} from ${eur0(c.higherFrom)}. ${
          c.higherRate > c.reduceRate
            ? "That second, steeper taper is why the Finnish marginal rate climbs steadily between the bands."
            : "The second stage is the gentler one, so the withdrawal eases off at the top instead of biting harder."
        }`,
        ...(e
          ? [
              `Beside it still ran the earned income deduction — ${pc(e.rate)} of what the work paid between ${eur0(e.from)} and ${eur0(e.to)} and ${pc(e.upperRate)} above it, at most ${eur0(e.max)}, withdrawn at ${pc(e.reduceRate, 1)} of net earned income past ${eur0(e.reduceFrom)}. It was abolished from 2025 and its relief folded into the credit.`,
            ]
          : []),
        `The basic deduction takes small incomes out of tax altogether, and the public broadcasting tax adds a flat ${eur0(p.broadcastTax.max)} once net earned income passes ${eur0(p.broadcastTax.from)}.`,
        `Only ${pc(p.pensionRate + p.unemploymentRate, 2)} of pay is withheld as pension and unemployment insurance; the daily allowance contribution adds ${pc(p.dailyAllowance.rate, 2)} once pay reaches ${eur0(p.dailyAllowance.from)}, and the employer carries about ${pc(p.employerRate, 0)} on top.`,
      ];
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
        ...(p.earnedIncomeDeduction
          ? [
              {
                label: "Earned income deduction (maximum)",
                value: `${eur(p.earnedIncomeDeduction.max)}, gone by ${eur0(
                  p.earnedIncomeDeduction.reduceFrom +
                    p.earnedIncomeDeduction.max / p.earnedIncomeDeduction.reduceRate,
                )}`,
              },
            ]
          : []),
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
