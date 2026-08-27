import { progressiveTax } from "../brackets";
import type {
  Bracket,
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { eur, pc } from "./format";
import { priorYear } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Ireland — rate bands and credits, with USC and PRSI alongside
// ---------------------------------------------------------------------------

export interface IEParams {
  standardRate: number;
  higherRate: number;
  band: { single: number; married: number; secondEarnerIncrease: number };
  credits: { personal: number; marriedPersonal: number; employee: number; earnedIncome: number };
  usc: Bracket[];
  uscExemption: number;
  prsiRate: number;
  employerPrsiRate: number;
}

function calcIE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as IEParams;
  const married = input.maritalStatus === "married";
  const employee = input.employmentType === "employee";
  const spouse = married ? input.spouseGrossAnnual : 0;
  const grossTotal = input.grossAnnual + spouse;

  // jointly assessed: one band for the couple, widened by the second earner's income
  const band = married
    ? p.band.married + Math.min(spouse, p.band.secondEarnerIncrease)
    : p.band.single;
  const beforeCredits =
    Math.min(grossTotal, band) * p.standardRate +
    Math.max(0, grossTotal - band) * p.higherRate;

  const earners = [input.grossAnnual, ...(married ? [spouse] : [])].filter((g) => g > 0);
  const perEarnerCredit = employee ? p.credits.employee : p.credits.earnedIncome;
  const credits =
    (married ? p.credits.marriedPersonal : p.credits.personal) +
    earners.length * perEarnerCredit;
  const incomeTax = Math.max(0, beforeCredits - credits);

  // USC and PRSI are individual, on each earner's own income
  const usc = earners.reduce(
    (a, g) => a + (g <= p.uscExemption ? 0 : progressiveTax(p.usc, g)),
    0,
  );
  const prsi = grossTotal * p.prsiRate;
  const contributions = [
    { name: "Universal Social Charge", amount: usc },
    { name: "PRSI", amount: prsi },
  ];
  const net = grossTotal - incomeTax - sum(contributions);

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employee ? grossTotal * (1 + p.employerPrsiRate) : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Standard rate band", amount: band },
      { label: "Tax before credits", amount: beforeCredits },
      { label: "Tax credits", amount: -credits || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "USC & PRSI", amount: sum(contributions), kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const ieParams: IEParams = {
  standardRate: 0.2,
  higherRate: 0.4,
  band: { single: 44000, married: 53000, secondEarnerIncrease: 35000 },
  credits: { personal: 2000, marriedPersonal: 4000, employee: 2000, earnedIncome: 2000 },
  usc: [
    { upTo: 12012, rate: 0.005 },
    { upTo: 27382, rate: 0.02 },
    { upTo: 70044, rate: 0.03 },
    { upTo: null, rate: 0.08 },
  ],
  uscExemption: 13000,
  prsiRate: 0.041,
  employerPrsiRate: 0.1115,
};

// 2024, before Budget 2025 widened the band and raised every credit by €125.
const ieParams2024: IEParams = {
  ...ieParams,
  band: { single: 42000, married: 51000, secondEarnerIncrease: 33000 },
  credits: { personal: 1875, marriedPersonal: 3750, employee: 1875, earnedIncome: 1875 },
  usc: [
    { upTo: 12012, rate: 0.005 },
    { upTo: 25760, rate: 0.02 },
    // the year the third band came down from 4.5% to 4%
    { upTo: 70044, rate: 0.04 },
    { upTo: null, rate: 0.08 },
  ],
  prsiRate: 0.04,
  employerPrsiRate: 0.1105,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "IE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "PAYE employee",
    params: ieParams,
    sourceName: "Revenue Commissioners",
    sourceUrl: "https://www.revenue.ie/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Joint assessment for married couples, with the standard rate band widened by the second earner's income up to the transferable limit.",
      "Personal and employee tax credits applied; no other credits (rent, medical, tuition) are modeled.",
      "USC charged on each earner's own income, with the low-income exemption; the reduced rate for medical-card holders is not modeled.",
      "Child Benefit is a payment outside the tax system and is not counted.",
    ],
  },
  {
    countryCode: "IE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Self-assessed (Schedule D)",
    params: ieParams,
    sourceName: "Revenue Commissioners",
    sourceUrl: "https://www.revenue.ie/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Earned Income Credit replaces the PAYE credit; the USC surcharge on non-PAYE income above €100,000 is not modeled.",
      "Business expenses and capital allowances are not deducted.",
    ],
  },
];

export const IE: CountryModule = {
  country: { code: "IE", name: "Ireland", currency: "EUR", flag: "🇮🇪", active: true },
  calculator: calcIE,
  rules: [
    ...rules2025,
    ...priorYear(
      rules2025,
      { "": ieParams2024 },
      {},
      {
        "": [
          "PRSI rose 0.1 points on 1 October 2024, for employee and employer alike; a rule that holds one rate for the year carries the one in force for the first nine months of it.",
        ],
      },
    ),
  ],
  content: {
    mechanism: {
      employee: [
        "Only two rates — 20% up to the standard rate band and 40% above — but the band, not the rate, is what decides your bill.",
        "Tax credits are subtracted from the tax itself: everyone gets the personal credit, and employees get the PAYE credit on top, which together exempt roughly the first €18,000.",
        "A married couple is assessed jointly and gets a wider band, widened further by the second earner's income up to a transferable limit — one-earner couples gain the most.",
        "Two separate charges sit beside income tax: the USC on almost all income, and PRSI at a flat rate.",
      ],
      self_employed: [
        "The self-assessed pay the same rates and the same USC and PRSI, but the PAYE credit is replaced by the Earned Income Credit.",
        "The 3% USC surcharge on non-PAYE income above €100,000 is not modeled here.",
      ],
    },
    bracketTable: (params) => {
      const p = params as IEParams;
      return {
        title: "Rate bands",
        rows: [
          { range: `up to the standard rate band (${eur(p.band.single)} single)`, rate: pc(p.standardRate) },
          { range: "above the band", rate: pc(p.higherRate) },
        ],
        note: "A married couple's band is wider and rises with the second earner's income.",
      };
    },
    parameters: (params, et) => {
      const p = params as IEParams;
      return [
        { label: "Standard rate band (single)", value: eur(p.band.single) },
        { label: "Standard rate band (married, one earner)", value: eur(p.band.married) },
        { label: "Personal credit", value: `${eur(p.credits.personal)} (${eur(p.credits.marriedPersonal)} married)` },
        {
          label: et === "employee" ? "PAYE credit" : "Earned Income Credit",
          value: eur(et === "employee" ? p.credits.employee : p.credits.earnedIncome),
        },
        { label: "USC rates", value: p.usc.map((b) => pc(b.rate)).join(" / ") },
        { label: "USC exemption below", value: eur(p.uscExemption) },
        { label: "PRSI", value: pc(p.prsiRate, 2) },
        ...(et === "employee"
          ? [{ label: "Employer PRSI", value: pc(p.employerPrsiRate, 2) }]
          : []),
      ];
    },
  },
};
