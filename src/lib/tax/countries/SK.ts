import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { bracketRows, eur, eur0, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Slovakia — three tapers stacked on one tax base
// ---------------------------------------------------------------------------

/**
 * The personal allowance, written the way the statute writes it: a flat amount
 * until the tax base passes a threshold, then a constant less a quarter of the
 * base. The two lines meet exactly at the threshold and the second reaches zero
 * exactly where the 25% band starts — both are checks that the four figures
 * below were transcribed as a set rather than one at a time.
 */
export interface SKAllowance {
  max: number;
  from: number;
  base: number;
}

export interface SKChildBonus {
  perChildMonthly: number;
  /** the share of the tax base the bonus may not exceed, by number of children */
  limits: number[];
  /** the tax base above which the bonus itself starts shrinking; null before 2025 */
  reduceFrom: number | null;
  reduceRate: number;
}

export interface SKParams {
  brackets: Bracket[];
  allowance: SKAllowance;
  employeeSocialRate: number;
  /** health insurance, which has no ceiling on either side of the payslip */
  healthRate: number;
  socialCeilingMonthly: number;
  employer: {
    /** the funds the ceiling stops */
    social: number;
    /** accident insurance, which it does not */
    accident: number;
    health: number;
  };
  childBonus: SKChildBonus;
  selfEmployed: {
    expenseRate: number;
    expenseCap: number;
    /** what the tax base is divided by to reach the contribution base */
    coefficient: number;
    socialRate: number;
    healthRate: number;
    minimumBaseMonthly: number;
  };
}

const allowanceAt = (a: SKAllowance, taxBase: number) =>
  taxBase <= a.from ? a.max : Math.max(0, a.base - taxBase / 4);

/** what the bonus is worth once both of its limits have been applied */
function bonusAt(b: SKChildBonus, children: number, taxBase: number): number {
  if (children <= 0) return 0;
  const claimed = children * b.perChildMonthly * 12;
  const reduced =
    b.reduceFrom === null
      ? claimed
      : Math.max(0, claimed - Math.max(0, taxBase - b.reduceFrom) * b.reduceRate);
  return Math.min(reduced, b.limits[Math.min(children, b.limits.length) - 1] * taxBase);
}

interface SKPerson {
  social: number;
  health: number;
  expenses: number;
  allowance: number;
  taxable: number;
  tax: number;
  bonus: number;
  /** pay the employer's capped funds are charged on */
  underCeiling: number;
}

function assessSK(p: SKParams, { gross, employmentType, children }: PersonContext): SKPerson {
  const nothing = {
    social: 0,
    health: 0,
    expenses: 0,
    allowance: 0,
    taxable: 0,
    tax: 0,
    bonus: 0,
    underCeiling: 0,
  };
  if (gross <= 0) return nothing;

  const ceiling = p.socialCeilingMonthly * 12;
  const se = p.selfEmployed;
  const self = employmentType === "self_employed";

  const expenses = self ? Math.min(gross * se.expenseRate, se.expenseCap) : 0;
  // A trader's contribution base is not the profit but the profit divided by
  // 1.486 — the statutory coefficient that undoes the fact that contributions
  // are themselves deductible, so the two do not chase each other in a circle.
  const contributionBase = self
    ? Math.min(Math.max((gross - expenses) / se.coefficient, se.minimumBaseMonthly * 12), ceiling)
    : 0;

  const social = self ? contributionBase * se.socialRate : Math.min(gross, ceiling) * p.employeeSocialRate;
  const health = self ? contributionBase * se.healthRate : gross * p.healthRate;

  // The taper reads the tax base before the allowance comes off it, which is
  // the only reading under which the allowance meets its own threshold.
  const taxBase = gross - expenses - social - health;
  const allowance = allowanceAt(p.allowance, taxBase);
  const taxable = Math.max(0, taxBase - allowance);
  return {
    social,
    health,
    expenses,
    allowance,
    taxable,
    tax: progressiveTax(p.brackets, taxable),
    bonus: bonusAt(p.childBonus, children, taxBase),
    underCeiling: Math.min(gross, ceiling),
  };
}

const calcSK = perPerson<SKParams, SKPerson>({
  assess: assessSK,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social);
    const health = total((x) => x.health);
    const bonus = total((x) => x.bonus);
    const self = employmentType === "self_employed";
    return {
      // the child bonus is a credit against the tax and is refundable beyond
      // it, which is why this figure can come out below zero for a household
      // with children and a small tax bill
      incomeTax: total((x) => x.tax) - bonus,
      contributions: [
        { name: self ? "Social insurance (SZČO)" : "Social insurance", amount: social },
        { name: "Health insurance", amount: health },
      ],
      employerCost:
        grossTotal * (1 + p.employer.accident + p.employer.health) +
        total((x) => x.underCeiling) * p.employer.social,
      steps: [
        ...(self ? [{ label: "Flat-rate expenses", amount: total((x) => x.expenses) }] : []),
        { label: "Social & health insurance", amount: social + health, kind: "deduction" as const },
        { label: "Personal allowance", amount: total((x) => x.allowance) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
        ...(bonus > 0 ? [{ label: "Child tax bonus", amount: bonus }] : []),
      ],
    };
  },
});

