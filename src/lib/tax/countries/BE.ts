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
import { municipalNote } from "./common";
import { bracketRows, eur, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Belgium — steep brackets, a marital quotient, and a municipal surcharge
// ---------------------------------------------------------------------------

export interface BERegion extends RegionOption {
  /** additional municipal tax as a share of the assessed income tax */
  municipalRate: number;
}

export interface BEParams {
  brackets: Bracket[];
  taxFreeAllowance: number;
  /** extra tax-free allowance for the first, second, third… child */
  childAllowance: number[];
  /** art. 133, 1°: and again, once, for a parent taxed on their own */
  loneParentAllowance: number;
  /** art. 134 §3: what a child's share of an unusable allowance comes back as */
  childTaxCredit: number;
  socialRate: number;
  professionalExpenses: { rate: number; cap: number };
  maritalQuotient: { rate: number; cap: number };
  employerRate: number;
  selfEmployed: {
    socialRate: number;
    /** and a lower rate on the income between the two ceilings */
    upperRate: number;
    rateThreshold: number;
    ceilingAnnual: number;
    /** a base under this is lifted to it, however small the income */
    minimumBase: number;
  };
  regions: BERegion[];
}

const beChildAllowance = (steps: number[], children: number) =>
  children <= 0 ? 0 : steps[Math.min(children - 1, steps.length - 1)];

function calcBE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as BEParams;
  const region = selectRegion((p.regions ?? []) as BERegion[], input.region);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";
  const employee = input.employmentType === "employee";
  const spouse = married ? input.spouseGrossAnnual : 0;
  const grossTotal = input.grossAnnual + spouse;

  const socialOf = (gross: number) => {
    if (gross <= 0) return 0;
    if (employee) return gross * p.socialRate;
    // The independent's contribution is two rates and a floor, not one rate to
    // a ceiling: 20.5% to the first threshold, 14.16% between the two, and
    // nothing at all above — charged on a base lifted to the minimum.
    const se = p.selfEmployed;
    const base = Math.max(gross, se.minimumBase);
    return (
      Math.min(base, se.rateThreshold) * se.socialRate +
      Math.max(0, Math.min(base, se.ceilingAnnual) - se.rateThreshold) * se.upperRate
    );
  };
  const netTaxableOf = (gross: number) => {
    if (gross <= 0) return 0;
    const social = socialOf(gross);
    const expenses = Math.min((gross - social) * p.professionalExpenses.rate, p.professionalExpenses.cap);
    return Math.max(0, gross - social - expenses);
  };

  let bases = [netTaxableOf(input.grossAnnual), ...(married ? [netTaxableOf(spouse)] : [])];
  if (married) {
    // quotient conjugal: part of the higher income is taxed in the other's hands
    const [high, low] = [...bases].sort((a, b) => b - a);
    const transfer = Math.min(high * p.maritalQuotient.rate, p.maritalQuotient.cap) - low;
    if (transfer > 0) bases = [high - transfer, low + transfer];
  }

  // art. 134 §3: the tax-free sum is charged against the brackets from the
  // bottom up, so a large one is relieved partly at the second rate and not
  // wholly at the first. Below €16,320 the two readings agree, which is why a
  // family is where they part.
  const relief = (amount: number) => progressiveTax(p.brackets, amount);
  const childPart = beChildAllowance(p.childAllowance, input.children);
  // art. 134 §2: the supplements sit on one taxpayer — by priority the one with
  // the higher income — and not on each of them.
  const supplements = childPart + (!married && input.children > 0 ? p.loneParentAllowance : 0);
  const claimant = bases.indexOf(Math.max(...bases));

  let beforeSurcharge = 0;
  let refunded = 0;
  bases.forEach((base, i) => {
    const allowance = p.taxFreeAllowance + (i === claimant ? supplements : 0);
    const assessed = progressiveTax(p.brackets, base);
    const full = relief(allowance);
    const granted = Math.min(assessed, full);
    beforeSurcharge += assessed - granted;
    if (i === claimant && childPart > 0) {
      // whatever the tax was too small to absorb comes back as cash, but only
      // the slice of it the children put there, and only up to the cap
      const childShare = full - relief(allowance - childPart);
      refunded = Math.max(
        0,
        Math.min(full - granted, childShare, p.childTaxCredit * input.children),
      );
    }
  });

  const municipal = beforeSurcharge * (region?.municipalRate ?? 0);
  const incomeTax = beforeSurcharge + municipal - refunded;

  const social = socialOf(input.grossAnnual) + (married ? socialOf(spouse) : 0);
  const contributions = [
    { name: employee ? "Social security (employee)" : "Social contributions (INASTI)", amount: social },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employee ? grossTotal * (1 + p.employerRate) : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: social, kind: "deduction" as const },
      { label: "Taxable income after professional expenses", amount: bases.reduce((a, b) => a + b, 0) },
      { label: "Tax before the municipal surcharge", amount: beforeSurcharge },
      { label: "Municipal surcharge", amount: municipal },
      ...(refunded > 0 ? [{ label: "Refundable credit for children", amount: -refunded }] : []),
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const beRegions: BERegion[] = [
  {
    code: "AVG",
    name: "National average (7.5%)",
    default: true,
    municipalRate: 0.075,
  },
  {
    code: "BRU",
    name: "Brussels (6%)",
    municipalRate: 0.06,
    note: municipalNote("the City of Brussels", "Additional municipal tax"),
  },
  {
    code: "ANT",
    name: "Antwerp (7%)",
    municipalRate: 0.07,
    note: municipalNote("the city of Antwerp", "Additional municipal tax"),
  },
];

// Income year 2025, which Belgium assesses as aanslagjaar 2026: every figure
// below is that assessment year's indexed amount.
const beParams: BEParams = {
  brackets: [
    { upTo: 16320, rate: 0.25 },
    { upTo: 28800, rate: 0.4 },
    { upTo: 49840, rate: 0.45 },
    { upTo: null, rate: 0.5 },
  ],
  taxFreeAllowance: 10910,
  childAllowance: [1980, 5110, 11440, 18510],
  loneParentAllowance: 1980,
  // frozen at the aanslagjaar 2025 figure rather than indexed to 570
  childTaxCredit: 550,
  socialRate: 0.1307,
  professionalExpenses: { rate: 0.3, cap: 5930 },
  maritalQuotient: { rate: 0.3, cap: 13460 },
  employerRate: 0.25,
  selfEmployed: {
    socialRate: 0.205,
    upperRate: 0.1416,
    rateThreshold: 73447.52,
    ceilingAnnual: 108238.4,
    minimumBase: 17008.88,
  },
  regions: beRegions,
};

// And income year 2024, assessed as aanslagjaar 2025. The refundable child
// credit is not among the differences: art. 134 §3's €550 is the figure of both
// assessment years, frozen rather than indexed, which is why the current year's
// carries through unchanged.
const beParams2024: BEParams = {
  ...beParams,
  brackets: [
    { upTo: 15820, rate: 0.25 },
    { upTo: 27920, rate: 0.4 },
    { upTo: 48320, rate: 0.45 },
    { upTo: null, rate: 0.5 },
  ],
  taxFreeAllowance: 10570,
  childAllowance: [1920, 4950, 11090, 17940],
  loneParentAllowance: 1920,
  professionalExpenses: { rate: 0.3, cap: 5750 },
  maritalQuotient: { rate: 0.3, cap: 13050 },
  selfEmployed: {
    socialRate: 0.205,
    upperRate: 0.1416,
    rateThreshold: 72810.95,
    ceilingAnnual: 107300.3,
    minimumBase: 16861.46,
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "BE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Werknemer / travailleur salarié",
    params: beParams,
    sourceName: "FOD Financiën — belastingtarieven en belastingvrije som, inkomstenjaar 2025 (aanslagjaar 2026)",
    sourceUrl:
      "https://fin.belgium.be/nl/particulieren/belastingaangifte/tarieven-belastbaar-inkomen/tarieven",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Every indexed amount is that of the assessment year for the income the rule is labelled with — aanslagjaar 2026 for income earned in 2025, aanslagjaar 2025 for 2024.",
      "Lump-sum professional expenses at 30% up to the statutory cap; actual expenses are not modeled.",
      "The marital quotient transfers up to 30% of the higher income to a lower-earning spouse, capped.",
      "The tax-free sum is charged against the brackets from the bottom, so a large one is relieved partly at the second rate rather than wholly at the first.",
      "Child supplements are granted once, to the spouse with the higher income, and the part the tax cannot absorb is refunded up to the per-child cap.",
      "A parent taxed alone is assumed to qualify for the supplement art. 133 gives them; co-parenting, which splits the supplements, is not modeled.",
      "Municipal surcharge defaults to the national average; picking a municipality applies its own rate.",
      "The special social security contribution and the werkbonus are not modeled.",
      "Employer contributions are the basic 25% rate; the smaller sector and fund charges levied on top of it are not modeled, so employer cost is understated.",
    ],
  },
  {
    countryCode: "BE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Zelfstandige / indépendant",
    params: beParams,
    sourceName: "FOD Financiën / RSVZ — bijdragennota 2025",
    sourceUrl: "https://www.rsvz.be/nl/publicaties/sociale-bijdragen",
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Income entered is net professional income, on which the contribution is charged: 20.5% to the first threshold, 14.16% to the ceiling, nothing above it, and never on a base below the statutory minimum.",
      "The social insurance fund's management fee, which is charged on top of the contribution, is not modeled.",
      "The lump-sum professional expenses are those of an independent with winst, the same 30% an employee gets; a liberal profession's baten follow a smaller sliding scale, and most independents deduct real costs instead.",
    ],
  },
];

