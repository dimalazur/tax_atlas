import type { RegionOption, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, municipalNote, perPerson, type PersonContext } from "./common";
import { eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Croatia — the surtax abolished, and the rates handed to the municipalities
// ---------------------------------------------------------------------------

/** a local unit's own pair of rates, within the bands the statute allows it */
export interface HRRegion extends RegionOption {
  lowerRate: number;
  higherRate: number;
}

export interface HRParams {
  /** the annual base above which the higher of the two local rates applies */
  threshold: number;
  /** the monthly personal allowance every coefficient is a multiple of */
  allowanceBase: number;
  /** what each child adds, as a multiple of that base, first to fifth */
  childCoefficients: number[];
  pensionRate: number;
  /** the part of the pension contribution the low-pay relief reduces */
  pillarOneRate: number;
  /** the relief on the first-pillar base: worth `max` up to `from`, gone at `to` */
  pensionRelief: { max: number; from: number; to: number };
  socialCeilingMonthly: number;
  /** health insurance, which the employer pays and no ceiling stops */
  employerHealthRate: number;
  selfEmployed: {
    /** the prescribed monthly base a trade's contributions are never charged on less than */
    baseMonthly: number;
    healthRate: number;
  };
  regions: HRRegion[];
}

const reliefAt = (r: HRParams["pensionRelief"], monthly: number) =>
  monthly <= r.from ? r.max : Math.max(0, (r.max * (r.to - monthly)) / (r.to - r.from));

interface HRPerson {
  pension: number;
  health: number;
  allowance: number;
  taxable: number;
  tax: number;
}

function assessHR(
  p: HRParams,
  { gross, employmentType, children, region }: PersonContext<HRRegion>,
): HRPerson {
  const nothing = { pension: 0, health: 0, allowance: 0, taxable: 0, tax: 0 };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const ceiling = p.socialCeilingMonthly * 12;
  const se = p.selfEmployed;

  let pension: number;
  let health = 0;
  if (self) {
    // A trade's contributions are charged on its own income, but never on less
    // than the base the Naredba prescribes for it — which is what makes a small
    // Croatian trade cost a fixed sum rather than a rate.
    const base = Math.min(Math.max(gross, se.baseMonthly * 12), ceiling);
    pension = base * p.pensionRate;
    health = base * se.healthRate;
  } else {
    // The relief reduces the first-pillar base only; the 5% that funds the
    // second pillar is charged on the whole of pay either way.
    const base = Math.min(gross, ceiling);
    const relief = 12 * reliefAt(p.pensionRelief, gross / 12);
    pension =
      base * (p.pensionRate - p.pillarOneRate) +
      Math.max(0, base - relief) * p.pillarOneRate;
  }

  const coefficient =
    1 +
    p.childCoefficients
      .slice(0, Math.min(children, p.childCoefficients.length))
      .reduce((a, x) => a + x, 0);
  const allowance = p.allowanceBase * coefficient * 12;
  const taxable = Math.max(0, gross - pension - health - allowance);

  const lower = region?.lowerRate ?? 0;
  const higher = region?.higherRate ?? 0;
  const tax =
    Math.min(taxable, p.threshold) * lower + Math.max(0, taxable - p.threshold) * higher;
  return { pension, health, allowance, taxable, tax };
}

const calcHR = perPerson<HRParams, HRPerson, HRRegion>({
  assess: assessHR,
  household: (p, { grossTotal, employmentType, total }) => {
    const pension = total((x) => x.pension);
    const health = total((x) => x.health);
    const self = employmentType === "self_employed";
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        { name: "Pension insurance (MIO)", amount: pension },
        ...(self ? [{ name: "Health insurance (HZZO)", amount: health }] : []),
      ],
      // health insurance in Croatia sits entirely on the employer's side of an
      // employment, which is why the employee's deductions look small and the
      // employer's cost does not
      employerCost: grossTotal * (1 + p.employerHealthRate),
      steps: [
        {
          label: self ? "Pension & health insurance" : "Pension insurance",
          amount: pension + health,
          kind: "deduction",
        },
        { label: "Personal allowance", amount: total((x) => x.allowance) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
      ],
    };
  },
});