const skParams: SKParams = {
  brackets: [
    // 176.8 times the subsistence minimum, which is also where the allowance
    // has finished shrinking
    { upTo: 48441.43, rate: 0.19 },
    { upTo: null, rate: 0.25 },
  ],
  allowance: { max: 5753.79, from: 25426.27, base: 12110.36 },
  employeeSocialRate: 0.094,
  healthRate: 0.04,
  socialCeilingMonthly: 15730,
  employer: { social: 0.244, accident: 0.008, health: 0.11 },
  childBonus: {
    perChildMonthly: 100,
    limits: [0.29, 0.36, 0.43, 0.5, 0.57, 0.64],
    reduceFrom: 25740,
    reduceRate: 0.1,
  },
  selfEmployed: {
    expenseRate: 0.6,
    expenseCap: 20000,
    coefficient: 1.486,
    socialRate: 0.3315,
    healthRate: 0.15,
    minimumBaseMonthly: 715,
  },
};

// 2024 ran on the subsistence minimum set in July 2023 — €268.88, from which
// every allowance and the 25% threshold are struck as multiples — a contribution
// ceiling of seven average wages rather than eleven, and a child bonus of €140 a
// month with no income taper on it at all; the taper is a 2025 invention, which
// is why the prior year carries none.
//
// The employer's health rate is *not* one of the differences. It went to 11% on
// 1 January 2024 with the consolidation package, not a year later, so both years
// carry the same figure.
const skParams2024: SKParams = {
  ...skParams,
  brackets: [
    { upTo: 47537.98, rate: 0.19 },
    { upTo: null, rate: 0.25 },
  ],
  allowance: { max: 5646.48, from: 24952.06, base: 11884.5 },
  socialCeilingMonthly: 9128,
  childBonus: {
    perChildMonthly: 140,
    limits: [0.2, 0.27, 0.34, 0.41, 0.48, 0.55],
    reduceFrom: null,
    reduceRate: 0.1,
  },
  selfEmployed: { ...skParams.selfEmployed, minimumBaseMonthly: 652 },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "SK",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Zamestnanec (daň z príjmov 19/25%)",
    params: skParams,
    sourceName: "Finančná správa Slovenskej republiky",
    sourceUrl: "https://podpora.financnasprava.sk/272586-Da%C5%88ov%C3%BD-bonus-na-die%C5%A5a-v-roku-2025",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The personal allowance is applied against the tax base after contributions, and its taper is read off that base before the allowance itself comes off it.",
      "Every child is taken to be under 15, which is the €100 rate; a child between 15 and 18 is worth half that and one over 18 nothing at all.",
      "The child bonus is reduced by a tenth of the tax base above €25,740 and then held to the statutory share of that base, in that order, and is refundable where it exceeds the tax due.",
      "Social insurance stops at eleven times the average wage; health insurance has no ceiling on either side, and neither does the employer's accident contribution.",
      "The employer's accident contribution is taken at the statutory 0.8%.",
      "The allowance for a dependent spouse, which Slovakia grants only in narrow circumstances, is not modeled.",
    ],
  },
  {
    countryCode: "SK",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "SZČO (paušálne výdavky 60%)",
    params: skParams,
    sourceName: "Sociálna poisťovňa",
    sourceUrl:
      "https://www.socpoist.sk/socialne-poistenie/platenie-poistneho/tabulky-platenia-poistneho/tabulky-platenia-poistneho-od-1-5",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Flat-rate expenses of 60% of income are taken, capped at €20,000 a year, rather than actual costs.",
      "The contribution base is the profit divided by the statutory coefficient of 1.486, bounded below by half the average wage and above by the same ceiling an employee meets.",
      "Health insurance is taken at 15%, the rate in force for 2024 to 2027; a trader with a recognised disability pays half of it.",
      "A trader in the first year of business owes no social insurance at all; the steady-state position is modeled instead.",
    ],
  },
];

