import { progressiveTax, selectRegion } from "../brackets";
import type { Bracket, RegionOption, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule, ParamKinds, ParameterRow } from "./types";

// ---------------------------------------------------------------------------
// Italy — IRPEF with the employment credit and regional/municipal surcharges
// ---------------------------------------------------------------------------

export interface ITRegion extends RegionOption {
  /** addizionale regionale as the region publishes it: a scale, not one rate */
  regionalBrackets: Bracket[];
  /**
   * Where a region charges one rate on the whole income below a threshold
   * instead of reading its own scale — Lazio does, and the difference is €208
   * at the threshold itself.
   */
  flatBelow?: { upTo: number; rate: number };
  /** addizionale comunale of the region's main city */
  municipalRate: number;
  /**
   * The comune's soglia di esenzione: at or under it the addizionale comunale
   * is not due at all. A cliff rather than an allowance, which is how the
   * comuni publish it.
   */
  municipalExemptBelow?: number;
}

/** one piece of the detrazione da lavoro dipendente: fixed + extra × (from − income) / over */
export interface ITCreditPiece {
  upTo: number | null;
  fixed: number;
  extra?: number;
  from?: number;
  over?: number;
}

/**
 * The further credit the 2025 budget law added on top of the art. 13 one: flat
 * while income stays under `taperFrom`, then straight-lined to nothing at
 * `taperTo`. It is a second detrazione rather than a change to the first, which
 * is why it is a parameter of its own rather than another piece above.
 */
export interface ITFurtherCredit {
  amount: number;
  /** the income the credit starts above */
  from: number;
  /** the highest income still worth the full amount */
  taperFrom: number;
  /** the income at which it has run out */
  taperTo: number;
}

/**
 * The cut in the employee's own IVS share that 2024 had and 2025 replaced with
 * a payment made through the tax return instead. Both the test and the relief
 * are monthly and leave the tredicesima out of each, so a year's salary has to
 * be read as the thirteen instalments Italy pays it in: the threshold is tested
 * against one of them, and the relief runs on the twelve that are not it.
 */
export interface ITContributionRelief {
  /** the instalments a year's pay is read as */
  instalments: number;
  /** those the relief runs on — the tredicesima is not one of them */
  relieved: number;
  /** monthly pay at or under which the relief is due, and the points it takes off */
  bands: { upTo: number; points: number }[];
}

export interface ITParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  /** null in a year that has no such relief, which is every year but 2024 */
  contributionRelief: ITContributionRelief | null;
  employerRate: number;
  employmentCredit: ITCreditPiece[];
  furtherCredit: ITFurtherCredit;
  selfEmployed: {
    socialRate: number;
    /** the massimale: income above it carries no Gestione separata contribution */
    contributionCeiling: number;
  };
  regions: ITRegion[];
}

function itEmploymentCredit(pieces: ITCreditPiece[], income: number): number {
  let lower = 0;
  for (const piece of pieces) {
    const upper = piece.upTo ?? Infinity;
    if (income > lower && income <= upper) {
      const taper =
        piece.extra && piece.from && piece.over
          ? (piece.extra * (piece.from - income)) / piece.over
          : 0;
      return Math.max(0, piece.fixed + taper);
    }
    lower = upper;
  }
  return 0;
}

function itRegionalSurcharge(region: ITRegion | undefined, income: number): number {
  if (!region) return 0;
  if (region.flatBelow && income <= region.flatBelow.upTo) return income * region.flatBelow.rate;
  return progressiveTax(region.regionalBrackets, income);
}

function itMunicipalSurcharge(region: ITRegion | undefined, income: number): number {
  if (!region) return 0;
  if (region.municipalExemptBelow !== undefined && income <= region.municipalExemptBelow) return 0;
  return income * region.municipalRate;
}

function itContributionRelief(relief: ITContributionRelief | null, gross: number): number {
  if (!relief) return 0;
  const monthly = gross / relief.instalments;
  // the bands run upwards and the first one the pay fits in is the one that
  // applies, so the lower threshold's extra point wins where both would
  const band = relief.bands.find((b) => monthly <= b.upTo);
  return band ? band.points * monthly * relief.relieved : 0;
}

function itFurtherCredit(c: ITFurtherCredit, income: number): number {
  if (income <= c.from || income > c.taperTo) return 0;
  if (income <= c.taperFrom) return c.amount;
  return (c.amount * (c.taperTo - income)) / (c.taperTo - c.taperFrom);
}