// Only 20 of Croatia's 556 local units published rates for 2025; where none was
// adopted the statutory 20% and 30% apply, which is why that pair is the
// default rather than the capital's.
const hrRegions: HRRegion[] = [
  {
    code: "STD",
    name: "Statutory rates, no local decision (20% / 30%)",
    default: true,
    lowerRate: 0.2,
    higherRate: 0.3,
  },
  {
    code: "ZG",
    name: "Zagreb (23% / 33%)",
    lowerRate: 0.23,
    higherRate: 0.33,
    note: municipalNote("the City of Zagreb", "Income tax rates"),
  },
];

const hrParams: HRParams = {
  threshold: 60000,
  allowanceBase: 600,
  childCoefficients: [0.5, 0.7, 1.0, 1.4, 1.9],
  pensionRate: 0.2,
  pillarOneRate: 0.15,
  pensionRelief: { max: 300, from: 700, to: 1300 },
  // six times the €1,798 average gross wage of January to August 2024
  socialCeilingMonthly: 10788,
  employerHealthRate: 0.165,
  selfEmployed: { baseMonthly: 1168.7, healthRate: 0.165 },
  regions: hrRegions,
};

// 2024: a lower threshold, a smaller allowance, contribution bases derived from
// a lower average wage — and Zagreb still charging the maxima of the old bands,
// 23.60% and 35.40%, before the 2025 decision brought both down.
//
// The average the 2024 bases are struck from is €1,560, the January-to-August
// 2023 figure the Naredba names; the €1,798 behind the current year's is 2024's.
// Nothing sits between them, and a base derived from a wage in between belongs
// to neither year.
const hrParams2024: HRParams = {
  ...hrParams,
  threshold: 50400,
  allowanceBase: 560,
  socialCeilingMonthly: 9360,
  selfEmployed: { ...hrParams.selfEmployed, baseMonthly: 1014 },
  regions: [
    hrRegions[0],
    { ...hrRegions[1], name: "Zagreb (23.60% / 35.40%)", lowerRate: 0.236, higherRate: 0.354 },
  ],
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "HR",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Radni odnos (porez na dohodak)",
    params: hrParams,
    sourceName: "Porezna uprava Republike Hrvatske",
    sourceUrl: "https://porezna-uprava.gov.hr/hr/porezne-stope-godisnjeg-poreza-na-dohodak/4764",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Rates are the statutory 20% and 30% that apply where a local unit adopted no decision, which was the case for 536 of Croatia's 556 units in 2025; Zagreb's own rates are offered as an alternative.",
      "The personal allowance is €600 a month, and each child adds its own statutory coefficient of that base, claimed once per household.",
      "Pension contributions of 20% stop at six times the average wage; health insurance is entirely an employer cost and has no ceiling.",
      "The low-pay relief reduces the first-pillar base by up to €300 a month, tapering away between €700 and €1,300 of monthly pay; the second-pillar 5% is charged on the whole of pay regardless.",
      "The employee is assumed to be in the second pension pillar, which is compulsory for anyone who first became insured after 2002.",
    ],
  },
  {
    countryCode: "HR",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Samostalna djelatnost (obrt na dohodak)",
    params: hrParams,
    sourceName: "Narodne novine — Naredba o iznosima osnovica za obračun doprinosa za 2025.",
    sourceUrl: "https://narodne-novine.nn.hr/clanci/sluzbeni/2024_11_137_2266.html",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is business income: expenses other than the contributions are assumed already deducted.",
      "Contributions are charged on the trade's own income, bounded below by the prescribed monthly base for an obrt taxed on income (coefficient 0.65 of the average wage) and above by the same ceiling an employee meets.",
      "The trader pays both the 20% pension contribution and the 16.5% health contribution, which an employee never sees on their own payslip.",
      "The lump-sum regime for small trades (paušalni obrt), and the profit-taxed variant with its higher prescribed base, are separate regimes and are not modeled here.",
    ],
  },
];

