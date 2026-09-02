import { selectRegion } from "../brackets";
import type {
  ContributionLine,
  CountryResult,
  HouseholdInput,
  RegionOption,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { eur, pc } from "./format";
import { priorYearVerified } from "./history";
import type { BracketRow, CountryModule, ParamKinds } from "./types";

// ---------------------------------------------------------------------------
// Germany — income tax via the official §32a EStG zone formula, stored as params
// ---------------------------------------------------------------------------

interface DEZoneQuad {
  type: "quad";
  upTo: number | null;
  a: number;
  b: number;
  c: number;
  x0: number;
}
interface DEZoneLin {
  type: "lin";
  upTo: number | null;
  rate: number;
  minus: number;
}
interface DEZoneZero {
  type: "zero";
  upTo: number | null;
}
type DEZone = DEZoneQuad | DEZoneLin | DEZoneZero;

export interface DEParams {
  zones: DEZone[];
  employeeAllowance: number;
  childAllowancePerChild: number;
  social: {
    pensionRate: number;
    pensionCeiling: number;
    unemploymentRate: number;
    healthRate: number;
    healthCeiling: number;
    careRate: number;
  };
  employerSocialRate: number;
  selfEmployed: { healthCareRate: number; healthCeiling: number };
  regions?: DERegion[];
}

export interface DERegion extends RegionOption {
  /** church tax as a share of assessed income tax; 0 for non-members */
  churchTaxRate: number;
}

const churchTaxNote = (rate: string, where: string) =>
  `Church tax at ${rate} of assessed income tax (${where}); its deductibility as a Sonderausgabe is not modeled.`;

export const deChurchRegions: DERegion[] = [
  { code: "NONE", name: "No church tax", default: true, churchTaxRate: 0 },
  {
    code: "CH8",
    name: "Church member — Bavaria / Baden-Württemberg (8%)",
    churchTaxRate: 0.08,
    note: churchTaxNote("8%", "Bavaria, Baden-Württemberg"),
  },
  {
    code: "CH9",
    name: "Church member — other states (9%)",
    churchTaxRate: 0.09,
    note: churchTaxNote("9%", "all states except Bavaria and Baden-Württemberg"),
  },
];

const params2025: DEParams = {
  zones: [
    { type: "zero", upTo: 12096 },
    { type: "quad", upTo: 17443, a: 932.3, b: 1400, c: 0, x0: 12096 },
    { type: "quad", upTo: 68480, a: 176.64, b: 2397, c: 1015.13, x0: 17443 },
    { type: "lin", upTo: 277825, rate: 0.42, minus: 10911.92 },
    { type: "lin", upTo: null, rate: 0.45, minus: 19246.67 },
  ],
  employeeAllowance: 1230,
  childAllowancePerChild: 9600,
  social: {
    pensionRate: 0.093,
    pensionCeiling: 96600,
    unemploymentRate: 0.013,
    healthRate: 0.0855,
    healthCeiling: 66150,
    careRate: 0.018,
  },
  employerSocialRate: 0.2095,
  selfEmployed: { healthCareRate: 0.207, healthCeiling: 66150 },
  regions: deChurchRegions,
};

const params2024: DEParams = {
  zones: [
    { type: "zero", upTo: 11784 },
    { type: "quad", upTo: 17005, a: 954.8, b: 1400, c: 0, x0: 11784 },
    { type: "quad", upTo: 66760, a: 181.19, b: 2397, c: 991.21, x0: 17005 },
    { type: "lin", upTo: 277825, rate: 0.42, minus: 10636.31 },
    { type: "lin", upTo: null, rate: 0.45, minus: 18971.06 },
  ],
  employeeAllowance: 1230,
  // 3.306 Kinderfreibetrag per parent plus 1.464 for the Betreuungsbedarf,
  // both parents' halves together. The first of those was raised from 3.192
  // in December 2024 with effect from the start of the year, so 2024's child
  // allowance is 9.540 and not the 9.312 the reconstruction carried.
  childAllowancePerChild: 9540,
  social: {
    pensionRate: 0.093,
    pensionCeiling: 90600,
    unemploymentRate: 0.013,
    // 7.3 allgemeiner Beitragssatz plus half of 2024's 1.7% average Zusatzbeitrag
    healthRate: 0.0815,
    healthCeiling: 62100,
    careRate: 0.017,
  },
  // 9.3 + 1.3 + 8.15 + 1.7, the employer's half of each of the four
  employerSocialRate: 0.2045,
  // 14.6 + 1.7 average Zusatzbeitrag + 3.4 Pflege, all of it the member's own
  selfEmployed: { healthCareRate: 0.197, healthCeiling: 62100 },
  regions: deChurchRegions,
};

function deFormula(zones: DEZone[], x: number): number {
  for (const z of zones) {
    const upper = z.upTo ?? Infinity;
    if (x <= upper || z.upTo === null) {
      if (z.type === "zero") return 0;
      if (z.type === "quad") {
        const y = (x - z.x0) / 10000;
        return (z.a * y + z.b) * y + z.c;
      }
      return z.rate * x - z.minus;
    }
  }
  return 0;
}

function calcDE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as DEParams;
  const notes = [...rule.assumptions];

  const socialFor = (gross: number): ContributionLine[] => {
    if (input.employmentType === "self_employed") {
      const base = Math.min(gross, p.selfEmployed.healthCeiling);
      return [
        {
          name: "Health + care insurance (voluntary statutory)",
          amount: base * p.selfEmployed.healthCareRate,
        },
      ];
    }
    const pensionBase = Math.min(gross, p.social.pensionCeiling);
    const healthBase = Math.min(gross, p.social.healthCeiling);
    return [
      { name: "Pension insurance", amount: pensionBase * p.social.pensionRate },
      { name: "Unemployment insurance", amount: pensionBase * p.social.unemploymentRate },
      { name: "Health insurance", amount: healthBase * p.social.healthRate },
      { name: "Long-term care insurance", amount: healthBase * p.social.careRate },
    ];
  };

  const primarySocial = socialFor(input.grossAnnual);
  const spouseSocial =
    input.maritalStatus === "married" && input.spouseGrossAnnual > 0
      ? socialFor(input.spouseGrossAnnual)
      : [];

  const allowance = input.employmentType === "employee" ? p.employeeAllowance : 0;
  // The seeded figure is what a couple gets between them; each parent is
  // assessed on half, so a single filer takes half unless the other parent's
  // share is transferred — which this does not model.
  const childDeduction =
    input.children * p.childAllowancePerChild * (input.maritalStatus === "married" ? 1 : 0.5);

  const taxableOf = (gross: number, social: ContributionLine[], extra: number) =>
    Math.max(0, gross - sum(social) - allowance - extra);

  // §32a rounds the assessed tax down to whole euros
  const taxOn = (taxable: number) => Math.floor(deFormula(p.zones, taxable));

  let baseIncomeTax: number;
  let taxableTotal: number;
  if (input.maritalStatus === "married") {
    const joint =
      taxableOf(input.grossAnnual, primarySocial, 0) +
      taxableOf(input.spouseGrossAnnual, spouseSocial, 0) -
      childDeduction;
    taxableTotal = Math.max(0, joint);
    // The Splittingtabelle is twice a Grundtabelle entry, and those are whole
    // euros — so the halved tax rounds before it is doubled, never after.
    baseIncomeTax = 2 * taxOn(taxableTotal / 2);
  } else {
    taxableTotal = taxableOf(input.grossAnnual, primarySocial, childDeduction);
    baseIncomeTax = taxOn(taxableTotal);
  }

  const region = selectRegion(p.regions ?? [], input.region);
  const churchTax = baseIncomeTax * (region?.churchTaxRate ?? 0);
  if (churchTax > 0 && region?.note) notes.push(region.note);
  const incomeTax = baseIncomeTax + churchTax;

  const contributions = [...primarySocial];
  if (spouseSocial.length) {
    contributions.push({ name: "Spouse social contributions", amount: sum(spouseSocial) });
  }

  const grossTotal =
    input.grossAnnual + (input.maritalStatus === "married" ? input.spouseGrossAnnual : 0);
  const net = grossTotal - incomeTax - sum(contributions);

  const employerCost =
    input.employmentType === "employee"
      ? grossTotal +
        (Math.min(input.grossAnnual, p.social.pensionCeiling) +
          (input.maritalStatus === "married"
            ? Math.min(input.spouseGrossAnnual, p.social.pensionCeiling)
            : 0)) *
          p.employerSocialRate
      : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    {
      label:
        input.maritalStatus === "married"
          ? "Joint taxable income (split between spouses)"
          : "Taxable income",
      amount: taxableTotal,
    },
    { label: "Income tax", amount: baseIncomeTax, kind: "deduction" as const },
    ...(churchTax > 0
      ? [
          {
            label: `Church tax (${((region?.churchTaxRate ?? 0) * 100).toFixed(0)}% of income tax)`,
            amount: churchTax,
            kind: "deduction" as const,
          },
        ]
      : []),
    { label: "Net income", amount: net },
  ];

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employerCost,
    notes,
    steps,
  };
}