function assessIT(p: ITParams, { gross, employmentType, region }: PersonContext<ITRegion>) {
  if (gross <= 0)
    return { social: 0, relief: 0, taxable: 0, irpef: 0, credit: 0, further: 0, local: 0 };
  const employee = employmentType === "employee";
  // the rate and the relief come from two different documents, so the floor is
  // here rather than assumed: what is withheld is a contribution or nothing
  const relief = employee ? itContributionRelief(p.contributionRelief, gross) : 0;
  const social = employee
    ? Math.max(0, gross * p.employeeSocialRate - relief)
    : Math.min(gross, p.selfEmployed.contributionCeiling) * p.selfEmployed.socialRate;
  const taxable = Math.max(0, gross - social);
  const gross_ = progressiveTax(p.brackets, taxable);
  // both are detrazioni dall'imposta lorda, so between them they can bring the
  // tax to nothing and no further; each line reports what it actually took off
  const credit = employee ? Math.min(gross_, itEmploymentCredit(p.employmentCredit, taxable)) : 0;
  const further = employee ? Math.min(gross_ - credit, itFurtherCredit(p.furtherCredit, taxable)) : 0;
  return {
    social,
    relief,
    taxable,
    irpef: Math.max(0, gross_ - credit - further),
    credit,
    further,
    local: itRegionalSurcharge(region, taxable) + itMunicipalSurcharge(region, taxable),
  };
}

// IRPEF is assessed individually; a couple is two separate assessments
const calcIT = perPerson({
  assess: assessIT,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    const relief = total((x) => x.relief);
    const irpef = total((x) => x.irpef);
    const local = total((x) => x.local);
    return {
      incomeTax: irpef + local,
      contributions: [
        {
          name: employmentType === "employee" ? "INPS (employee)" : "Gestione separata",
          amount: social,
        },
      ],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        // where a year relieves part of the contribution, the payslip's own
        // three lines, read the way the credits below are read
        ...(relief > 0
          ? [
              { label: "INPS at the full rate", amount: social + relief },
              { label: "Esonero contributivo", amount: -relief },
            ]
          : []),
        { label: "Social contributions", amount: social, kind: "deduction" },
        { label: "Taxable income", amount: total((x) => x.taxable) },
        {
          label: "IRPEF before credits",
          amount: irpef + total((x) => x.credit) + total((x) => x.further),
        },
        { label: "Employment credit", amount: -total((x) => x.credit) || 0 },
        { label: "Extra employment credit", amount: -total((x) => x.further) || 0 },
        { label: "IRPEF", amount: irpef },
        { label: "Regional & municipal surcharge", amount: local },
      ],
    };
  },
});

const surchargeNote = (where: string, year: number) =>
  `Addizionale regionale scale and comunale rate for ${where} as the Dipartimento delle Finanze publishes them for ${year}; municipal rates vary by comune, and regional detrazioni are not modeled.`;

const itRegions: ITRegion[] = [
  {
    code: "AVG",
    name: "National average",
    default: true,
    // Nobody publishes an Italian average, so this one is computed from the
    // tables that are published: band by band, the mean of what the twenty-one
    // regions charge there, and the mean of the single rate the 6,725 comuni
    // that publish one publish. A mean across regions and comuni, not across
    // people — the cities most visitors have in mind charge 0.8% or 0.9%
    // locally, well above the mean of a country of small comuni.
    regionalBrackets: [
      { upTo: 15000, rate: 0.014 },
      { upTo: 28000, rate: 0.0172 },
      { upTo: 50000, rate: 0.0214 },
      { upTo: null, rate: 0.0229 },
    ],
    municipalRate: 0.0059,
    note: "Regional and municipal surcharges shown at the mean of the published tables, which no single region or comune charges; pick a region to use its own scale.",
  },
  {
    code: "LAZ",
    name: "Lazio (Rome)",
    regionalBrackets: [
      { upTo: 15000, rate: 0.0173 },
      { upTo: 28000, rate: 0.0333 },
      { upTo: 50000, rate: 0.0333 },
      { upTo: null, rate: 0.0333 },
    ],
    flatBelow: { upTo: 28000, rate: 0.0173 },
    municipalRate: 0.009,
    municipalExemptBelow: 14000,
    note: surchargeNote("Lazio and the comune of Rome", 2025),
  },
  {
    code: "LOM",
    name: "Lombardy (Milan)",
    regionalBrackets: [
      { upTo: 15000, rate: 0.0123 },
      { upTo: 28000, rate: 0.0158 },
      { upTo: 50000, rate: 0.0172 },
      { upTo: null, rate: 0.0173 },
    ],
    municipalRate: 0.008,
    municipalExemptBelow: 23000,
    note: surchargeNote("Lombardy and the comune of Milan", 2025),
  },
  {
    code: "CAM",
    name: "Campania (Naples)",
    regionalBrackets: [
      { upTo: 15000, rate: 0.0173 },
      { upTo: 28000, rate: 0.0296 },
      { upTo: 50000, rate: 0.032 },
      { upTo: null, rate: 0.0333 },
    ],
    municipalRate: 0.01,
    municipalExemptBelow: 12000,
    note: surchargeNote("Campania and the comune of Naples", 2025),
  },
];

