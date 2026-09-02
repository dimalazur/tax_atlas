import { progressiveTax } from "../brackets";
import type { Bracket, CountryResult, HouseholdInput, RuleSeed, TaxRuleDoc } from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Luxembourg — nineteen narrow bands, then three wide ones
// ---------------------------------------------------------------------------

/**
 * The employee tax credit and its carbon companion: flat across the middle of
 * the range, ramped up from a floor, and withdrawn linearly to nothing at the
 * top. Both are written the same way, so one shape carries both.
 */
export interface LUCredit {
  /** the income below which nothing is granted */
  from: number;
  /** where the ramp reaches the full amount */
  fullFrom: number;
  /** where the withdrawal starts, and where it finishes */
  taperFrom: number;
  taperTo: number;
  max: number;
  carbonMax: number;
}

/**
 * Article 120bis: class 1a is the class 1 tariff read on a smaller income —
 * the taxpayer's own, less a share of what it falls short of a fixed figure by
 * — with the marginal rate that produces capped from a stated income so that
 * class 1a converges on class 1 instead of overtaking it. Both the share and
 * the figure it is a share of are set by the statute and both have moved.
 */
export interface LUClassOneA {
  /** the income whose complement the reduction is a share of */
  complementTo: number;
  /** and the share of it: a half in 2024, a quarter now */
  fraction: number;
  /** the income from which the rate of increase is capped */
  cappedFrom: number;
  /** and the caps themselves, as a cumulative table read from zero */
  cappedRates: Bracket[];
}

export interface LUParams {
  brackets: Bracket[];
  /** the tariff a single person with a child is assessed on instead */
  classOneA: LUClassOneA;
  /** the employment fund surcharge on the tax itself */
  surcharge: { rate: number; higherRate: number; from: number; fromJoint: number };
  /** the standard deductions everyone gets without proving anything */
  deductions: { workExpenses: number; special: number };
  credit: LUCredit;
  pensionRate: number;
  /** sickness insurance in kind and in cash together */
  healthRate: number;
  /** the long-term care contribution: the employee's alone, and no ceiling stops it */
  dependency: { rate: number; abatementMonthly: number };
  ceilingMonthly: number;
  employer: {
    pension: number;
    health: number;
    accident: number;
    occupationalHealth: number;
    /** the employers' mutual insurance, at the lowest of its four risk classes */
    mutual: number;
  };
  selfEmployed: {
    pensionRate: number;
    healthRate: number;
    /** the minimum social wage, which a trade's contribution base is never below */
    minimumBaseMonthly: number;
  };
}

/**
 * The class 1a tax at an adjusted taxable income. Below `cappedFrom` it is
 * simply the tariff on the reduced income; above it the reduction would start
 * costing more than it saves, so the statute stops measuring the tariff and
 * lets the tax grow at the capped rates instead.
 */
function luClassOneATax(tariff: Bracket[], c: LUClassOneA, income: number): number {
  const reduced = (x: number) => Math.max(0, x - c.fraction * (c.complementTo - x));
  if (income <= c.cappedFrom) return progressiveTax(tariff, reduced(income));
  return (
    progressiveTax(tariff, reduced(c.cappedFrom)) +
    progressiveTax(c.cappedRates, income) -
    progressiveTax(c.cappedRates, c.cappedFrom)
  );
}

/** what the two credits are worth together at an income */
function creditAt(c: LUCredit, income: number): number {
  const shape = (max: number) => {
    if (income < c.from || income >= c.taperTo) return 0;
    if (income < c.fullFrom) return (max * (income - c.from)) / (c.fullFrom - c.from);
    if (income <= c.taperFrom) return max;
    return Math.max(0, max * (1 - (income - c.taperFrom) / (c.taperTo - c.taperFrom)));
  };
  return shape(c.max) + shape(c.carbonMax);
}

interface LUPerson {
  pension: number;
  health: number;
  dependency: number;
  /** what the income tax is charged on, once the deductible part has come off */
  taxable: number;
  credit: number;
  underCeiling: number;
}

