import { progressiveTax, selectRegion } from "../brackets";
import type {
  Bracket,
  CountryResult,
  HouseholdInput,
  RegionOption,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { bracketRows, eur, pc } from "./format";
import type { CountryModule, ParameterRow } from "./types";

// ---------------------------------------------------------------------------
// Italy — IRPEF with the employment credit and regional/municipal surcharges
// ---------------------------------------------------------------------------

export interface ITRegion extends RegionOption {
  /** addizionale regionale, as a rate on taxable income */
  regionalRate: number;
  /** addizionale comunale of the region's main city */
  municipalRate: number;
}

/** one piece of the detrazione da lavoro dipendente: fixed + extra × (from − income) / over */
export interface ITCreditPiece {
  upTo: number | null;
  fixed: number;
  extra?: number;
  from?: number;
  over?: number;
}

export interface ITParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  employerRate: number;
  employmentCredit: ITCreditPiece[];
  selfEmployed: { socialRate: number };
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

function calcITPerson(p: ITParams, gross: number, employmentType: string, surcharge: number) {
  if (gross <= 0) return { social: 0, taxable: 0, irpef: 0, credit: 0, local: 0 };
  const employee = employmentType === "employee";
  const social = gross * (employee ? p.employeeSocialRate : p.selfEmployed.socialRate);
  const taxable = Math.max(0, gross - social);
  const gross_ = progressiveTax(p.brackets, taxable);
  const credit = employee ? Math.min(gross_, itEmploymentCredit(p.employmentCredit, taxable)) : 0;
  return {
    social,
    taxable,
    irpef: Math.max(0, gross_ - credit),
    credit,
    local: taxable * surcharge,
  };
}

function calcIT(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ITParams;
  const region = selectRegion(p.regions ?? [], input.region);
  const surcharge = (region?.regionalRate ?? 0) + (region?.municipalRate ?? 0);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";

  // IRPEF is assessed individually; a couple is two separate assessments
  const people = [
    calcITPerson(p, input.grossAnnual, input.employmentType, surcharge),
    ...(married ? [calcITPerson(p, input.spouseGrossAnnual, input.employmentType, surcharge)] : []),
  ];
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const social = total((x) => x.social);
  const irpef = total((x) => x.irpef);
  const local = total((x) => x.local);
  const incomeTax = irpef + local;
  const contributions = [
    {
      name: input.employmentType === "employee" ? "INPS (employee)" : "Gestione separata",
      amount: social,
    },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: social, kind: "deduction" as const },
      { label: "Taxable income", amount: total((x) => x.taxable) },
      { label: "IRPEF before credits", amount: irpef + total((x) => x.credit) },
      { label: "Employment credit", amount: -total((x) => x.credit) || 0 },
      { label: "IRPEF", amount: irpef },
      { label: "Regional & municipal surcharge", amount: local },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const surchargeNote = (where: string) =>
  `Addizionale regionale and comunale rates for ${where} transcribed from the published tables; municipal rates vary by comune and exemption thresholds are not modeled.`;

const itRegions: ITRegion[] = [
  {
    code: "AVG",
    name: "National average",
    default: true,
    regionalRate: 0.0173,
    municipalRate: 0.0065,
  },
  {
    code: "LAZ",
    name: "Lazio (Rome)",
    regionalRate: 0.0333,
    municipalRate: 0.009,
    note: surchargeNote("Lazio and the comune of Rome"),
  },
  {
    code: "LOM",
    name: "Lombardy (Milan)",
    regionalRate: 0.0123,
    municipalRate: 0.008,
    note: surchargeNote("Lombardy and the comune of Milan"),
  },
  {
    code: "CAM",
    name: "Campania (Naples)",
    regionalRate: 0.0333,
    municipalRate: 0.008,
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
  selfEmployed: { socialRate: 0.2607 },
  regions: itRegions,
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
      "Detrazione da lavoro dipendente modeled on its published formula; the trattamento integrativo and other bonuses are not.",
      "Assegno Unico Universale for children is a benefit paid outside the tax system and is not counted.",
      "INPS employee contribution applied at the standard rate with no assessment ceiling.",
      "Regional and municipal surcharges default to a national average; picking a region applies that region's published rates.",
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
      "Gestione separata contribution at the standard rate for professionals without their own pension fund.",
      "Regime forfettario (the 5%/15% flat regime) is not modeled — this is the ordinary regime.",
      "Business expenses beyond contributions are not deducted.",
    ],
  },
];

export const IT: CountryModule = {
  country: { code: "IT", name: "Italy", currency: "EUR", flag: "🇮🇹", active: true },
  calculator: calcIT,
  rules: rules2025,
  content: {
    regionLabel: "Region (surcharges)",
    mechanism: {
      employee: [
        "IRPEF runs on three brackets — 23%, 35% and 43% — applied to income after INPS contributions, which come off the gross first.",
        "The detrazione da lavoro dipendente is a tax credit that shrinks as income rises and reaches zero at €50,000, which is what makes low Italian salaries taxed far more lightly than the headline 23% suggests.",
        "On top of IRPEF sit a regional and a municipal surcharge, worth one to four points depending on where you live — pick a region to see its own rates.",
        "There is no joint filing: a couple is two separate assessments, and support for children arrives as the Assegno Unico benefit rather than through the tax return.",
      ],
      self_employed: [
        "The ordinary regime taxes professional income on the same IRPEF scale after the Gestione Separata contribution, without the employment credit.",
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
          { label: "Employer contributions", value: `≈ ${pc(p.employerRate)}` },
        );
      } else {
        rows.push({ label: "Gestione separata", value: pc(p.selfEmployed.socialRate, 2) });
      }
      if (region) {
        rows.push(
          { label: `Regional surcharge (${region.name})`, value: pc(region.regionalRate, 2) },
          { label: "Municipal surcharge", value: pc(region.municipalRate, 2) },
        );
      }
      return rows;
    },
  },
};