function deZoneRows(p: DEParams): BracketRow[] {
  let lower = 0;
  return p.zones.map((z) => {
    const range = z.upTo === null ? `above ${eur(lower)}` : `${eur(lower)} – ${eur(z.upTo)}`;
    let rate: string;
    if (z.type === "zero") {
      rate = "0%";
    } else if (z.type === "quad") {
      const at = (x: number) => (2 * z.a * ((x - z.x0) / 10000) + z.b) / 10000;
      rate = `${pc(at(lower))} → ${pc(at(z.upTo ?? lower))} (progressive)`;
    } else {
      rate = pc(z.rate);
    }
    lower = z.upTo ?? lower;
    return { range, rate };
  });
}

// the tariff this file reimplements, in the form the ministry publishes it:
// the PAP's own GFB, 932,30, 176,64, 2397, 1015,13, 10911,92 and 19246,67 are
// the constants of `params2025.zones`, and its BBGRV and BBGKVPV the two
// ceilings beside them. The January version is the operative one — the
// Steuerfortentwicklungsgesetz moved the 2025 tariff after the November PAP.
const SOURCE = {
  sourceName:
    "Bundesministerium der Finanzen — geänderter Programmablaufplan für die maschinelle Berechnung der Lohnsteuer 2025",
  sourceUrl:
    "https://www.bundesfinanzministerium.de/Content/DE/Downloads/Steuern/Steuerarten/Lohnsteuer/Programmablaufplan/2025-01-22-geaenderte-PAP-2025-anlage-1.pdf?__blob=publicationFile&v=2",
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "DE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (Steuerklasse I/IV)",
    params: params2025,
    ...SOURCE,
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Church tax charged only when a church-tax option is selected; solidarity surcharge not modeled (abolished for most incomes).",
      "Social contributions treated as fully deductible (approximation of Vorsorgeaufwendungen).",
      "Child allowance applied instead of Kindergeld comparison (Günstigerprüfung not modeled); a single filer takes half of it, the other parent's share being transferable but not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "DE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Freiberufler (liberal profession)",
    params: params2025,
    sourceName: "Bundesministerium für Gesundheit (Beitragssätze) / §32a EStG",
    sourceUrl: "https://www.bundesgesundheitsministerium.de/beitraege",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "No mandatory pension or unemployment insurance; voluntary statutory health and care insurance is modeled at the full rate, both halves of which the member pays alone.",
      "Health insurance at the general 14.6% plus the year's statutory average Zusatzbeitrag; a member's own fund may charge more or less.",
      "Contributions charged on income up to the assessment ceiling; the minimum assessment base for voluntary members is not modeled.",
      "No trade tax (Gewerbesteuer) — assumes liberal profession, not trade business.",
      "Care insurance at the with-children rate; the childless surcharge (Kinderlosenzuschlag) is not modeled.",
    ],
    status: "verified",
    verifiedAt: "2026-08-19",
  },
];

