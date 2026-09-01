import { progressiveTax, rateAt } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Austria — progressive scale, with the 13th/14th salary on a scale of its own
// ---------------------------------------------------------------------------

/**
 * The Zuschlag zum Verkehrsabsetzbetrag: a flat supplement to the traffic
 * credit for a low income, withdrawn evenly over a band rather than at a cliff.
 */
export interface ATTrafficSupplement {
  amount: number;
  /** paid in full up to this income */
  upTo: number;
  /** and gone at this one */
  goneAt: number;
}

/**
 * What an Austrian employer pays on top of a salary. Only the social share
 * stops at the contribution ceiling; the four levies beside it are charged on
 * the whole of the pay, which is why a single combined rate overstates the cost
 * of a senior hire and understates nothing.
 */
export interface ATEmployerCost {
  /** Dienstgeberanteil, on the same capped bases as the employee's share */
  socialRate: number;
  /** and on the special payments, which carry no Wohnbauförderungsbeitrag */
  socialRateSpecial: number;
  /** Mitarbeitervorsorge (BMSVG) */
  provisionRate: number;
  /** Dienstgeberbeitrag zum Familienlastenausgleichsfonds */
  familyFundRate: number;
  /** Zuschlag zum Dienstgeberbeitrag, set by each Landeskammer */
  chamberRate: number;
  /** Kommunalsteuer */
  municipalRate: number;
}

export interface ATParams {
  brackets: Bracket[];
  /** the employee's share on ordinary pay, before the unemployment part */
  socialRate: number;
  /**
   * The employee's share on the 13th and 14th salaries, which is a point lower:
   * neither the Wohnbauförderungsbeitrag nor the Arbeiterkammerumlage is
   * charged on a special payment.
   */
  socialRateSpecial: number;
  /**
   * The unemployment share the employee pays on top of both, which §2a AMPFG
   * grades by monthly pay. A step and not a taper: the band a month falls in
   * sets one rate for the whole of it.
   */
  unemploymentBands: Bracket[];
  /** annual ceiling on regular pay (12 × the monthly maximum base) */
  socialCeilingRegular: number;
  /** annual ceiling on the two special payments */
  socialCeilingSpecial: number;
  /** share of annual gross paid as the 13th and 14th salaries */
  specialPaymentShare: number;
  /**
   * §67(1)'s own scale on the 13th and 14th salaries, cumulative like any other
   * bracket table: the first €620 free, then 6%, then 27%, then 35.75%. The
   * flat 6% everyone quotes is only its second band.
   */
  specialPaymentBrackets: Bracket[];
  /** above this the fixed rates stop and §67(2) sends the rest to the tariff */
  specialPaymentCeiling: number;
  /**
   * §67(1)'s Freigrenze: where the Jahressechstel is no more than this, the
   * special payments are not taxed at all. A cliff and not an allowance — a
   * euro over it and the whole of them is back on the scale.
   */
  specialPaymentExemptUpTo: number;
  /** §16(3) Werbungskostenpauschbetrag, granted without any proof of expense */
  employeeAllowance: number;
  trafficCredit: number;
  trafficSupplement: ATTrafficSupplement;
  familyBonusPerChild: number;
  employer: ATEmployerCost;
  selfEmployed: {
    socialRate: number;
    ceilingAnnual: number;
    profitAllowanceRate: number;
    profitAllowanceCap: number;
  };
}

function atTrafficSupplement(s: ATTrafficSupplement, income: number): number {
  if (income <= s.upTo) return s.amount;
  if (income >= s.goneAt) return 0;
  return (s.amount * (s.goneAt - income)) / (s.goneAt - s.upTo);
}

/** the levies charged on the whole of the pay, with no ceiling between them */
const atUncappedEmployerRate = (e: ATEmployerCost) =>
  e.provisionRate + e.familyFundRate + e.chamberRate + e.municipalRate;