export const HR: CountryModule = {
  country: { code: "HR", name: "Croatia", currency: "EUR", flag: "🇭🇷", active: true },
  calculator: calcHR,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": hrParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://porezna-uprava.gov.hr/hr/porezne-promjene-2023-2024/4751",
          name: "Porezna uprava — porezne promjene 2023./2024.",
        },
        self_employed: {
          url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_150_2163.html",
          name: "Narodne novine — Naredba o iznosima osnovica za obračun doprinosa za 2024.",
        },
      },
      notes: {
        "": [
          "2024 was the first year without surtax: the local unit sets the two rates directly, and Zagreb set them at the maxima its own range allowed, 23.60% and 35.40%, which is what the 20% rate and an 18% surtax had come to between them.",
          "The contribution bases follow the €1,560 average gross wage of January to August 2023 that the Naredba for 2024 names.",
        ],
      },
    }),
  ],
  content: {
    regionLabel: "Local income tax rates",
    // the threshold, the allowance and the contribution floor all moved with
    // the year, so the prose reads them off the year's own parameters
    mechanism: (params, et) => {
      const p = params as HRParams;
      if (et === "self_employed")
        return [
          `A trade taxed on income pays both halves itself — ${pc(p.pensionRate, 0)} pension and ${pc(p.selfEmployed.healthRate, 1)} health — and then the same local rates on what is left.`,
          `Those contributions are never charged on less than the base the annual Naredba prescribes, so a trade earning under about ${eur0(p.selfEmployed.baseMonthly * 12)} pays a fixed sum rather than a rate.`,
          "The allowance and the children's coefficients work exactly as they do for an employee, which is where a small trade recovers some of what the contribution floor costs it.",
        ];
      return [
        "Since the surtax was abolished, the rates themselves are local: each unit picks its own pair within statutory bands, and where none was picked the default 20% and 30% apply — which is most of the country.",
        `The higher rate starts at ${eur0(p.threshold)} of annual taxable base, so on ordinary pay the whole bill is one flat rate on what is left after the pension contribution and the allowance.`,
        `The personal allowance is ${eur0(p.allowanceBase)} a month and children multiply it — the first adds half again, the third doubles it — which makes Croatian family relief unusually large as a share of an ordinary wage.`,
        `Health insurance is not deducted from the employee at all: the employer's ${pc(p.employerHealthRate, 1)} carries it, which is why a Croatian payslip shows only ${pc(p.pensionRate, 0)} withheld and the employer's cost sits well above the gross.`,
      ];
    },
    bracketTable: (params, _et, regionCode) => {
      const p = params as HRParams;
      const region = p.regions.find((r) => r.code === regionCode) ?? p.regions.find((r) => r.default)!;
      return {
        title: `Income tax — ${region.name}`,
        rows: [
          { range: `up to ${eur0(p.threshold)}`, rate: pc(region.lowerRate) },
          { range: `above ${eur0(p.threshold)}`, rate: pc(region.higherRate) },
        ],
        note: "Applied after the pension contribution and the personal allowance.",
      };
    },
    parameters: (params, et) => {
      const p = params as HRParams;
      return [
        { label: "Personal allowance", value: `${eur(p.allowanceBase)} / month` },
        {
          label: "Child coefficients (1st / 2nd / 3rd)",
          value: p.childCoefficients.slice(0, 3).map((c) => c.toFixed(1)).join(" / "),
        },
        ...(et === "employee"
          ? [
              { label: "Pension insurance (employee)", value: pc(p.pensionRate) },
              { label: "Contribution ceiling", value: `${eur0(p.socialCeilingMonthly)} / month` },
              { label: "Low-pay relief on the first pillar", value: `${eur(p.pensionRelief.max)} / month` },
              { label: "Employer health insurance", value: pc(p.employerHealthRate, 1) },
            ]
          : [
              { label: "Pension insurance", value: pc(p.pensionRate) },
              { label: "Health insurance", value: pc(p.selfEmployed.healthRate, 1) },
              {
                label: "Minimum contribution base",
                value: `${eur(p.selfEmployed.baseMonthly)} / month`,
              },
            ]),
      ];
    },
  },
};