/**
 * §32a's zone formula is `(a·y + b)·y + c` on ten-thousandths of income above
 * `x0`, so `a`, `b` and `c` are coefficients rather than money — but they are
 * unbounded and non-negative, which is what `amount` means to the gate. `c` is
 * the reason this country declares at all: it is zero in the first quadratic
 * zone and €1,015.13 in the second, and a gate reading kind off the value calls
 * the same parameter a rate in one band and an amount in the next.
 */
const paramKinds: ParamKinds = {
  "zones[].upTo": "amount",
  "zones[].a": "amount",
  "zones[].b": "amount",
  "zones[].c": "amount",
  "zones[].x0": "amount",
  "zones[].rate": "rate",
  "zones[].minus": "amount",
  employeeAllowance: "amount",
  childAllowancePerChild: "amount",
  "social.pensionRate": "rate",
  "social.pensionCeiling": "amount",
  "social.unemploymentRate": "rate",
  "social.healthRate": "rate",
  "social.healthCeiling": "amount",
  "social.careRate": "rate",
  employerSocialRate: "rate",
  "selfEmployed.healthCareRate": "rate",
  "selfEmployed.healthCeiling": "amount",
  "regions[].churchTaxRate": "rate",
};

export const DE: CountryModule = {
  country: { code: "DE", name: "Germany", currency: "EUR", flag: "🇩🇪", active: true },
  calculator: calcDE,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": params2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://www.recht.bund.de/bgbl/1/2024/386/regelungstext.pdf",
          name: "Gesetz zur steuerlichen Freistellung des Existenzminimums 2024, BGBl. 2024 I Nr. 386",
        },
        self_employed: {
          url: "https://www.gesetze-im-internet.de/svbezgrv_2024/",
          name: "Sozialversicherungsrechengrößen-Verordnung 2024 / §241, §242a SGB V",
        },
      },
      notes: {
        "": [
          "The 2024 tariff is the one legislated in December 2024 with effect from 1 January: a Grundfreibetrag of €11,784 rather than the €11,604 the year began with, and a Kinderfreibetrag of €3,306 a parent rather than €3,192.",
          "The average Zusatzbeitrag was 1.7% in 2024 against 2.5% now, and long-term care insurance stood at 3.4% rather than 3.6% — which is the whole of the difference between the two years' contribution rates.",
        ],
      },
    }),
  ],
  paramKinds,
  content: {
    regionLabel: "Church tax",
    mechanism: {
      employee: [
        "Income tax follows the official §32a EStG formula: a tax-free basic allowance, two progressive zones where the marginal rate climbs smoothly from 14% to 42%, then flat 42% and 45% zones.",
        "Married couples are taxed with Ehegattensplitting: joint income is halved, taxed, and the tax doubled — a large saving when one spouse earns much more than the other.",
        "Children reduce taxable income through the child allowance (Kinderfreibetrag); social contributions (pension, health, care, unemployment) are capped by assessment ceilings.",
      ],
      self_employed: [
        "The self-employed pay the same §32a income tax formula but no mandatory pension or unemployment insurance — only health and long-term care insurance, self-paid at the full rate.",
        "Ehegattensplitting and the child allowance apply exactly as for employees.",
      ],
    },
    bracketTable: (params) => ({
      title: "Tax zones (§32a EStG)",
      rows: deZoneRows(params as DEParams),
      note: "Marginal rates; the formula applies them smoothly, not in steps.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as DEParams;
      const church = selectRegion(p.regions ?? [], regionCode);
      const rows = [
        { label: "Child allowance (per child)", value: eur(p.childAllowancePerChild) },
      ];
      if (church && church.churchTaxRate > 0) {
        rows.push({
          label: "Church tax",
          value: `${pc(church.churchTaxRate)} of assessed income tax`,
        });
      }
      if (et === "employee") {
        rows.unshift({ label: "Employee lump-sum allowance", value: eur(p.employeeAllowance) });
        rows.push(
          {
            label: "Pension insurance",
            value: `${pc(p.social.pensionRate)} up to ${eur(p.social.pensionCeiling)}`,
          },
          { label: "Unemployment insurance", value: pc(p.social.unemploymentRate) },
          {
            label: "Health insurance",
            value: `${pc(p.social.healthRate)} up to ${eur(p.social.healthCeiling)}`,
          },
          { label: "Long-term care insurance", value: pc(p.social.careRate) },
          { label: "Employer social rate", value: pc(p.employerSocialRate) },
        );
      } else {
        rows.push({
          label: "Health + care insurance (self-paid)",
          value: `${pc(p.selfEmployed.healthCareRate)} up to ${eur(p.selfEmployed.healthCeiling)}`,
        });
      }
      return rows;
    },
  },
};