function assessAT(p: ATParams, { gross, employmentType, children }: PersonContext) {
  if (gross <= 0) {
    return { social: 0, taxable: 0, tax: 0, specialTax: 0, credits: 0, employerCost: 0 };
  }

  if (employmentType === "self_employed") {
    const social = Math.min(gross, p.selfEmployed.ceilingAnnual) * p.selfEmployed.socialRate;
    const allowance = Math.min(
      (gross - social) * p.selfEmployed.profitAllowanceRate,
      p.selfEmployed.profitAllowanceCap,
    );
    const taxable = Math.max(0, gross - social - allowance);
    const bonus = children * p.familyBonusPerChild;
    const before = progressiveTax(p.brackets, taxable);
    const credits = Math.min(before, bonus);
    return {
      social,
      taxable,
      tax: Math.max(0, before - credits),
      specialTax: 0,
      credits,
      employerCost: 0,
    };
  }

  const special = gross * p.specialPaymentShare;
  const regular = gross - special;
  const unemployment = rateAt(p.unemploymentBands, regular / 12);
  const socialSpecial =
    Math.min(special, p.socialCeilingSpecial) * (p.socialRateSpecial + unemployment);
  const social =
    Math.min(regular, p.socialCeilingRegular) * (p.socialRate + unemployment) + socialSpecial;

  // A small enough Jahressechstel is the end of it: the special payments are
  // not taxed at all, at the fixed rates or anywhere else. Otherwise they meet
  // those rates up to §67(2)'s ceiling, and what is over the ceiling is taxed
  // as ordinary income, so it joins the base the tariff and the credits are
  // worked out on.
  const exempt = regular / 6 <= p.specialPaymentExemptUpTo;
  const specialAfterSocial = Math.max(0, special - socialSpecial);
  const specialFixed = exempt ? 0 : Math.min(specialAfterSocial, p.specialPaymentCeiling);
  const specialOverTheCeiling = exempt ? 0 : specialAfterSocial - specialFixed;
  const taxable = Math.max(
    0,
    regular - (social - socialSpecial) - p.employeeAllowance + specialOverTheCeiling,
  );
  const before = progressiveTax(p.brackets, taxable);
  const credits = Math.min(
    before,
    p.trafficCredit +
      atTrafficSupplement(p.trafficSupplement, taxable) +
      children * p.familyBonusPerChild,
  );
  const specialTax = progressiveTax(p.specialPaymentBrackets, specialFixed);
  const employerCost =
    Math.min(regular, p.socialCeilingRegular) * p.employer.socialRate +
    Math.min(special, p.socialCeilingSpecial) * p.employer.socialRateSpecial +
    gross * atUncappedEmployerRate(p.employer);
  return {
    social,
    taxable,
    tax: Math.max(0, before - credits),
    specialTax,
    credits,
    employerCost,
  };
}

// assessed individually; the family bonus is claimed once per child
const calcAT = perPerson({
  assess: assessAT,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    return {
      incomeTax: total((x) => x.tax) + total((x) => x.specialTax),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "Sozialversicherung (employee)"
              : "GSVG (self-employed)",
          amount: social,
        },
      ],
      employerCost: grossTotal + total((x) => x.employerCost),
      steps: [
        { label: "Social contributions", amount: social, kind: "deduction" },
        { label: "Taxable ordinary income", amount: total((x) => x.taxable) },
        { label: "Tax on ordinary income", amount: total((x) => x.tax) },
        { label: "Tax on the 13th/14th salary", amount: total((x) => x.specialTax) },
      ],
    };
  },
});