function assessLU(p: LUParams, gross: number, self: boolean): LUPerson {
  const nothing = { pension: 0, health: 0, dependency: 0, taxable: 0, credit: 0, underCeiling: 0 };
  if (gross <= 0) return nothing;

  const ceiling = p.ceilingMonthly * 12;
  const se = p.selfEmployed;
  const abatement = p.dependency.abatementMonthly * 12;

  // A trade's base is bounded at both ends; an employee's is only stopped at
  // the top, and the long-term care contribution is not stopped at all.
  const base = self
    ? Math.min(Math.max(gross, se.minimumBaseMonthly * 12), ceiling)
    : Math.min(gross, ceiling);
  const pension = base * (self ? se.pensionRate : p.pensionRate);
  const health = base * (self ? se.healthRate : p.healthRate);
  const dependency = Math.max(0, (self ? base : gross) - abatement) * p.dependency.rate;

  const d = p.deductions;
  return {
    pension,
    health,
    dependency,
    // the long-term care contribution is not deductible; the other two are, and
    // the flat-rate work expenses belong to a salary rather than to a trade
    taxable: Math.max(0, gross - pension - health - (self ? 0 : d.workExpenses) - d.special),
    credit: creditAt(p.credit, gross),
    underCeiling: base,
  };
}

function calcLU(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as LUParams;
  const self = input.employmentType === "self_employed";
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    assessLU(p, input.grossAnnual, self),
    ...(married ? [assessLU(p, input.spouseGrossAnnual, self)] : []),
  ];
  const total = (pick: (x: LUPerson) => number) => people.reduce((a, x) => a + pick(x), 0);

  // Class 2 splits the household's income in two, taxes each half and doubles
  // the result — which is why a Luxembourgish single-earner couple pays so much
  // less than a single person on the same money.
  // Class 1a is where a single parent belongs — art. 119 puts them there
  // alongside the widowed and the over-65s — and it is a real class rather than
  // a credit, so it replaces the tariff rather than reducing what it produces.
  const classOneA = !married && input.children > 0;
  const taxable = total((x) => x.taxable);
  const base = married
    ? 2 * progressiveTax(p.brackets, taxable / 2)
    : classOneA
      ? luClassOneATax(p.brackets, p.classOneA, taxable)
      : progressiveTax(p.brackets, taxable);

  const s = p.surcharge;
  const surcharge = base * (taxable > (married ? s.fromJoint : s.from) ? s.higherRate : s.rate);
  const credit = total((x) => x.credit);
  const incomeTax = Math.max(0, base + surcharge - credit);

  const contributions = [
    { name: self ? "Pension insurance (self-employed)" : "Pension insurance", amount: total((x) => x.pension) },
    { name: "Sickness insurance", amount: total((x) => x.health) },
    { name: "Long-term care contribution", amount: total((x) => x.dependency) },
  ];
  const net = grossTotal - sum(contributions) - incomeTax;
  const e = p.employer;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: self
      ? null
      : grossTotal +
        total((x) => x.underCeiling) *
          (e.pension + e.health + e.accident + e.occupationalHealth + e.mutual),
    notes: [
      ...rule.assumptions,
      `Assessed under tax class ${married ? "2" : classOneA ? "1a" : "1"}.`,
    ],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
      { label: "Taxable income", amount: taxable },
      { label: "Employment fund surcharge", amount: surcharge },
      ...(credit > 0 ? [{ label: "Employee tax credits", amount: credit }] : []),
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

