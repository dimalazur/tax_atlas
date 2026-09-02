import { progressiveTax, selectRegion } from "../brackets";
import type {
  Bracket,
  CountryResult,
  HouseholdInput,
  RegionOption,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, municipalNote } from "./common";
import { bracketRows, chf, chf0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Switzerland — three governments taxing one income, and each with its own table
// ---------------------------------------------------------------------------

/**
 * A step of the federal tariff, as Art. 36 DBG writes it: an income the statute
 * names, the tax it owes at exactly that income, and what each further hundred
 * francs costs. The anchors are the law's own rounded figures, so a chain
 * recomputed from the rates alone drifts a few centimes from them — which is
 * why they are transcribed rather than derived.
 */
export interface CHStep {
  from: number;
  tax: number;
  per100: number;
}

/** the AHV rate a sole trader's whole profit is charged at, by the profit it reaches */
export interface CHRateStep {
  from: number;
  rate: number;
}

export interface CHFederal {
  single: CHStep[];
  /** married couples and single-parent families read this one */
  married: CHStep[];
  childDeduction: number;
  marriedDeduction: number;
  /** taken off the tax itself rather than the income, which is what makes it the Elterntarif */
  childTaxRelief: number;
}

/**
 * How a canton gets from a taxable income to its base tax. Zurich and Zug
 * publish two scales and hand the second to a household; Geneva publishes one
 * and reads the rate at half the income instead. Both are progressive, and the
 * difference is not a detail: it is the whole of how each canton taxes a family.
 */
export type CHScale =
  | { kind: "tariffs"; single: Bracket[]; married: Bracket[] }
  | { kind: "splitting"; brackets: Bracket[]; splitRate: number };

export interface CHCanton extends RegionOption {
  scale: CHScale;
  /** the canton's own social deductions, which are not the Confederation's */
  deductions: { personal: number; personalWithFamily: number; child: number };
  /** the canton's multiple of the base tax, what it gives back, and what it adds */
  canton: { rate: number; reduction: number; surcharge: number };
  commune: { name: string; rate: number };
}

export interface CHParams {
  federal: CHFederal;
  /** the general deductions, taken at the federal figures before either scale reads the income */
  deductions: {
    /** übrige Berufskosten: a share of the salary after contributions, floored and capped */
    professional: { rate: number; min: number; max: number };
    insurance: { single: number; married: number; perChild: number };
  };
  social: { ahvRate: number; alvRate: number; alvCeiling: number };
  selfEmployed: {
    /** the sinkende Beitragsskala: below the top step a smaller share of the whole profit */
    scale: CHRateStep[];
    minimumIncome: number;
    minimumContribution: number;
  };
  regions: CHCanton[];
}

/** the tariff read as the statute reads it: hundreds of francs, anchor by anchor */
const tariffTax = (steps: CHStep[], income: number) => {
  // "Restbeträge von weniger als CHF 100 fallen ausser Betracht" — the federal
  // tariff never sees the last two digits of a taxable income.
  const base = Math.floor(Math.max(0, income) / 100) * 100;
  let step: CHStep | undefined;
  for (const s of steps) if (base >= s.from) step = s;
  return step ? step.tax + ((base - step.from) / 100) * step.per100 : 0;
};

const rateOn = (scale: CHRateStep[], income: number) => {
  let rate = 0;
  for (const s of scale) if (income >= s.from) rate = s.rate;
  return rate;
};

/** what one earner hands to the social insurances, on either side of the payslip */
const socialOn = (s: CHParams["social"], gross: number) =>
  gross <= 0 ? 0 : gross * s.ahvRate + Math.min(gross, s.alvCeiling) * s.alvRate;

const selfEmployedOn = (se: CHParams["selfEmployed"], profit: number) => {
  if (profit <= 0) return 0;
  if (profit < se.minimumIncome) return se.minimumContribution;
  return profit * rateOn(se.scale, profit);
};

/** the base tax the canton then takes its multiple of */
const cantonalBase = (canton: CHCanton, taxable: number, familyTariff: boolean) => {
  if (taxable <= 0) return 0;
  const scale = canton.scale;
  if (scale.kind === "tariffs")
    return progressiveTax(familyTariff ? scale.married : scale.single, taxable);
  // Geneva applies one scale to everybody and gives a household the rate its
  // half-income would pay, which is the same relief the second table is.
  const rated = taxable * (familyTariff ? scale.splitRate : 1);
  return (progressiveTax(scale.brackets, rated) / rated) * taxable;
};

function calcCH(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as CHParams;
  const canton = selectRegion(p.regions, input.region)!;
  const self = input.employmentType === "self_employed";
  const married = input.maritalStatus === "married";
  const earners = [input.grossAnnual, ...(married ? [input.spouseGrossAnnual] : [])];
  const grossTotal = earners.reduce((a, g) => a + g, 0);
  // A household with children is assessed on the family scale whether or not
  // there are two adults in it: that is what the Elterntarif is for.
  const familyTariff = married || input.children > 0;

  const contributions = earners.reduce(
    (a, gross) => a + (self ? selfEmployedOn(p.selfEmployed, gross) : socialOn(p.social, gross)),
    0,
  );
  const employerCost =
    grossTotal + (self ? 0 : earners.reduce((a, gross) => a + socialOn(p.social, gross), 0));

  const pro = p.deductions.professional;
  const professional = self
    ? 0
    : earners.reduce((a, gross) => {
        if (gross <= 0) return a;
        const salary = gross - socialOn(p.social, gross);
        return a + Math.min(Math.max(pro.rate * salary, pro.min), pro.max);
      }, 0);
  const insurance =
    (married ? p.deductions.insurance.married : p.deductions.insurance.single) +
    input.children * p.deductions.insurance.perChild;

  // The Reineinkommen: what both governments start from, before either applies
  // the social deductions it alone decides.
  const netIncome = Math.max(0, grossTotal - contributions - professional - insurance);

  const f = p.federal;
  const federalTaxable = Math.max(
    0,
    netIncome - input.children * f.childDeduction - (married ? f.marriedDeduction : 0),
  );
  const federal = Math.max(
    0,
    tariffTax(familyTariff ? f.married : f.single, federalTaxable) -
      input.children * f.childTaxRelief,
  );

  const d = canton.deductions;
  const cantonalTaxable = Math.max(
    0,
    netIncome - (familyTariff ? d.personalWithFamily : d.personal) - input.children * d.child,
  );
  const base = cantonalBase(canton, cantonalTaxable, familyTariff);
  // The canton's own multiple, less what Geneva hands back and plus what it
  // adds for home care; the commune then takes its own multiple of the same
  // base tax. Three governments, three figures — which is the point of showing
  // them apart rather than as one line.
  const cantonal =
    base *
    (canton.canton.rate * (1 - canton.canton.reduction) + canton.canton.surcharge);
  const communal = base * canton.commune.rate;

  const incomeTax = federal + cantonal + communal;
  const net = grossTotal - contributions - incomeTax;

  return {
    incomeTax,
    contributions: [
      {
        name: self ? "AHV/IV/EO (self-employed)" : "AHV/IV/EO and ALV",
        amount: contributions,
      },
    ],
    netAnnual: net,
    employerCostAnnual: self ? null : employerCost,
    notes: [...rule.assumptions, ...(canton.note ? [canton.note] : [])],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social security contributions", amount: contributions, kind: "deduction" as const },
      { label: "Professional & insurance deductions", amount: professional + insurance },
      { label: "Taxable income (cantonal)", amount: cantonalTaxable },
      { label: "Direct federal tax", amount: federal },
      { label: `Cantonal tax (${canton.name.split(" (")[0]})`, amount: cantonal },
      { label: `Communal tax (${canton.commune.name})`, amount: communal },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// The tariff of Art. 36 DBG for 2025, transcribed from the EFD's cold-progression
// ordinance as the ESTV circulates it: every anchor the statute names, and the
// flat 11.5% the top of each scale settles into.
const federal2025: CHFederal = {
  single: [
    { from: 15200, tax: 0, per100: 0.77 },
    { from: 33200, tax: 138.6, per100: 0.88 },
    { from: 43500, tax: 229.2, per100: 2.64 },
    { from: 58000, tax: 612, per100: 2.97 },
    { from: 76100, tax: 1149.55, per100: 5.94 },
    { from: 82000, tax: 1500, per100: 6.6 },
    { from: 108800, tax: 3268.8, per100: 8.8 },
    { from: 141500, tax: 6146.4, per100: 11 },
    { from: 184900, tax: 10920.4, per100: 13.2 },
    { from: 793400, tax: 91241, per100: 11.5 },
  ],
  married: [
    { from: 29700, tax: 0, per100: 1 },
    { from: 53400, tax: 237, per100: 2 },
    { from: 61300, tax: 395, per100: 3 },
    { from: 79100, tax: 929, per100: 4 },
    { from: 94900, tax: 1561, per100: 5 },
    { from: 108600, tax: 2246, per100: 6 },
    { from: 120500, tax: 2960, per100: 7 },
    { from: 130500, tax: 3660, per100: 8 },
    { from: 138300, tax: 4284, per100: 9 },
    { from: 144200, tax: 4815, per100: 10 },
    { from: 148200, tax: 5215, per100: 11 },
    { from: 150300, tax: 5446, per100: 12 },
    { from: 152300, tax: 5686, per100: 13 },
    { from: 940900, tax: 108203.5, per100: 11.5 },
  ],
  childDeduction: 6800,
  marriedDeduction: 2800,
  childTaxRelief: 263,
};

const federal2024: CHFederal = {
  single: [
    { from: 15000, tax: 0, per100: 0.77 },
    { from: 32800, tax: 137.05, per100: 0.88 },
    { from: 42900, tax: 225.9, per100: 2.64 },
    { from: 57200, tax: 603.4, per100: 2.97 },
    { from: 75200, tax: 1138, per100: 5.94 },
    { from: 81000, tax: 1482.5, per100: 6.6 },
    { from: 107400, tax: 3224.9, per100: 8.8 },
    { from: 139600, tax: 6058.5, per100: 11 },
    { from: 182600, tax: 10788.5, per100: 13.2 },
    { from: 783300, tax: 90079.5, per100: 11.5 },
  ],
  married: [
    { from: 29300, tax: 0, per100: 1 },
    { from: 52700, tax: 234, per100: 2 },
    { from: 60500, tax: 390, per100: 3 },
    { from: 78100, tax: 918, per100: 4 },
    { from: 93600, tax: 1538, per100: 5 },
    { from: 107200, tax: 2218, per100: 6 },
    { from: 119000, tax: 2926, per100: 7 },
    { from: 128800, tax: 3612, per100: 8 },
    { from: 136600, tax: 4236, per100: 9 },
    { from: 142300, tax: 4749, per100: 10 },
    { from: 146300, tax: 5149, per100: 11 },
    { from: 148300, tax: 5369, per100: 12 },
    { from: 150300, tax: 5609, per100: 13 },
    { from: 928700, tax: 106800.5, per100: 11.5 },
  ],
  childDeduction: 6700,
  marriedDeduction: 2800,
  childTaxRelief: 259,
};

/** § 35 StG Zürich, in force since the 2024 indexation and unchanged for 2025 */
const zurichScale: CHScale = {
  kind: "tariffs",
  single: [
    { upTo: 6900, rate: 0 },
    { upTo: 11800, rate: 0.02 },
    { upTo: 16600, rate: 0.03 },
    { upTo: 24500, rate: 0.04 },
    { upTo: 34100, rate: 0.05 },
    { upTo: 45100, rate: 0.06 },
    { upTo: 58000, rate: 0.07 },
    { upTo: 75400, rate: 0.08 },
    { upTo: 109000, rate: 0.09 },
    { upTo: 142200, rate: 0.1 },
    { upTo: 194900, rate: 0.11 },
    { upTo: 263300, rate: 0.12 },
    { upTo: null, rate: 0.13 },
  ],
  married: [
    { upTo: 13900, rate: 0 },
    { upTo: 20200, rate: 0.02 },
    { upTo: 28200, rate: 0.03 },
    { upTo: 37900, rate: 0.04 },
    { upTo: 49000, rate: 0.05 },
    { upTo: 63300, rate: 0.06 },
    { upTo: 95100, rate: 0.07 },
    { upTo: 127000, rate: 0.08 },
    { upTo: 174900, rate: 0.09 },
    { upTo: 232100, rate: 0.1 },
    { upTo: 294200, rate: 0.11 },
    { upTo: 365800, rate: 0.12 },
    { upTo: null, rate: 0.13 },
  ],
};

/** § 35 StG Zug for 2025 — the one scale in Switzerland whose top rates fall */
const zugScale2025: CHScale = {
  kind: "tariffs",
  single: [
    { upTo: 1100, rate: 0.005 },
    { upTo: 3300, rate: 0.01 },
    { upTo: 6100, rate: 0.02 },
    { upTo: 10100, rate: 0.03 },
    { upTo: 15300, rate: 0.0325 },
    { upTo: 21100, rate: 0.035 },
    { upTo: 26900, rate: 0.04 },
    { upTo: 34900, rate: 0.045 },
    { upTo: 46400, rate: 0.055 },
    { upTo: 59700, rate: 0.055 },
    { upTo: 74700, rate: 0.065 },
    { upTo: 94800, rate: 0.08 },
    { upTo: 120100, rate: 0.1 },
    { upTo: 149900, rate: 0.09 },
    { upTo: null, rate: 0.08 },
  ],
  married: [
    { upTo: 2200, rate: 0.005 },
    { upTo: 6600, rate: 0.01 },
    { upTo: 12200, rate: 0.02 },
    { upTo: 20200, rate: 0.03 },
    { upTo: 30600, rate: 0.0325 },
    { upTo: 42200, rate: 0.035 },
    { upTo: 53800, rate: 0.04 },
    { upTo: 69800, rate: 0.045 },
    { upTo: 92800, rate: 0.055 },
    { upTo: 119400, rate: 0.055 },
    { upTo: 149400, rate: 0.065 },
    { upTo: 189600, rate: 0.08 },
    { upTo: 240200, rate: 0.1 },
    { upTo: 299800, rate: 0.09 },
    { upTo: null, rate: 0.08 },
  ],
};

const zugScale2024: CHScale = {
  kind: "tariffs",
  single: [
    { upTo: 1100, rate: 0.005 },
    { upTo: 3300, rate: 0.01 },
    { upTo: 6100, rate: 0.02 },
    { upTo: 10000, rate: 0.03 },
    { upTo: 15100, rate: 0.0325 },
    { upTo: 20800, rate: 0.035 },
    { upTo: 26500, rate: 0.04 },
    { upTo: 34400, rate: 0.045 },
    { upTo: 45700, rate: 0.055 },
    { upTo: 58800, rate: 0.055 },
    { upTo: 73600, rate: 0.065 },
    { upTo: 93400, rate: 0.08 },
    { upTo: 118300, rate: 0.1 },
    { upTo: 147700, rate: 0.09 },
    { upTo: null, rate: 0.08 },
  ],
  married: [
    { upTo: 2200, rate: 0.005 },
    { upTo: 6600, rate: 0.01 },
    { upTo: 12200, rate: 0.02 },
    { upTo: 20000, rate: 0.03 },
    { upTo: 30200, rate: 0.0325 },
    { upTo: 41600, rate: 0.035 },
    { upTo: 53000, rate: 0.04 },
    { upTo: 68800, rate: 0.045 },
    { upTo: 91400, rate: 0.055 },
    { upTo: 117600, rate: 0.055 },
    { upTo: 147200, rate: 0.065 },
    { upTo: 186800, rate: 0.08 },
    { upTo: 236600, rate: 0.1 },
    { upTo: 295400, rate: 0.09 },
    { upTo: null, rate: 0.08 },
  ],
};

/** art. 41 LIPP as indexed for 2025 (indice 109.7), after the rate cut voted in November 2024 */
const genevaScale2025: CHScale = {
  kind: "splitting",
  splitRate: 0.5,
  brackets: [
    { upTo: 18649, rate: 0 },
    { upTo: 22469, rate: 0.073 },
    { upTo: 24716, rate: 0.082 },
    { upTo: 26962, rate: 0.091 },
    { upTo: 29210, rate: 0.1 },
    { upTo: 34827, rate: 0.109 },
    { upTo: 39320, rate: 0.113 },
    { upTo: 43815, rate: 0.123 },
    { upTo: 48309, rate: 0.128 },
    { upTo: 77518, rate: 0.132 },
    { upTo: 126950, rate: 0.142 },
    { upTo: 170764, rate: 0.15 },
    { upTo: 193234, rate: 0.156 },
    { upTo: 276369, rate: 0.158 },
    { upTo: 294345, rate: 0.16 },
    { upTo: 414554, rate: 0.168 },
    { upTo: 649355, rate: 0.176 },
    { upTo: null, rate: 0.18 },
  ],
};

const genevaScale2024: CHScale = {
  kind: "splitting",
  splitRate: 0.5,
  brackets: [
    { upTo: 18479, rate: 0 },
    { upTo: 22264, rate: 0.08 },
    { upTo: 24491, rate: 0.09 },
    { upTo: 26717, rate: 0.1 },
    { upTo: 28943, rate: 0.11 },
    { upTo: 34509, rate: 0.12 },
    { upTo: 38962, rate: 0.13 },
    { upTo: 43416, rate: 0.14 },
    { upTo: 47868, rate: 0.145 },
    { upTo: 76811, rate: 0.15 },
    { upTo: 125793, rate: 0.155 },
    { upTo: 169208, rate: 0.16 },
    { upTo: 191473, rate: 0.165 },
    { upTo: 273850, rate: 0.17 },
    { upTo: 291661, rate: 0.175 },
    { upTo: 410775, rate: 0.18 },
    { upTo: 643435, rate: 0.185 },
    { upTo: null, rate: 0.19 },
  ],
};

const cantons2025: CHCanton[] = [
  {
    code: "ZH",
    name: "Zurich (city of Zurich)",
    default: true,
    scale: zurichScale,
    // § 34 StG knows only a child and a support deduction: Zurich gives nobody
    // an allowance for existing, which is why the personal figures are zero.
    deductions: { personal: 0, personalWithFamily: 0, child: 9300 },
    canton: { rate: 0.98, reduction: 0, surcharge: 0 },
    commune: { name: "city of Zurich", rate: 1.19 },
    note: municipalNote("the city of Zurich", "The communal multiplier of 119%"),
  },
  {
    code: "ZG",
    name: "Zug (city of Zug)",
    scale: zugScale2025,
    deductions: { personal: 12000, personalWithFamily: 24000, child: 12600 },
    canton: { rate: 0.82, reduction: 0, surcharge: 0 },
    commune: { name: "city of Zug", rate: 0.5211 },
    note: municipalNote("the city of Zug", "The communal multiplier of 52.11%"),
  },
  {
    code: "GE",
    name: "Geneva (Ville de Genève)",
    scale: genevaScale2025,
    // Geneva's only social deduction is the charge de famille; the exempt first
    // tranche of the barème does the work a personal allowance does elsewhere.
    deductions: { personal: 0, personalWithFamily: 0, child: 13660 },
    canton: { rate: 1.475, reduction: 0.12, surcharge: 0.01 },
    commune: { name: "Ville de Genève", rate: 0.4549 },
    note: municipalNote("the Ville de Genève", "The 45.49 communal centimes"),
  },
];

// What 2024 changed, canton by canton: Zug indexes its scale and its social
// deductions every year, Geneva cut its rates for 2025, and Zurich — which
// adjusts once every two years and did so in 2024 — changed nothing at all.
const cantons2024: Record<string, Partial<CHCanton>> = {
  ZG: {
    scale: zugScale2024,
    deductions: { personal: 11800, personalWithFamily: 23600, child: 12500 },
  },
  GE: {
    scale: genevaScale2024,
    deductions: { personal: 0, personalWithFamily: 0, child: 13536 },
  },
};

const chParams: CHParams = {
  federal: federal2025,
  deductions: {
    professional: { rate: 0.03, min: 2000, max: 4000 },
    insurance: { single: 1800, married: 3700, perChild: 700 },
  },
  social: { ahvRate: 0.053, alvRate: 0.011, alvCeiling: 148200 },
  selfEmployed: {
    scale: [
      { from: 10100, rate: 0.05371 },
      { from: 17600, rate: 0.05494 },
      { from: 23000, rate: 0.05617 },
      { from: 25500, rate: 0.05741 },
      { from: 28000, rate: 0.05864 },
      { from: 30500, rate: 0.05987 },
      { from: 33000, rate: 0.06235 },
      { from: 35500, rate: 0.06481 },
      { from: 38000, rate: 0.06728 },
      { from: 40500, rate: 0.06976 },
      { from: 43000, rate: 0.07222 },
      { from: 45500, rate: 0.07469 },
      { from: 48000, rate: 0.0784 },
      { from: 50500, rate: 0.08209 },
      { from: 53000, rate: 0.0858 },
      { from: 55500, rate: 0.08951 },
      { from: 58000, rate: 0.09321 },
      { from: 60500, rate: 0.1 },
    ],
    minimumIncome: 10100,
    minimumContribution: 530,
  },
  regions: cantons2025,
};

// 2024, before the federal indexation of 1.31% and before Geneva cut its own
// rates: the child deduction stood at CHF 6,700, the insurance deduction for a
// couple at CHF 3,600, and the Genevan top rate at 19% rather than 18%. Zurich
// changed nothing — its scale is adjusted once every two years, and 2024 was
// the year it moved.
const chParams2024: CHParams = {
  ...chParams,
  federal: federal2024,
  deductions: {
    ...chParams.deductions,
    insurance: { single: 1800, married: 3600, perChild: 700 },
  },
  // The AHV moves these figures with the pension indexation, every second
  // year — so the scale the leaflet published for 2023 is the one 2024 was
  // charged on, and the minimum contribution stood at CHF 514 until 2025.
  selfEmployed: {
    scale: [
      { from: 9800, rate: 0.05371 },
      { from: 17500, rate: 0.05494 },
      { from: 21300, rate: 0.05617 },
      { from: 23800, rate: 0.05741 },
      { from: 26300, rate: 0.05864 },
      { from: 28800, rate: 0.05987 },
      { from: 31300, rate: 0.06235 },
      { from: 33800, rate: 0.06481 },
      { from: 36300, rate: 0.06728 },
      { from: 38800, rate: 0.06976 },
      { from: 41300, rate: 0.07222 },
      { from: 43800, rate: 0.07469 },
      { from: 46300, rate: 0.0784 },
      { from: 48800, rate: 0.08209 },
      { from: 51300, rate: 0.0858 },
      { from: 53800, rate: 0.08951 },
      { from: 56300, rate: 0.09321 },
      { from: 58800, rate: 0.1 },
    ],
    minimumIncome: 9800,
    minimumContribution: 514,
  },
  regions: cantons2025.map((c) => ({ ...c, ...cantons2024[c.code] })),
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "CH",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Unselbstständige Erwerbstätigkeit (Bund, Kanton und Gemeinde)",
    params: chParams,
    sourceName: "Eidgenössische Steuerverwaltung ESTV",
    sourceUrl: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Three governments tax the same income: the Confederation by its own tariff, the canton by its scale, and the commune by a multiple of the canton's base tax. Only three cantons and their capital communes are modeled, out of 26 cantons and some 2,100 communes.",
      "Married couples are assessed jointly on the sum of their incomes, and read the married tariff; a single parent living with children reads the same tariff, which is what Swiss law provides.",
      "AHV/IV/EO is 5.3% from each side of the payslip and ALV 1.1% from each up to CHF 148,200; the solidarity contribution above that ceiling was abolished in 2023.",
      "The occupational pension (BVG) and accident insurance are excluded: both depend on the employer's plan rather than the statute. Because their contributions would be deductible, the tax shown here is higher than a real Swiss payslip's, and so is the net.",
      "The general deductions modeled are the lump sum for other professional expenses (3% of salary after contributions, between CHF 2,000 and CHF 4,000) and the insurance-premium deduction, both at the federal figures — each canton sets its own, generally larger, so the cantonal tax shown is slightly overstated.",
      "Commuting and meal deductions, pillar 3a contributions, the two-earner deduction and childcare costs are not modeled; a real return would claim several of them.",
      "Church tax is not modeled, on the assumption of no confessional membership, and the cantonal wealth tax is not an income levy and is not modeled either.",
      "The employer's family-allowance (FAK) and administration contributions vary by canton and compensation fund and are not included in the employer cost.",
    ],
  },
  {
    countryCode: "CH",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selbstständige Erwerbstätigkeit (Einzelunternehmen)",
    params: chParams,
    sourceName: "Informationsstelle AHV/IV — Merkblatt 2.02",
    sourceUrl: "https://www.ahv-iv.ch/p/2.02.d",
    status: "verified",
    verifiedAt: "2026-08-31",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is business profit: expenses other than the AHV contribution are assumed already deducted.",
      "A sole trader pays AHV/IV/EO alone, at 10% of profit from CHF 60,500 upward and on a declining scale below it, with a minimum contribution of CHF 530 — and pays no ALV at all, which is the cover the lower rate buys out of.",
      "The contribution is deductible from taxable income, as it is for an employee, but the lump sum for professional expenses is a salary deduction and is not given on business income.",
      "The AHV charges its contribution on profit after the contribution itself; that circularity is not modeled, so the contribution shown is a few francs high.",
      "The same three governments tax the profit as tax a salary, on the same scales.",
    ],
  },
];