const atParams: ATParams = {
  brackets: [
    { upTo: 13308, rate: 0 },
    { upTo: 21617, rate: 0.2 },
    { upTo: 35836, rate: 0.3 },
    { upTo: 69166, rate: 0.4 },
    { upTo: 103072, rate: 0.48 },
    { upTo: 1000000, rate: 0.5 },
    { upTo: null, rate: 0.55 },
  ],
  // health 3.87, pension 10.25, Arbeiterkammer 0.50, Wohnbau 0.50 — the
  // unemployment share on top of these is the graded one
  socialRate: 0.1512,
  socialRateSpecial: 0.1412,
  unemploymentBands: [
    { upTo: 2074, rate: 0 },
    { upTo: 2262, rate: 0.01 },
    { upTo: 2451, rate: 0.02 },
    { upTo: null, rate: 0.0295 },
  ],
  socialCeilingRegular: 77400,
  socialCeilingSpecial: 12900,
  specialPaymentShare: 2 / 14,
  specialPaymentBrackets: [
    { upTo: 620, rate: 0 },
    { upTo: 25000, rate: 0.06 },
    { upTo: 50000, rate: 0.27 },
    { upTo: 83333, rate: 0.3575 },
  ],
  specialPaymentCeiling: 83333,
  specialPaymentExemptUpTo: 2570,
  employeeAllowance: 132,
  trafficCredit: 487,
  trafficSupplement: { amount: 790, upTo: 19424, goneAt: 29743 },
  // 12 × the €166.68 a month §33(3a) Z 1 lit. a publishes for a child under 18
  familyBonusPerChild: 2000.16,
  employer: {
    socialRate: 0.2098,
    socialRateSpecial: 0.2048,
    provisionRate: 0.0153,
    familyFundRate: 0.037,
    // Vienna's; each Landeskammer sets its own, from 0.33% to 0.40%
    chamberRate: 0.0036,
    municipalRate: 0.03,
  },
  selfEmployed: {
    socialRate: 0.2683,
    ceilingAnnual: 90300,
    profitAllowanceRate: 0.15,
    profitAllowanceCap: 4950,
  },
};

// §33(1) EStG as it read for 2024, before the 2025 indexation of every band.
// What did not move is every contribution rate but the graded unemployment
// bands: the Angestellte table for 2024 already reads 15.12% on the employee
// and 20.98% on the employer, so both years carry the same figures for once —
// 2024's Unfallversicherung at 1.10% and IESG-Zuschlag at 0.10% come to the
// same total as the current year's pair the other way round. What 2024 held
// differently is the two ceilings and the bands beneath them.
const atParams2024: ATParams = {
  ...atParams,
  brackets: [
    { upTo: 12816, rate: 0 },
    { upTo: 20818, rate: 0.2 },
    { upTo: 34513, rate: 0.3 },
    { upTo: 66612, rate: 0.4 },
    { upTo: 99266, rate: 0.48 },
    { upTo: 1000000, rate: 0.5 },
    { upTo: null, rate: 0.55 },
  ],
  unemploymentBands: [
    { upTo: 1951, rate: 0 },
    { upTo: 2128, rate: 0.01 },
    { upTo: 2306, rate: 0.02 },
    { upTo: null, rate: 0.0295 },
  ],
  // 12 × the €6,060 monthly ASVG maximum base, and 2 × it for the special payments
  socialCeilingRegular: 72720,
  socialCeilingSpecial: 12120,
  specialPaymentExemptUpTo: 2447,
  trafficCredit: 463,
  trafficSupplement: { amount: 752, upTo: 18499, goneAt: 28326 },
  // 12 × the €7,070 monthly GSVG maximum base
  selfEmployed: { ...atParams.selfEmployed, ceilingAnnual: 84840 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "AT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Angestellte (Einkommensteuer)",
    params: atParams,
    sourceName: "Bundesministerium für Finanzen — Brutto-Netto-Rechner",
    sourceUrl: "https://www.bmf.gv.at/brutto-netto-rechner",
    status: "verified",
    verifiedAt: "2026-08-20",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Annual gross is assumed to be paid in 14 instalments: two of them are the 13th and 14th salaries, taxed on §67(1)'s own scale — free to €620, then 6%, 27% and 35.75%.",
      "Paid that way the special payments exactly fill the Jahressechstel, so none of them falls out of the fixed rates for exceeding it.",
      "Verkehrsabsetzbetrag with its low-income Zuschlag, and Familienbonus Plus, are applied; the increased Verkehrsabsetzbetrag for Pendler, the Alleinverdiener/Alleinerzieherabsetzbetrag and the SV-Rückerstattung are not.",
      "The €132 Werbungskostenpauschbetrag is deducted; expenses above it, and the Sonderausgaben, are not.",
      "Social insurance capped at the monthly maximum base, applied separately to regular and special payments.",
      "The employee share is 18.07% on ordinary pay and 17.07% on the special payments, which carry no Wohnbauförderungsbeitrag or Arbeiterkammerumlage — less the unemployment reduction §2a AMPFG grants below €2,451 a month, which the band of the ordinary monthly pay decides for both.",
      "Assessment is individual; Austria has no joint taxation.",
      "Employer cost is the Dienstgeberanteil up to the contribution ceiling plus Mitarbeitervorsorge, Dienstgeberbeitrag, Zuschlag and Kommunalsteuer on the whole of the pay; the Zuschlag is Vienna's rate, and the other Landeskammern charge between 0.33% and 0.40%.",
    ],
  },
  {
    countryCode: "AT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selbständige (GSVG)",
    params: atParams,
    sourceName: "GSVG und BMSVG (SVS) / §10 EStG 1988",
    sourceUrl: "https://ris.bka.gv.at/eli/bgbl/1978/560/P27/NOR40218736",
    status: "verified",
    verifiedAt: "2026-08-20",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "GSVG contributions at the standard combined rate — 18.5% pension, 6.8% health, 1.53% Selbständigenvorsorge — up to the annual maximum base.",
      "The fixed monthly accident-insurance contribution and the minimum contribution base are not modeled; no SVS table stating either could be reached.",
      "Basic Gewinnfreibetrag applied at 15% up to its cap; the investment-linked part is not modeled.",
      "No 13th/14th salary treatment — the 6% rate applies to employment income only.",
    ],
  },
];