/** the class 1 tariff, in the 2,205 and 2,295 steps the statute writes it in */
const luBrackets: Bracket[] = [
  { upTo: 13230, rate: 0 },
  { upTo: 15435, rate: 0.08 },
  { upTo: 17640, rate: 0.09 },
  { upTo: 19845, rate: 0.1 },
  { upTo: 22050, rate: 0.11 },
  { upTo: 24255, rate: 0.12 },
  { upTo: 26550, rate: 0.14 },
  { upTo: 28845, rate: 0.16 },
  { upTo: 31140, rate: 0.18 },
  { upTo: 33435, rate: 0.2 },
  { upTo: 35730, rate: 0.22 },
  { upTo: 38025, rate: 0.24 },
  { upTo: 40320, rate: 0.26 },
  { upTo: 42615, rate: 0.28 },
  { upTo: 44910, rate: 0.3 },
  { upTo: 47205, rate: 0.32 },
  { upTo: 49500, rate: 0.34 },
  { upTo: 51795, rate: 0.36 },
  { upTo: 54090, rate: 0.38 },
  { upTo: 117450, rate: 0.39 },
  { upTo: 176160, rate: 0.4 },
  { upTo: 234870, rate: 0.41 },
  { upTo: null, rate: 0.42 },
];

// art. 120bis from the année d'imposition 2025: a quarter of the complement to
// €79,380, which leaves the first €26,460 of a class 1a income untaxed — twice
// the class 1 tax-free band, as the bill's own commentary says it should.
const luClassOneA: LUClassOneA = {
  complementTo: 79380,
  fraction: 0.25,
  cappedFrom: 51804,
  cappedRates: [
    { upTo: 117450, rate: 0.39 },
    { upTo: 176160, rate: 0.4 },
    { upTo: 234870, rate: 0.41 },
    { upTo: null, rate: 0.42 },
  ],
};

const luParams: LUParams = {
  brackets: luBrackets,
  classOneA: luClassOneA,
  surcharge: { rate: 0.07, higherRate: 0.09, from: 150000, fromJoint: 300000 },
  deductions: { workExpenses: 540, special: 480 },
  credit: {
    from: 936,
    fullFrom: 11265,
    taperFrom: 40000,
    taperTo: 80000,
    max: 600,
    carbonMax: 192,
  },
  pensionRate: 0.08,
  healthRate: 0.0305,
  // a quarter of the minimum social wage comes off the base first
  dependency: { rate: 0.014, abatementMonthly: 675.93 },
  // five times the minimum social wage
  ceilingMonthly: 13518.7,
  employer: {
    pension: 0.08,
    health: 0.0305,
    accident: 0.007,
    occupationalHealth: 0.0014,
    mutual: 0.0007,
  },
  selfEmployed: { pensionRate: 0.16, healthRate: 0.061, minimumBaseMonthly: 2703.74 },
};

// 2024's own tariff, as article 118 read from the année d'imposition 2024 —
// the barème adapted by four index brackets, 10.38% above the one that had
// stood since 2017. The reconstruction had divided the current year's
// thresholds by the later adaptation instead, which lands a euro or fifteen
// away from every one of them.
const luBrackets2024: Bracket[] = [
  { upTo: 12438, rate: 0 },
  { upTo: 14508, rate: 0.08 },
  { upTo: 16578, rate: 0.09 },
  { upTo: 18648, rate: 0.1 },
  { upTo: 20718, rate: 0.11 },
  { upTo: 22788, rate: 0.12 },
  { upTo: 24939, rate: 0.14 },
  { upTo: 27090, rate: 0.16 },
  { upTo: 29241, rate: 0.18 },
  { upTo: 31392, rate: 0.2 },
  { upTo: 33543, rate: 0.22 },
  { upTo: 35694, rate: 0.24 },
  { upTo: 37845, rate: 0.26 },
  { upTo: 39996, rate: 0.28 },
  { upTo: 42147, rate: 0.3 },
  { upTo: 44298, rate: 0.32 },
  { upTo: 46449, rate: 0.34 },
  { upTo: 48600, rate: 0.36 },
  { upTo: 50751, rate: 0.38 },
  { upTo: 110403, rate: 0.39 },
  { upTo: 165600, rate: 0.4 },
  { upTo: 220788, rate: 0.41 },
  { upTo: null, rate: 0.42 },
];

