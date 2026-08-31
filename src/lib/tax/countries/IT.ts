import { progressiveTax, selectRegion } from "../brackets";
import type { Bracket, RegionOption, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, pc } from "./format";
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

export interface ITParams {
  brackets: Bracket[];
  employeeSocialRate: number;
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

function itFurtherCredit(c: ITFurtherCredit, income: number): number {
  if (income <= c.from || income > c.taperTo) return 0;
  if (income <= c.taperFrom) return c.amount;
  return (c.amount * (c.taperTo - income)) / (c.taperTo - c.taperFrom);
}

function assessIT(p: ITParams, { gross, employmentType, region }: PersonContext<ITRegion>) {
  if (gross <= 0) return { social: 0, taxable: 0, irpef: 0, credit: 0, further: 0, local: 0 };
  const employee = employmentType === "employee";
  const social = employee
    ? gross * p.employeeSocialRate
    : Math.min(gross, p.selfEmployed.contributionCeiling) * p.selfEmployed.socialRate;
  const taxable = Math.max(0, gross - social);
  const gross_ = progressiveTax(p.brackets, taxable);
  // both are detrazioni dall'imposta lorda, so between them they can bring the
  // tax to nothing and no further; each line reports what it actually took off
  const credit = employee ? Math.min(gross_, itEmploymentCredit(p.employmentCredit, taxable)) : 0;
  const further = employee ? Math.min(gross_ - credit, itFurtherCredit(p.furtherCredit, taxable)) : 0;
  return {
    social,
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
        { label: "Social contributions", amount: social, kind: "deduction" },
        { label: "Taxable income", amount: total((x) => x.taxable) },
        {
          label: "IRPEF before credits",
          amount: irpef + total((x) => x.credit) + total((x) => x.further),
        },
        { label: "Employment credit", amount: -total((x) => x.credit) || 0 },
        { label: "Further 2025 credit", amount: -total((x) => x.further) || 0 },
        { label: "IRPEF", amount: irpef },
        { label: "Regional & municipal surcharge", amount: local },
      ],
    };
  },
});

const surchargeNote = (where: string) =>
  `Addizionale regionale scale and comunale rate for ${where} as the Dipartimento delle Finanze publishes them for 2025; municipal rates vary by comune, and regional detrazioni are not modeled.`;

const itRegions: ITRegion[] = [
  {
    code: "AVG",
    name: "National average",
    default: true,
    // A stand-in rather than a published scale: no region charges this, and it
    // is here so a visitor who has not picked a region sees a plausible middle
    // instead of nothing. The three below are the real published tables.
    regionalBrackets: [{ upTo: null, rate: 0.0173 }],
    municipalRate: 0.0065,
    note: "Regional and municipal surcharges shown at a national middle; pick a region to use its own published scale.",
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
    note: surchargeNote("Lazio and the comune of Rome"),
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
    note: surchargeNote("Lombardy and the comune of Milan"),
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
    note: surchargeNote("Campania and the comune of Naples"),
  },
];