export const BE: CountryModule = {
  country: { code: "BE", name: "Belgium", currency: "EUR", flag: "🇧🇪", active: true },
  calculator: calcBE,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": beParams2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
          name: "Belgisch Staatsblad — bericht automatische indexering inzake inkomstenbelastingen, aanslagjaar 2025",
        },
        // The same page as the current year's, because RSVZ keeps one and
        // revises it — but not the same name: "bijdragennota 2025" is a
        // document about the other year, and inheriting it left a 2024 rule
        // citing one. What the page is called is all either year can claim.
        self_employed: {
          url: "https://www.rsvz.be/nl/publicaties/sociale-bijdragen",
          name: "RSVZ — bedragen van de sociale bijdragen voor zelfstandigen",
        },
      },
      notes: {
        "": [
          "Municipal surcharges are carried over from the current year rather than transcribed for 2024; the rate a municipality sets moves rarely and independently of the federal scale.",
          "The RSVZ publishes only the running year's contribution table, so the 2024 thresholds are named here: 20.5% to €72,810.95, 14.16% to €107,300.30, and never on a base below €16,861.46.",
        ],
      },
    }),
  ],
  content: {
    regionLabel: "Municipal surcharge",
    mechanism: {
      employee: [
        "Belgium reaches its top 50% rate at under €50,000, which is why it sits at the heavy end of almost every comparison.",
        "Before tax, 13.07% social security and a lump-sum professional expense deduction of 30% come off, and the tax-free sum is granted as a credit — charged against the brackets from the bottom, so a family's larger allowance reaches into the second rate.",
        "A single-earner couple benefits from the quotient conjugal: up to 30% of the earner's income is taxed in the other spouse's hands, capped.",
        "Children raise the tax-free sum for one parent, not both, and a parent taxed alone gets a supplement of their own. Where the tax is too small to use what the children added, the difference is paid out rather than lost.",
        "Every municipality adds a surcharge on top of the federal tax — typically 6–9%.",
      ],
      self_employed: [
        "The self-employed pay the same scale after their own contribution, which is 20.5% to the first threshold and 14.16% from there to the ceiling — and nothing at all above it, so the burden falls away as income rises.",
        "It has a floor under it too: below the minimum base the contribution is charged on that base rather than on what was earned.",
        "Real business expenses, which most independents deduct instead of the lump sum, are not modeled here.",
      ],
    },
    bracketTable: (params) => ({
      title: "Federal brackets",
      rows: bracketRows((params as BEParams).brackets, eur),
      note: "Before the municipal surcharge and the tax-free allowance.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as BEParams;
      const region = selectRegion((p.regions ?? []) as BERegion[], regionCode);
      return [
        { label: "Tax-free allowance", value: eur(p.taxFreeAllowance) },
        { label: "Child supplements (1st…4th+)", value: p.childAllowance.map(eur).join(" / ") },
        { label: "Parent taxed alone", value: eur(p.loneParentAllowance) },
        { label: "Refundable per child", value: eur(p.childTaxCredit) },
        {
          label: et === "employee" ? "Social security (employee)" : "Social contributions",
          value:
            et === "employee"
              ? pc(p.socialRate, 2)
              : `${pc(p.selfEmployed.socialRate, 1)} to ${eur(p.selfEmployed.rateThreshold)}, then ${pc(p.selfEmployed.upperRate, 2)} to ${eur(p.selfEmployed.ceilingAnnual)}`,
        },
        ...(et === "self_employed"
          ? [{ label: "Minimum contribution base", value: eur(p.selfEmployed.minimumBase) }]
          : []),
        {
          label: "Professional expenses",
          value: `${pc(p.professionalExpenses.rate)} up to ${eur(p.professionalExpenses.cap)}`,
        },
        {
          label: "Marital quotient",
          value: `${pc(p.maritalQuotient.rate)} up to ${eur(p.maritalQuotient.cap)}`,
        },
        ...(region ? [{ label: `Municipal surcharge (${region.name})`, value: pc(region.municipalRate) }] : []),
        ...(et === "employee" ? [{ label: "Employer contributions", value: `≈ ${pc(p.employerRate)}` }] : []),
      ];
    },
  },
};