// The social parameters follow the minimum social wage, which stood at
// €2,570.93 a month for the whole of 2024 at index 944.43 and did not move
// again until May 2025 — so the ceiling, the care abatement and the trade's
// contribution floor are all a year behind the current ones.
const luParams2024: LUParams = {
  ...luParams,
  brackets: luBrackets2024,
  // half the complement to €49,752 rather than a quarter of the complement to
  // €79,380, so 2024's class 1a starts paying at €24,876 and reaches the 39%
  // cap ten thousand euro earlier
  classOneA: {
    complementTo: 49752,
    fraction: 0.5,
    cappedFrom: 41814,
    cappedRates: [
      { upTo: 110403, rate: 0.39 },
      { upTo: 165600, rate: 0.4 },
      { upTo: 220788, rate: 0.41 },
      { upTo: null, rate: 0.42 },
    ],
  },
  // the carbon credit's first year, when it was worth €168 rather than €192
  credit: { ...luParams.credit, carbonMax: 168 },
  dependency: { ...luParams.dependency, abatementMonthly: 642.73 },
  ceilingMonthly: 12854.65,
  selfEmployed: { ...luParams.selfEmployed, minimumBaseMonthly: 2570.93 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "LU",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Salarié (classe 1, 1a ou 2)",
    params: luParams,
    sourceName: "Administration des contributions directes",
    sourceUrl: "https://impotsdirects.public.lu/fr/az/t/tarif_pers.html",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "A married household is assessed under class 2, which halves the combined income, applies the tariff and doubles the result; a single person without children is assessed under class 1.",
      "A single person with a child is assessed under class 1a, which reads the class 1 tariff on the income less a share of what it falls short of a fixed figure by, and caps the rate of increase from a stated income so that class 1a converges on class 1 rather than overtaking it; the share, the figure and that income all moved for 2025, and what they come to is shown among the parameters.",
      "The crédit d'impôt monoparental is a credit rather than a class and is not modeled, so a lone parent's tax is still overstated by up to that credit.",
      "The employment fund surcharge is 7% of the tax, rising to 9% on the whole of it once taxable income passes €150,000, or €300,000 for a class 2 household.",
      "The flat-rate work expenses of €540 and the minimum special expenses of €480 are deducted; itemised deductions, interest and insurance premiums are not.",
      "The employee tax credit and its carbon companion are treated as offsetting tax only, never as a payment where there is no tax to offset.",
      "The long-term care contribution is charged on the whole of pay with no ceiling, after an abatement of a quarter of the minimum social wage, and is not deductible from the tax base.",
      "Where the minimum social wage moves during a year the figures in force for the greater part of it are carried; it rose on 1 May 2025 and stood still through 2024.",
      "The employers' mutual insurance is taken at the lowest of its four risk classes; the highest runs to 2.64%.",
    ],
  },
  {
    countryCode: "LU",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Indépendant (cotisations des deux parts)",
    params: luParams,
    sourceName: "CCSS — avis aux non-salariés, taux de cotisation au 01.01.2025",
    sourceUrl: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250314-avis-60-fr-de.pdf",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "An independent pays both halves of pension and sickness insurance — 16% and 6.1% — on a base that is never below the minimum social wage and never above five times it.",
      "Income entered is business income: expenses other than the contributions are assumed already deducted.",
      "The flat-rate work expenses are an employee's deduction and are not applied to business income; the minimum special expenses are.",
      "The independent's tax credit is applied on the same scale as an employee's.",
      "Contributions to the employers' mutual insurance, which an independent may join, are not included.",
    ],
  },
];