export const CH: CountryModule = {
  country: { code: "CH", name: "Switzerland", currency: "CHF", flag: "🇨🇭", active: true },
  calculator: calcCH,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": chParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://www.estv.admin.ch/dam/de/sd-web/WjAyOH-ZcT5b/dbst-tairfe-58c-2024-de.pdf",
          name: "ESTV — Tabelle für die Berechnung der direkten Bundessteuer der natürlichen Personen, Tarife 2024",
        },
        self_employed: {
          url: "https://www.bsv.admin.ch/dam/bsv/de/dokumente/ahv/uebersichten/renten-und-beitraege-01012024.pdf.download.pdf/renten-und-beitraege-01012024.pdf",
          name: "Bundesamt für Sozialversicherungen — Beträge gültig ab 1. Januar 2024",
        },
      },
      notes: {
        "": [
          "Zurich's scale and deductions were indexed on 1 January 2024 and stood unchanged for 2025, so only the Confederation's tariff, Zug's annual indexation and Geneva's pre-reform rates differ from the current year.",
        ],
      },
    }),
  ],
  content: {
    regionLabel: "Canton & commune",
    mechanism: {
      employee: [
        "Switzerland taxes one income three times over: the Confederation at up to 11.5%, the canton by its own scale, and the commune by a multiple of the canton's base tax — so where you live inside the country matters more than in any other European state.",
        "The spread is the point: on the same salary, the city of Zug charges roughly half what the Ville de Genève does, and Zurich sits between them. Zug's scale even falls back from 10% to 8% at the top, which no other tariff in Europe does.",
        "Married couples are assessed jointly. Zurich and Zug hand a household a second, gentler scale; Geneva instead charges the whole income at the rate half of it would pay, which comes to much the same relief by a different route.",
        "Social insurance is light by European standards — 5.3% for the pension system and 1.1% for unemployment, each matched by the employer and the second capped at CHF 148,200 — which is most of why Swiss net pay looks the way it does.",
      ],
      self_employed: [
        "A sole trader pays AHV/IV/EO at 10% of profit and nothing to the unemployment insurance, which is the cover the missing 1.1% would have bought.",
        "Below CHF 60,500 of profit the rate falls away on a published scale to 5.371%, so a small Swiss trade is charged less than a small salary is — the opposite of the arrangement in most of Europe.",
        "The income tax is the same three-layer computation as an employee's, on the same scales; what a trade loses is the salary lump sum for professional expenses.",
      ],
    },
    bracketTable: (params, _et, regionCode) => {
      const p = params as CHParams;
      const canton = selectRegion(p.regions, regionCode)!;
      const scale = canton.scale;
      return {
        title: `Cantonal base tax — ${canton.name}`,
        rows: bracketRows(scale.kind === "tariffs" ? scale.single : scale.brackets, chf),
        note:
          scale.kind === "tariffs"
            ? `The canton takes ${pc(canton.canton.rate)} of this base tax and the commune ${pc(canton.commune.rate)}; a household reads a second, wider scale. Direct federal tax is charged on top.`
            : `The canton takes ${pc(canton.canton.rate)} of this base tax less a ${pc(canton.canton.reduction)} reduction, and the commune ${pc(canton.commune.rate)}; a household is charged at the rate half its income would pay. Direct federal tax is charged on top.`,
      };
    },
    parameters: (params, et, regionCode) => {
      const p = params as CHParams;
      const canton = selectRegion(p.regions, regionCode)!;
      // the tariff's last step is a rate per hundred francs, which is the flat
      // rate the top of the scale settles into
      const federalTop = p.federal.single[p.federal.single.length - 1].per100 / 100;
      const top = p.selfEmployed.scale[p.selfEmployed.scale.length - 1];
      return [
        { label: "Federal tax, top rate", value: pc(federalTop) },
        { label: "Federal child deduction", value: chf0(p.federal.childDeduction) },
        { label: "Cantonal multiplier", value: pc(canton.canton.rate) },
        { label: `Communal multiplier (${canton.commune.name})`, value: pc(canton.commune.rate) },
        ...(et === "employee"
          ? [
              { label: "AHV/IV/EO (employee)", value: pc(p.social.ahvRate) },
              {
                label: "ALV (employee)",
                value: `${pc(p.social.alvRate)} up to ${chf0(p.social.alvCeiling)}`,
              },
            ]
          : [
              {
                label: "AHV/IV/EO (self-employed)",
                value: `${pc(top.rate)} above ${chf0(top.from)}`,
              },
              {
                label: "Minimum contribution",
                value: `${chf0(p.selfEmployed.minimumContribution)} below ${chf0(p.selfEmployed.minimumIncome)}`,
              },
            ]),
      ];
    },
  },
};