// The three regions modeled here published the same addizionale regionale for
// 2024 as for 2025, and Milan and Naples the same comunale. What moved is
// Rome's soglia di esenzione, which was €12,000 before it was €14,000 — and
// the means, several regions having raised their upper bands since.
const itRegionChanges2024: Record<string, Partial<ITRegion>> = {
  AVG: {
    regionalBrackets: [
      { upTo: 15000, rate: 0.0138 },
      { upTo: 28000, rate: 0.0165 },
      { upTo: 50000, rate: 0.0197 },
      { upTo: null, rate: 0.0209 },
    ],
    municipalRate: 0.0058,
  },
  LAZ: {
    municipalExemptBelow: 12000,
    note: surchargeNote("Lazio and the comune of Rome", 2024),
  },
  LOM: { note: surchargeNote("Lombardy and the comune of Milan", 2024) },
  CAM: { note: surchargeNote("Campania and the comune of Naples", 2024) },
};

const itParams: ITParams = {
  brackets: [
    { upTo: 28000, rate: 0.23 },
    { upTo: 50000, rate: 0.35 },
    { upTo: null, rate: 0.43 },
  ],
  employeeSocialRate: 0.0919,
  contributionRelief: null,
  employerRate: 0.3,
  employmentCredit: [
    { upTo: 15000, fixed: 1955 },
    { upTo: 28000, fixed: 1910, extra: 1190, from: 28000, over: 13000 },
    { upTo: 50000, fixed: 0, extra: 1910, from: 50000, over: 22000 },
    { upTo: null, fixed: 0 },
  ],
  furtherCredit: { amount: 1000, from: 20000, taperFrom: 32000, taperTo: 40000 },
  selfEmployed: { socialRate: 0.2607, contributionCeiling: 120607 },
  regions: itRegions,
};

// 2024 kept the bracket table and the employment credit that 2025 inherited.
// What it did not have was the bonus: through 2024 the extra payment was still
// the trattamento integrativo, a flat €1,200 that stopped dead at €15,000.
const itParams2024: ITParams = {
  ...itParams,
  contributionRelief: {
    instalments: 13,
    relieved: 12,
    bands: [
      { upTo: 1923, points: 0.07 },
      { upTo: 2692, points: 0.06 },
    ],
  },
  furtherCredit: { amount: 1200, from: 0, taperFrom: 15000, taperTo: 15000 },
  selfEmployed: { ...itParams.selfEmployed, contributionCeiling: 119650 },
  regions: itRegions.map((r) => ({ ...r, ...itRegionChanges2024[r.code] })),
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "IT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lavoro dipendente (IRPEF)",
    params: itParams,
    sourceName: "Legge di bilancio 2025 (l. 207/2024), art. 1, commi 2-9 — IRPEF e detrazioni",
    sourceUrl: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2024-12-30;207",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "IRPEF is assessed individually; there is no joint filing, so a couple is two separate assessments.",
      "Two detrazioni for employment income are modeled: the art. 13 credit, and beside it whichever extra payment the year had — the further credit between €20,000 and €40,000 from 2025, and the trattamento integrativo of €1,200 up to €15,000 before it.",
      "The somma paid through payroll to employees under €20,000 (7.1%, 5.3% or 4.8% of employment income) is not modeled.",
      "Where a year cuts the employee's own IVS share, the cut is modeled on steady monthly pay: a year's salary read as thirteen instalments, the threshold tested against one of them and the relief running on the twelve that are not the tredicesima. Payroll makes that test month by month, so pay that moves during the year is relieved differently.",
      "Assegno Unico Universale for children is a benefit paid outside the tax system and is not counted.",
      "INPS employee contribution applied at the standard rate; the extra percentage point charged above the first pensionable band, and the massimale for those first insured from 1996, are not modeled.",
      "Regional and municipal surcharges default to a mean computed from the Dipartimento delle Finanze's own tables — the twenty-one regional scales band by band, and the single rate published by the comuni that publish one — which no region or comune charges; picking a region applies that region's own scale and its main city's rate.",
      "Employer contributions are modeled at a flat 30% of gross. Italy publishes no single employer rate: beyond the employer's 23.81% IVS share the rest turns on sector, headcount and the contract, running to somewhere between about 28% and 32%, and INAIL is charged on a tariff of activities rather than a rate. The 30% is a stand-in for that range and is the one parameter here no document countersigns.",
    ],
  },
  {
    countryCode: "IT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Lavoro autonomo (regime ordinario)",
    params: itParams,
    sourceName: "INPS, circolare 27/2025 — gestione separata, aliquote e massimale 2025",
    sourceUrl:
      "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2025.01.gestione-separata-le-aliquote-contributive-per-il-2025.html",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Gestione separata contribution at the standard rate for professionals without their own pension fund, charged up to the year's massimale.",
      "Regime forfettario (the 5%/15% flat regime) is not modeled — this is the ordinary regime.",
      "Business expenses beyond contributions are not deducted.",
      "Employer cost is shown for the employee regime only; the 30% it adds there is a stand-in, since Italy publishes no single employer rate — beyond the employer's 23.81% IVS share the rest turns on sector, headcount and the contract, and INAIL is charged on a tariff of activities.",
    ],
  },
];