export const AT: CountryModule = {
  country: { code: "AT", name: "Austria", currency: "EUR", flag: "🇦🇹", active: true },
  calculator: calcAT,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": atParams2024 }, {
      verifiedAt: "2026-08-31",
      // the BMF's calculator answers for the current year only; the Steuerbuch
      // it publishes alongside is the book for the 2024 assessment, and holds
      // every income-tax figure this rule carries
      sourceUrl: {
        employee:
          "https://www.bmf.gv.at/dam/jcr:060eafef-ba40-43e1-bce2-ac046673681c/250506_Steuerbuch2025_DE_BF.pdf",
        self_employed: "https://www.sozialversicherung.at/cdscontent/load?contentid=10008.797716",
      },
      sourceName: {
        employee: "Bundesministerium für Finanzen — Das Steuerbuch 2025, Veranlagung 2024",
        self_employed:
          "Dachverband der Sozialversicherungsträger — Beitragsrechtliche Werte 2024 / §10 EStG 1988",
      },
      notes: {
        "": [
          "The 2024 Freigrenze of €2,447 was legislated in March 2024 with effect from the start of it, so it is the figure the whole year is assessed on.",
          "The employee's and employer's contribution rates are the same in both years; what 2024 held differently is the two ceilings, €6,060 a month under the ASVG and €7,070 under the GSVG, and the graded unemployment bands beneath them.",
        ],
      },
    }),
  ],
  content: {
    // the Freigrenze and the Zuschlag's three figures were indexed between the
    // years, so the prose quotes them from the year's own parameters
    mechanism: (params, et) => {
      const p = params as ATParams;
      if (et === "self_employed")
        return [
          "The same scale applies to profit after GSVG contributions, with the basic Gewinnfreibetrag exempting 15% of profit up to its cap.",
          "There is no 13th/14th salary and so no 6% rate — the concession belongs to employment income.",
        ];
      return [
        "The employee's own contributions run to 18.07% of ordinary pay, but the unemployment share inside that is waived on low monthly pay and phased back in over two bands above it, so a modest salary keeps up to 2.95% more of itself than the headline rate suggests.",
        "Seven brackets take the marginal rate from 0% to 55%, applied to income after social insurance — but only to the twelve ordinary monthly salaries.",
        "The 13th and 14th salaries (Urlaubs- and Weihnachtsgeld) are taxed at just 6% within the Jahressechstel, which is why an Austrian net is noticeably higher than the scale alone implies — though that 6% is only the second band of §67(1), and a large enough 13th salary meets 27% and then 35.75%.",
        "The Verkehrsabsetzbetrag and the Familienbonus Plus are credits deducted from the tax itself, so each child is worth up to €2,000 off the bill.",
        `Where the Jahressechstel is ${eur(p.specialPaymentExemptUpTo)} or less the 13th and 14th salaries are not taxed at all — a Freigrenze, so a euro over it puts the whole of them back on the scale.`,
        `Below ${eur(p.trafficSupplement.goneAt)} of assessed income the traffic credit carries a Zuschlag of up to ${eur(p.trafficSupplement.amount)}, which is withdrawn evenly from ${eur(p.trafficSupplement.upTo)} upwards rather than stopping at a cliff.`,
        "Assessment is individual — Austria has no joint taxation for couples.",
      ];
    },
    bracketTable: (params) => ({
      title: "Einkommensteuer brackets",
      rows: bracketRows((params as ATParams).brackets, eur),
      note: "Applied to ordinary income; the 13th/14th salary is taxed separately on §67(1)'s scale.",
    }),
    parameters: (params, et) => {
      const p = params as ATParams;
      const fullUnemployment = p.unemploymentBands[p.unemploymentBands.length - 1].rate;
      if (et === "self_employed") {
        return [
          { label: "GSVG contributions", value: `${pc(p.selfEmployed.socialRate, 2)} up to ${eur(p.selfEmployed.ceilingAnnual)}` },
          { label: "Gewinnfreibetrag", value: `${pc(p.selfEmployed.profitAllowanceRate)} of profit, max ${eur(p.selfEmployed.profitAllowanceCap)}` },
          { label: "Familienbonus Plus (per child)", value: eur(p.familyBonusPerChild) },
        ];
      }
      return [
        {
          label: "Social insurance (employee)",
          value: `${pc(p.socialRate + fullUnemployment, 2)}, ${pc(p.socialRateSpecial + fullUnemployment, 2)} on the 13th/14th salary`,
        },
        {
          label: "Unemployment share by monthly pay",
          value: p.unemploymentBands
            .map((b) => `${pc(b.rate, 2)}${b.upTo === null ? "" : ` to ${eur(b.upTo)}`}`)
            .join(", "),
        },
        { label: "Contribution ceiling (ordinary pay)", value: eur(p.socialCeilingRegular) },
        {
          label: "13th/14th salary free below",
          value: `${eur(p.specialPaymentExemptUpTo)} of Jahressechstel`,
        },
        {
          label: "13th/14th salary scale",
          value: p.specialPaymentBrackets
            .map((b) => `${pc(b.rate, 2)} to ${b.upTo === null ? "—" : eur(b.upTo)}`)
            .join(", "),
        },
        { label: "Werbungskostenpauschbetrag", value: eur(p.employeeAllowance) },
        { label: "Verkehrsabsetzbetrag", value: eur(p.trafficCredit) },
        {
          label: "Zuschlag zum Verkehrsabsetzbetrag",
          value: `${eur(p.trafficSupplement.amount)} up to ${eur(p.trafficSupplement.upTo)}, gone at ${eur(p.trafficSupplement.goneAt)}`,
        },
        { label: "Familienbonus Plus (per child)", value: eur(p.familyBonusPerChild) },
        {
          label: "Employer cost on top",
          value: `${pc(p.employer.socialRate, 2)} up to the ceiling, plus ${pc(atUncappedEmployerRate(p.employer), 2)} on the whole of the pay`,
        },
      ];
    },
  },
};