export const LU: CountryModule = {
  country: { code: "LU", name: "Luxembourg", currency: "EUR", flag: "🇱🇺", active: true },
  calculator: calcLU,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": luParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://wdocs-pub.chd.lu/docs/compilation/docpa/pdf/8343_Dossier_Complet.pdf",
          name: "art. 118 et 120bis L.I.R. dans leur teneur de l'année d'imposition 2024 (projet de loi 8343)",
        },
        self_employed: {
          url: "https://gouvernement.lu/dam-assets/documents/actualites/2024/01/10-adaption-parametres-sociaux/paramtres-sociaux-janvier-2024.pdf",
          name: "IGSS — paramètres sociaux valables au 1er janvier 2024 (indice 944,43)",
        },
      },
      notes: {
        "": [
          "The 2024 tariff is the barème adapted by four index brackets from the année d'imposition 2024, which is 10.38% above the one in force since 2017.",
          "The minimum social wage was €2,570.93 a month for the whole of 2024, which is what the contribution ceiling, the long-term care abatement and a trade's contribution floor are all struck from.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "The tariff climbs in nineteen narrow steps of two percentage points each, from 8% at €13,230 to 38% at €54,090 — and then flattens, adding only four more points across the next €180,000.",
        "That shape means Luxembourg's marginal rate rises very fast through ordinary salaries and barely moves after that.",
        "On top of the tax sits the employment fund surcharge: 7% of whatever was computed, and 9% of it once taxable income passes €150,000.",
        "A married couple is assessed under class 2, which halves the combined income before applying the tariff — worth a great deal to a single-earner household and almost nothing to two equal earners.",
        "A single parent lands in class 1a, which reads the same tariff on a smaller income — the shortfall to a fixed figure is shared, and part of it comes off — so the first €26,460 is untaxed, twice the ordinary band. Its advantage stops growing once the marginal rate is capped, which is what keeps class 1a converging on class 1 rather than overtaking it.",
        "The employee credit of €600 and its €192 carbon companion are withdrawn between €40,000 and €80,000 of pay, adding about 1.5 points to the marginal rate through that band.",
      ],
      self_employed: [
        "An independent pays both halves of the contributions — 16% pension and 6.1% sickness — on a base bounded below by the minimum social wage and above by five times it.",
        "Below about €32,000 of profit that floor is what is actually charged, so a small Luxembourgish business pays contributions on money it did not earn.",
        "The income tax is then identical to an employee's, minus the flat-rate work expenses, which belong to a salary.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax (tarif, classe 1)",
      rows: bracketRows((params as LUParams).brackets, eur0),
      note: "The employment fund surcharge of 7% or 9% is charged on the resulting tax; class 2 applies this tariff to half the household's income and doubles the result.",
    }),
    parameters: (params, et) => {
      const p = params as LUParams;
      const se = p.selfEmployed;
      return [
        { label: "Employment fund surcharge", value: `${pc(p.surcharge.rate)} / ${pc(p.surcharge.higherRate)}` },
        {
          label: "Employee tax credit",
          value: `${eur(p.credit.max)} + ${eur(p.credit.carbonMax)} CO₂`,
        },
        {
          label: "Credit withdrawn between",
          value: `${eur0(p.credit.taperFrom)} and ${eur0(p.credit.taperTo)}`,
        },
        { label: "Long-term care contribution", value: pc(p.dependency.rate, 1) },
        ...(et === "employee"
          ? [
              {
                label: "Class 1a — income taxed free",
                // where the reduced income reaches the top of the tariff's own
                // exempt band, which is what a class 1a taxpayer pays nothing on
                value: eur0(
                  (p.brackets[0].upTo! + p.classOneA.fraction * p.classOneA.complementTo) /
                    (1 + p.classOneA.fraction),
                ),
              },
              {
                label: "Class 1a — rate capped from",
                value: `${eur0(p.classOneA.cappedFrom)}, at ${pc(p.classOneA.cappedRates[0].rate)}`,
              },
            ]
          : []),
        ...(et === "employee"
          ? [
              { label: "Pension insurance (employee)", value: pc(p.pensionRate) },
              { label: "Sickness insurance (employee)", value: pc(p.healthRate, 2) },
              { label: "Contribution ceiling", value: `${eur0(p.ceilingMonthly)} / month` },
            ]
          : [
              { label: "Pension insurance", value: pc(se.pensionRate) },
              { label: "Sickness insurance", value: pc(se.healthRate, 1) },
              {
                label: "Contribution base",
                value: `${eur0(se.minimumBaseMonthly)} to ${eur0(p.ceilingMonthly)} / month`,
              },
            ]),
      ];
    },
  },
};