export const SK: CountryModule = {
  country: { code: "SK", name: "Slovakia", currency: "EUR", flag: "🇸🇰", active: true },
  calculator: calcSK,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": skParams2024 }, {
      verifiedAt: "2026-08-31",
      // The current year cites the FAQ article on the child bonus, so the prior
      // year follows it to the same subject — but 2024's article has since been
      // taken down, and the directorate's own numbered note stands in its place:
      // it gives both of the year's rates and says the claim is bounded by a
      // share of the tax base. The brackets, the allowance and the two 2024
      // ceilings are elsewhere, as they are in the current year's row too.
      source: {
        employee: {
          url: "https://www.financnasprava.sk/_img/pfsedit/Dokumenty_PFS/Zverejnovanie_dok/Aktualne/DP/Zavis_cinnost/2024/2024.09.16_002_ZC_2024_IM_bonus_dieta.pdf",
          name: "Finančné riaditeľstvo SR, 2/ZČ/2024/IM — daňový bonus na dieťa v roku 2024: 140 € mesačne do 18 rokov, 50 € nad 18",
        },
        self_employed: {
          url: "https://www.socpoist.sk/news/nove-vymeriavacie-zaklady-pre-platenie-poistneho-od-1-januara-2024-su-zname-prvykrat-ich-treba",
          name: "Sociálna poisťovňa — nové vymeriavacie základy pre platenie poistného od 1. januára 2024",
        },
      },
      notes: {
        "": [
          "Every child is taken to be under 18, which was the single €140 rate in 2024; the split into €100 under 15 and €50 above it is a 2025 change.",
          "The 2024 bonus is held to the statutory share of the tax base and to nothing else — the reduction of a tenth of the base above €25,740 came in with 2025.",
        ],
      },
    }),
  ],
  content: {
    // the child bonus's own taper exists only from 2025 — and 2024 paid €140 a
    // month, not €100 — so the credit is described from the year's parameters
    mechanism: (params, et) => {
      const p = params as SKParams;
      if (et === "self_employed")
        return [
          `A trader deducts ${pc(p.selfEmployed.expenseRate, 0)} of income as flat-rate expenses, capped at ${eur0(p.selfEmployed.expenseCap)} a year — generous at ordinary incomes and worth steadily less above about €33,000 of revenue, where the cap starts biting.`,
          `Contributions of ${pc(p.selfEmployed.socialRate, 2)} social and ${pc(p.selfEmployed.healthRate, 0)} health are charged not on the profit but on the profit divided by ${p.selfEmployed.coefficient}, the statutory coefficient that stops the deduction and the contribution chasing each other.`,
          `That base is bounded below by half the average wage, so a small business owes about ${eur0((p.selfEmployed.socialRate + p.selfEmployed.healthRate) * p.selfEmployed.minimumBaseMonthly)} a month whatever it earned, and above by the same ceiling an employee meets.`,
        ];
      const bonus = p.childBonus;
      return [
        `Two rates — 19% and 25% — but the 25% band starts at ${eur0(p.brackets[0].upTo!)} of tax base, so most Slovak payslips only ever meet the first one.`,
        `The personal allowance is worth ${eur(p.allowance.max)} until the tax base passes ${eur0(p.allowance.from)}, then falls by 25 cents per euro until it is gone at exactly the point the higher rate begins. Through that stretch the real marginal rate is close to 24%, not 19%.`,
        `Children are worth ${eur0(bonus.perChildMonthly)} a month each as a credit against the tax, refundable if it exceeds the bill${
          bonus.reduceFrom !== null
            ? ` — but since 2025 it too shrinks, by a tenth of every euro of tax base above ${eur0(bonus.reduceFrom)}, which lands on the same incomes the allowance taper does.`
            : " — and in 2024 it shrank nowhere: the highest earner kept it whole."
        }`,
      ];
    },
    bracketTable: (params) => ({
      title: "Income tax",
      rows: bracketRows((params as SKParams).brackets, eur),
      note: "Applied to the tax base after contributions and the personal allowance.",
    }),
    parameters: (params, et) => {
      const p = params as SKParams;
      const se = p.selfEmployed;
      return [
        { label: "Personal allowance", value: eur(p.allowance.max) },
        { label: "Allowance shrinks above", value: eur(p.allowance.from) },
        { label: "Child tax bonus", value: `${eur(p.childBonus.perChildMonthly)} / month` },
        ...(et === "employee"
          ? [
              { label: "Social insurance (employee)", value: pc(p.employeeSocialRate, 1) },
              { label: "Health insurance (employee)", value: pc(p.healthRate) },
              {
                label: "Social insurance ceiling",
                value: `${eur0(p.socialCeilingMonthly)} / month`,
              },
              {
                label: "Employer contributions",
                value: pc(p.employer.social + p.employer.accident + p.employer.health, 1),
              },
            ]
          : [
              { label: "Flat-rate expenses", value: `${pc(se.expenseRate)}, max ${eur0(se.expenseCap)}` },
              { label: "Contribution coefficient", value: se.coefficient.toFixed(3) },
              { label: "Social insurance (SZČO)", value: pc(se.socialRate, 2) },
              { label: "Health insurance (SZČO)", value: pc(se.healthRate) },
              {
                label: "Minimum contribution base",
                value: `${eur(se.minimumBaseMonthly)} / month`,
              },
            ]),
      ];
    },
  },
};