/**
 * The employment credit's `fixed` term is euros in every band and zero in the
 * two above €28,000, where the credit is carried by `extra` alone — the same
 * parameter, read as a rate wherever it is switched off unless the country says
 * otherwise.
 */
const paramKinds: ParamKinds = {
  "brackets[].upTo": "amount",
  "brackets[].rate": "rate",
  "employmentCredit[].upTo": "amount",
  "employmentCredit[].fixed": "amount",
  "employmentCredit[].extra": "amount",
  "employmentCredit[].from": "amount",
  "employmentCredit[].over": "amount",
  "furtherCredit.amount": "amount",
  "furtherCredit.from": "amount",
  "furtherCredit.taperFrom": "amount",
  "furtherCredit.taperTo": "amount",
  employeeSocialRate: "rate",
  "contributionRelief.instalments": "amount",
  "contributionRelief.relieved": "amount",
  "contributionRelief.bands[].upTo": "amount",
  "contributionRelief.bands[].points": "rate",
  employerRate: "rate",
  "selfEmployed.socialRate": "rate",
  "selfEmployed.contributionCeiling": "amount",
  "regions[].regionalBrackets[].upTo": "amount",
  "regions[].regionalBrackets[].rate": "rate",
  "regions[].flatBelow.upTo": "amount",
  "regions[].flatBelow.rate": "rate",
  "regions[].municipalRate": "rate",
  "regions[].municipalExemptBelow": "amount",
};

