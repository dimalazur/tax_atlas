import { progressiveTax } from "../brackets";
import type {
  Bracket,
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS } from "./common";
import { bracketRows, eur, pc } from "./format";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Austria — progressive scale with the 13th/14th salary taxed at 6%
// ---------------------------------------------------------------------------

export interface ATParams {
  brackets: Bracket[];
  socialRate: number;
  /** annual ceiling on regular pay (12 × the monthly maximum base) */
  socialCeilingRegular: number;
  /** annual ceiling on the two special payments */
  socialCeilingSpecial: number;
  /** share of annual gross paid as the 13th and 14th salaries */
  specialPaymentShare: number;
  specialPaymentRate: number;
  specialPaymentFree: number;
  trafficCredit: number;
  familyBonusPerChild: number;
  employerRate: number;
  selfEmployed: {
    socialRate: number;
    ceilingAnnual: number;
    profitAllowanceRate: number;
    profitAllowanceCap: number;
  };
}

function calcATPerson(p: ATParams, gross: number, employmentType: string, children: number) {
  if (gross <= 0) return { social: 0, taxable: 0, tax: 0, specialTax: 0, credits: 0 };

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
    return { social, taxable, tax: Math.max(0, before - credits), specialTax: 0, credits };
  }

  const special = gross * p.specialPaymentShare;
  const regular = gross - special;
  const social =
    Math.min(regular, p.socialCeilingRegular) * p.socialRate +
    Math.min(special, p.socialCeilingSpecial) * p.socialRate;
  const socialSpecial = Math.min(special, p.socialCeilingSpecial) * p.socialRate;
  const taxable = Math.max(0, regular - (social - socialSpecial));
  const before = progressiveTax(p.brackets, taxable);
  const credits = Math.min(
    before,
    p.trafficCredit + children * p.familyBonusPerChild,
  );
  const specialTax =
    Math.max(0, special - socialSpecial - p.specialPaymentFree) * p.specialPaymentRate;
  return { social, taxable, tax: Math.max(0, before - credits), specialTax, credits };
}

function calcAT(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ATParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  // assessed individually; the family bonus is claimed once per child
  const people = [
    calcATPerson(p, input.grossAnnual, input.employmentType, input.children),
    ...(married ? [calcATPerson(p, input.spouseGrossAnnual, input.employmentType, 0)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const social = total((x) => x.social);
  const incomeTax = total((x) => x.tax) + total((x) => x.specialTax);
  const contributions = [
    {
      name:
        input.employmentType === "employee"
          ? "Sozialversicherung (employee)"
          : "GSVG (self-employed)",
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
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: social, kind: "deduction" as const },
      { label: "Taxable ordinary income", amount: total((x) => x.taxable) },
      { label: "Tax on ordinary income", amount: total((x) => x.tax) },
      { label: "Tax on the 13th/14th salary (6%)", amount: total((x) => x.specialTax) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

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
  socialRate: 0.1812,
  socialCeilingRegular: 77400,
  socialCeilingSpecial: 12900,
  specialPaymentShare: 2 / 14,
  specialPaymentRate: 0.06,
  specialPaymentFree: 620,
  trafficCredit: 487,
  familyBonusPerChild: 2000,
  employerRate: 0.293,
  selfEmployed: {
    socialRate: 0.2683,
    ceilingAnnual: 90300,
    profitAllowanceRate: 0.15,
    profitAllowanceCap: 4950,
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "AT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Angestellte (Einkommensteuer)",
    params: atParams,
    sourceName: "Bundesministerium für Finanzen",
    sourceUrl: "https://www.bmf.gv.at/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Annual gross is assumed to be paid in 14 instalments: two of them are the 13th and 14th salaries, taxed at 6% above the free amount.",
      "Verkehrsabsetzbetrag and Familienbonus Plus applied; Alleinverdiener/Alleinerzieherabsetzbetrag and the SV-Rückerstattung are not.",
      "Social insurance capped at the monthly maximum base, applied separately to regular and special payments.",
      "Assessment is individual; Austria has no joint taxation.",
    ],
  },
  {
    countryCode: "AT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selbständige (GSVG)",
    params: atParams,
    sourceName: "Bundesministerium für Finanzen / SVS",
    sourceUrl: "https://www.bmf.gv.at/",
    status: "draft",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "GSVG contributions at the standard combined rate up to the annual maximum base.",
      "Basic Gewinnfreibetrag applied at 15% up to its cap; the investment-linked part is not modeled.",
      "No 13th/14th salary treatment — the 6% rate applies to employment income only.",
    ],
  },
];

export const AT: CountryModule = {
  country: { code: "AT", name: "Austria", currency: "EUR", flag: "🇦🇹", active: true },
  calculator: calcAT,
  rules: rules2025,
  content: {
    mechanism: {
      employee: [
        "Seven brackets take the marginal rate from 0% to 55%, applied to income after social insurance — but only to the twelve ordinary monthly salaries.",
        "The 13th and 14th salaries (Urlaubs- and Weihnachtsgeld) are taxed at just 6% within the Jahressechstel, which is why an Austrian net is noticeably higher than the scale alone implies.",
        "The Verkehrsabsetzbetrag and the Familienbonus Plus are credits deducted from the tax itself, so each child is worth up to €2,000 off the bill.",
        "Assessment is individual — Austria has no joint taxation for couples.",
      ],
      self_employed: [
        "The same scale applies to profit after GSVG contributions, with the basic Gewinnfreibetrag exempting 15% of profit up to its cap.",
        "There is no 13th/14th salary and so no 6% rate — the concession belongs to employment income.",
      ],
    },
    bracketTable: (params) => ({
      title: "Einkommensteuer brackets",
      rows: bracketRows((params as ATParams).brackets, eur),
      note: "Applied to ordinary income; the 13th/14th salary is taxed separately at 6%.",
    }),
    parameters: (params, et) => {
      const p = params as ATParams;
      if (et === "self_employed") {
        return [
          { label: "GSVG contributions", value: `${pc(p.selfEmployed.socialRate, 2)} up to ${eur(p.selfEmployed.ceilingAnnual)}` },
          { label: "Gewinnfreibetrag", value: `${pc(p.selfEmployed.profitAllowanceRate)} of profit, max ${eur(p.selfEmployed.profitAllowanceCap)}` },
          { label: "Familienbonus Plus (per child)", value: eur(p.familyBonusPerChild) },
        ];
      }
      return [
        { label: "Social insurance (employee)", value: pc(p.socialRate, 2) },
        { label: "Contribution ceiling (ordinary pay)", value: eur(p.socialCeilingRegular) },
        { label: "13th/14th salary rate", value: `${pc(p.specialPaymentRate)} above ${eur(p.specialPaymentFree)}` },
        { label: "Verkehrsabsetzbetrag", value: eur(p.trafficCredit) },
        { label: "Familienbonus Plus (per child)", value: eur(p.familyBonusPerChild) },
        { label: "Employer cost on top", value: `≈ ${pc(p.employerRate)}` },
      ];
    },
  },
};