const itParams: ITParams = {
  brackets: [
    { upTo: 28000, rate: 0.23 },
    { upTo: 50000, rate: 0.35 },
    { upTo: null, rate: 0.43 },
  ],
  employeeSocialRate: 0.0919,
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
  furtherCredit: { amount: 1200, from: 0, taperFrom: 15000, taperTo: 15000 },
  selfEmployed: { ...itParams.selfEmployed, contributionCeiling: 119650 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "IT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lavoro dipendente (IRPEF)",
    params: itParams,
    sourceName: "Agenzia delle Entrate — IRPEF",
    sourceUrl: "https://www.agenziaentrate.gov.it/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "IRPEF is assessed individually; there is no joint filing, so a couple is two separate assessments.",
      "Two detrazioni for employment income are modeled: the art. 13 credit, and beside it whichever extra payment the year had — the further credit between €20,000 and €40,000 from 2025, and the trattamento integrativo of €1,200 up to €15,000 before it.",
      "The somma paid through payroll to employees under €20,000 (7.1%, 5.3% or 4.8% of employment income) is not modeled.",
      "Assegno Unico Universale for children is a benefit paid outside the tax system and is not counted.",
      "INPS employee contribution applied at the standard rate; the extra percentage point charged above the first pensionable band, and the massimale for those first insured from 1996, are not modeled.",
      "Regional and municipal surcharges default to a national middle that no region charges; picking a region applies that region's own published scale.",
    ],
  },
  {
    countryCode: "IT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Lavoro autonomo (regime ordinario)",
    params: itParams,
    sourceName: "Agenzia delle Entrate / INPS gestione separata",
    sourceUrl: "https://www.agenziaentrate.gov.it/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Gestione separata contribution at the standard rate for professionals without their own pension fund, charged up to the year's massimale.",
      "Regime forfettario (the 5%/15% flat regime) is not modeled — this is the ordinary regime.",
      "Business expenses beyond contributions are not deducted.",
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
      sourceUrl: {
        employee: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-12-30;216",
        self_employed:
          "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2024.01.gestione-separata-le-aliquote-contributive-per-il-2024.html",
      },
      sourceName: {
        employee: "d.lgs. 216/2023 — scaglioni e detrazione di lavoro dipendente per il 2024",
        self_employed: "INPS, circolare 24/2024 — gestione separata, aliquote e massimale 2024",
      },
      notes: {
        "": [
          "2024 was the first year of the three-band scale and of the €1,955 employment credit, both of which the current year inherited unchanged; what it did not have is the bonus, the extra payment then being the trattamento integrativo — a flat €1,200 that stopped dead at €15,000 of income.",
          "Regional and municipal surcharges are carried over from the current year rather than transcribed for 2024; each region and comune sets its own and they move independently of the national scale — and the current year's rule they are carried from is itself still a draft.",
          "The trattamento integrativo is modeled as a detrazione bounded by whatever tax is left, where the law pays it as a sum of €1,200 on a condition; between about €9,000 and €15,100 of gross the two part company, and the model is the smaller of them.",
        ],
      },
    }),
  ],
  paramKinds,
  content: {
    regionLabel: "Region (surcharges)",
    mechanism: {
      employee: [
        "IRPEF runs on three brackets — 23%, 35% and 43% — applied to income after INPS contributions, which come off the gross first.",
        "The detrazione da lavoro dipendente is a tax credit that shrinks as income rises and reaches zero at €50,000, which is what makes low Italian salaries taxed far more lightly than the headline 23% suggests.",
        "A second credit introduced for 2025 is worth a flat €1,000 between €20,000 and €32,000 and then straight-lines away, so it has run out by €40,000.",
        "On top of IRPEF sit a regional and a municipal surcharge. The regional one is a scale of its own, not a single rate: Lombardy runs from 1.23% to 1.73% and Lazio from 1.73% to 3.33%, so where you live is worth a few hundred euro a year.",
        "There is no joint filing: a couple is two separate assessments, and support for children arrives as the Assegno Unico benefit rather than through the tax return.",
      ],
      self_employed: [
        "The ordinary regime taxes professional income on the same IRPEF scale after the Gestione Separata contribution, without the employment credit.",
        "That contribution stops at the year's massimale, so income above roughly €120,600 carries income tax alone.",
        "The regime forfettario — a 5% or 15% substitute tax for small revenues — is not modeled here, and is usually far better for those who qualify.",
      ],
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
          { label: "Employment credit (maximum)", value: eur(p.employmentCredit[0].fixed) },
          { label: "Employment credit ends at", value: eur(50000) },
          {
            label: "Further 2025 credit",
            value: `${eur(p.furtherCredit.amount)} to ${eur(p.furtherCredit.taperFrom)}, none past ${eur(p.furtherCredit.taperTo)}`,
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