export const IT: CountryModule = {
  country: { code: "IT", name: "Italy", currency: "EUR", flag: "🇮🇹", active: true },
  calculator: calcIT,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": itParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-12-30;216",
          name: "d.lgs. 216/2023 — scaglioni e detrazione di lavoro dipendente per il 2024",
        },
        self_employed: {
          url: "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2024.01.gestione-separata-le-aliquote-contributive-per-il-2024.html",
          name: "INPS, circolare 24/2024 — gestione separata, aliquote e massimale 2024",
        },
      },
      notes: {
        "": [
          "2024 was the first year of the three-band scale and of the €1,955 employment credit, both of which the current year inherited unchanged; what it did not have is the bonus, the extra payment then being the trattamento integrativo — a flat €1,200 that stopped dead at €15,000 of income.",
          "Through 2024 the employee's own IVS share was cut by seven points where monthly pay stayed at or under €1,923 and by six where it stayed at or under €2,692, on every instalment but the tredicesima, which neither counts toward the threshold nor carries the relief. The measure ran the whole year and was not renewed: what 2025 pays instead is the somma and the ulteriore detrazione, both through the tax return rather than the payslip.",
          "The three regions' 2024 scales and Milan's and Naples's 2024 comunale were read from the tables published for that year and are the same as the current ones; Rome's soglia di esenzione was not, standing at €12,000 before it was raised to €14,000, and the national mean was lower on both sides.",
          "The trattamento integrativo is modeled as a detrazione bounded by whatever tax is left, where the law pays it as a sum of €1,200 on a condition; between about €9,000 and €15,100 of gross the two part company, and the model is the smaller of them.",
        ],
      },
    }),
  ],
  paramKinds,
  content: {
    regionLabel: "Region (surcharges)",
    // the two years work differently — 2024 relieved the payslip itself and
    // paid the trattamento integrativo, 2025 pays credits through the return —
    // so the prose answers for the year it is shown with, off its own params
    mechanism: (params, et) => {
      const p = params as ITParams;
      if (et === "self_employed")
        return [
          "The ordinary regime taxes professional income on the same IRPEF scale after the Gestione Separata contribution, without the employment credit.",
          `That contribution stops at the year's massimale, so income above ${eur0(p.selfEmployed.contributionCeiling)} carries income tax alone.`,
          "The regime forfettario — a 5% or 15% substitute tax for small revenues — is not modeled here, and is usually far better for those who qualify.",
        ];
      const relief = p.contributionRelief;
      // the prose wants "7 points", not the "7%" the pc helper would write
      const points = (b: { points: number }) => Math.round(b.points * 100);
      return [
        "IRPEF runs on three brackets — 23%, 35% and 43% — applied to income after INPS contributions, which come off the gross first.",
        "The detrazione da lavoro dipendente is a tax credit that shrinks as income rises and reaches zero at €50,000, which is what makes low Italian salaries taxed far more lightly than the headline 23% suggests.",
        ...(relief
          ? [
              `The payslip itself was relieved: the esonero contributivo cut the employee's own INPS share by ${points(relief.bands[relief.bands.length - 1])} points where monthly pay stayed under ${eur0(relief.bands[relief.bands.length - 1].upTo)} — ${points(relief.bands[0])} under ${eur0(relief.bands[0].upTo)} — on every instalment but the tredicesima. It was not renewed: what later years pay instead arrives as credits through the tax return.`,
              `The extra payment was the trattamento integrativo, a flat ${eur0(p.furtherCredit.amount)} that stops dead at ${eur0(p.furtherCredit.taperTo)} of income: one euro past the threshold costs the whole of it.`,
            ]
          : [
              `A second credit is worth a flat ${eur0(p.furtherCredit.amount)} between ${eur0(p.furtherCredit.from)} and ${eur0(p.furtherCredit.taperFrom)} and then straight-lines away, so it has run out by ${eur0(p.furtherCredit.taperTo)}.`,
            ]),
        "On top of IRPEF sit a regional and a municipal surcharge. The regional one is a scale of its own, not a single rate: Lombardy runs from 1.23% to 1.73% and Lazio from 1.73% to 3.33%, so where you live is worth a few hundred euro a year.",
        "There is no joint filing: a couple is two separate assessments, and support for children arrives as the Assegno Unico benefit rather than through the tax return.",
      ];
    },
    bracketTable: (params) => ({
      title: "IRPEF brackets",
      rows: bracketRows((params as ITParams).brackets, eur),
      note: "Applied to income after social contributions.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as ITParams;
      const region = selectRegion((p.regions ?? []) as ITRegion[], regionCode);
      const rows: ParameterRow[] = [];
      if (et === "employee") {
        rows.push(
          { label: "INPS (employee)", value: pc(p.employeeSocialRate, 2) },
          ...(p.contributionRelief
            ? [
                {
                  label: "Esonero contributivo",
                  value: p.contributionRelief.bands
                    .map((b) => `${Math.round(b.points * 100)} points to ${eur(b.upTo)} a month`)
                    .join(", "),
                },
              ]
            : []),
          { label: "Employment credit (maximum)", value: eur(p.employmentCredit[0].fixed) },
          { label: "Employment credit ends at", value: eur(50000) },
          {
            // 2025's tapers away between two incomes; 2024's stopped dead at
            // one, which the taper's two ends collapsing onto each other is
            // how this parameter says so
            label: "Extra employment credit",
            value:
              p.furtherCredit.taperFrom === p.furtherCredit.taperTo
                ? `${eur(p.furtherCredit.amount)} up to ${eur(p.furtherCredit.taperTo)}`
                : `${eur(p.furtherCredit.amount)} to ${eur(p.furtherCredit.taperFrom)}, none past ${eur(p.furtherCredit.taperTo)}`,
          },
          { label: "Employer contributions", value: `≈ ${pc(p.employerRate)}` },
        );
      } else {
        rows.push({
          label: "Gestione separata",
          value: `${pc(p.selfEmployed.socialRate, 2)} up to ${eur(p.selfEmployed.contributionCeiling)}`,
        });
      }
      if (region) {
        rows.push(
          {
            label: `Regional surcharge (${region.name})`,
            value: region.regionalBrackets.length === 1
              ? pc(region.regionalBrackets[0].rate, 2)
              : `${pc(region.regionalBrackets[0].rate, 2)} to ${pc(
                  region.regionalBrackets[region.regionalBrackets.length - 1].rate,
                  2,
                )}`,
          },
          {
            label: "Municipal surcharge",
            value: region.municipalExemptBelow
              ? `${pc(region.municipalRate, 2)}, none at or under ${eur(region.municipalExemptBelow)}`
              : pc(region.municipalRate, 2),
          },
        );
      }
      return rows;
    },
  },
};
