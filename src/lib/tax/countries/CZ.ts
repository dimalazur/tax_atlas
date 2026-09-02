import { progressiveTax } from "../brackets";
import type { Bracket, RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, sum, type PersonContext } from "./common";
import { bracketRows, czk, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Czechia — two rates on gross, flat personal credit and per-child credits
// ---------------------------------------------------------------------------

export interface CZParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  employeeHealthRate: number;
  /** §15a: the base every social contribution stops at, the employer's included */
  socialCeiling: number;
  employerSocialRate: number;
  employerHealthRate: number;
  personalCredit: number;
  /** credit for the first, second, third-and-later child */
  childCredits: number[];
  /** §35c(4): the child credit is paid out only to someone who earned this much */
  bonusIncomeFloor: number;
  /** §35c(3): and only when what is left over comes to at least this */
  bonusMinimum: number;
  /** §16(2): the base meets the rates rounded down to whole hundreds */
  baseRounding: number;
  selfEmployed: {
    expenseRate: number;
    /** §7(7)(b): however large the revenue, the lump sum stops here */
    expenseCap: number;
    socialBaseShare: number;
    socialRate: number;
    /** §5b(2): a base under this is lifted to it, however small the profit */
    socialFloor: number;
    healthBaseShare: number;
    healthRate: number;
    /** §3a(2): and the same again for health, at a different figure */
    healthFloor: number;
  };
}

const czChildCredit = (credits: number[], children: number) => {
  let total = 0;
  for (let i = 0; i < children; i++) total += credits[Math.min(i, credits.length - 1)];
  return total;
};

function assessCZ(p: CZParams, { gross, employmentType, children }: PersonContext) {
  if (gross <= 0)
    return { social: 0, health: 0, taxable: 0, before: 0, credits: 0, tax: 0, employer: 0 };

  const self = employmentType === "self_employed";
  const se = p.selfEmployed;
  const profit = self ? gross - Math.min(gross * se.expenseRate, se.expenseCap) : gross;

  // Both contribution bases are bounded, and not symmetrically: social is
  // lifted to a floor and stopped at a ceiling, health only lifted. Which
  // matters most depends on the income — the floors bind on the ordinary
  // freelance income this page is mostly asked about.
  const socialBase = self ? Math.max(profit * se.socialBaseShare, se.socialFloor) : gross;
  const social =
    Math.min(socialBase, p.socialCeiling) * (self ? se.socialRate : p.employeeSocialRate);
  const health = self
    ? Math.max(profit * se.healthBaseShare, se.healthFloor) * se.healthRate
    : gross * p.employeeHealthRate;
  const employer = self
    ? 0
    : Math.min(gross, p.socialCeiling) * p.employerSocialRate + gross * p.employerHealthRate;

  const taxable = Math.floor(profit / p.baseRounding) * p.baseRounding;
  const before = progressiveTax(p.brackets, taxable);

  // §35ba and §35c are not the same kind of relief, and the order they are
  // taken in is the whole of the difference: the personal credit can only take
  // the tax to zero, while child credit that finds no tax left to cancel is
  // paid out. That payment is the point of the distinction, so a model that
  // floors the two together at zero quietly withholds it.
  const personal = Math.min(before, p.personalCredit);
  const owed = before - personal;
  const claimed = czChildCredit(p.childCredits, children);
  const allowed = Math.min(owed, claimed);
  const over = claimed - allowed;
  const bonus = gross >= p.bonusIncomeFloor && over >= p.bonusMinimum ? over : 0;

  return {
    social,
    health,
    taxable,
    before,
    // what the credits were actually worth, payout included — so the narration
    // stays arithmetic: tax before credits, less this, is the tax owed, and
    // when this is the larger of the two that tax is a negative number
    credits: personal + allowed + bonus,
    tax: owed - allowed - bonus,
    employer,
  };
}

const calcCZ = perPerson({
  assess: assessCZ,
  household: (p, { grossTotal, total }) => {
    const contributions = [
      { name: "Social insurance", amount: total((x) => x.social) },
      { name: "Health insurance", amount: total((x) => x.health) },
    ];
    return {
      incomeTax: total((x) => x.tax),
      contributions,
      employerCost: grossTotal + total((x) => x.employer),
      steps: [
        { label: "Social & health insurance", amount: sum(contributions), kind: "deduction" },
        { label: "Tax base", amount: total((x) => x.taxable) },
        { label: "Tax before credits", amount: total((x) => x.before) },
        { label: "Personal & child credits", amount: -total((x) => x.credits) || 0 },
      ],
    };
  },
});

const czParams: CZParams = {
  brackets: [
    { upTo: 1676052, rate: 0.15 },
    { upTo: null, rate: 0.23 },
  ],
  employeeSocialRate: 0.071,
  employeeHealthRate: 0.045,
  socialCeiling: 2234736,
  employerSocialRate: 0.248,
  employerHealthRate: 0.09,
  personalCredit: 30840,
  childCredits: [15204, 22320, 27840],
  bonusIncomeFloor: 124800,
  bonusMinimum: 100,
  baseRounding: 100,
  selfEmployed: {
    expenseRate: 0.6,
    expenseCap: 1200000,
    socialBaseShare: 0.55,
    socialRate: 0.292,
    socialFloor: 195540,
    healthBaseShare: 0.5,
    healthRate: 0.135,
    healthFloor: 279342,
  },
};

// 2024, the year the consolidation package moved almost every base at once.
const czParams2024: CZParams = {
  ...czParams,
  brackets: [
    // 36 × the 2024 average wage of CZK 43,967
    { upTo: 1582812, rate: 0.15 },
    { upTo: null, rate: 0.23 },
  ],
  // 48 × the same average wage
  socialCeiling: 2110416,
  // 6 × the 2024 minimum wage of CZK 18,900
  bonusIncomeFloor: 113400,
  selfEmployed: {
    ...czParams.selfEmployed,
    // 12 × CZK 13,191 — the year the minimum base rose from 25% to 30% of the
    // average wage, on its way to 40% by 2026
    socialFloor: 158292,
    // 12 × CZK 21,983.50, half the average wage
    healthFloor: 263802,
  },
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "CZ",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Zaměstnanec (daň z příjmů)",
    params: czParams,
    sourceName: "Zákon č. 586/1992 Sb., o daních z příjmů (§16, §35ba, §35c)",
    sourceUrl: "https://www.zakonyprolidi.cz/cs/1992-586",
    status: "verified",
    verifiedAt: "2026-08-27",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Tax base is gross pay (the super-gross base was abolished in 2021).",
      "Personal credit taken against the tax; child credit beyond it paid out as a daňový bonus, which requires §6 or §7 income of at least six times the minimum wage.",
      "Social insurance stops at 48× the average wage for the employee and the employer alike; health insurance has no ceiling.",
      "The tax base is rounded down to whole hundreds of koruna once for the year, where a payroll rounds it twelve times.",
      "Spouse credit and the non-taxable deductions of §15 (mortgage interest, pension and life insurance, gifts) are not modeled.",
      "Figures are in Czech koruna.",
    ],
  },
  {
    countryCode: "CZ",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "OSVČ (paušální výdaje 60 %)",
    params: czParams,
    sourceName: "Zákon č. 589/1992 Sb. a zákon č. 592/1992 Sb. / §7 ZDP",
    sourceUrl: "https://www.zakonyprolidi.cz/cs/1992-589",
    status: "verified",
    verifiedAt: "2026-08-27",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Lump-sum expenses at 60% of revenue (živnost volná), capped at 1,200,000 Kč.",
      "Contribution bases at 55% of profit for social and 50% for health, each lifted to its statutory minimum and social stopped at 48× the average wage.",
      "Minimum bases are the established rates; the reduced ones for a first three years of trading, and for činnost vedlejší, are not modeled.",
      "The paušální daň flat-tax regime is not modeled.",
    ],
  },
];

export const CZ: CountryModule = {
  country: { code: "CZ", name: "Czechia", currency: "CZK", flag: "🇨🇿", active: true },
  calculator: calcCZ,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": czParams2024 }, {
      verifiedAt: "2026-08-31",
      // Both years' statutes are the same standing acts, so the link had to move
      // to the year and the name with it: what 2024 held differently is the
      // average wage of 43 967 Kč this overview publishes, which is what the
      // 23% threshold is 36× of, the contribution ceiling 48× and the health
      // minimum half — and the OSVČ social minimum of 13 191 Kč a month, which
      // it prints outright. The statute is named alongside, since the rates and
      // the multiples themselves are the law's and not the board's.
      source: {
        employee: {
          url: "https://www.cssz.gov.cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-pro-rok-2024",
          name: "ČSSZ — přehled nejdůležitějších údajů pro sociální zabezpečení pro rok 2024 (průměrná mzda 43 967 Kč) / §16 ZDP",
        },
        self_employed: {
          url: "https://www.cssz.gov.cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-pro-rok-2024",
          name: "ČSSZ — přehled nejdůležitějších údajů pro sociální zabezpečení pro rok 2024 (minimální měsíční vyměřovací základ OSVČ 13 191 Kč) / §7 ZDP",
        },
      },
      notes: {
        "": [
          "Every base here follows the 2024 average wage of CZK 43,967 — the 23% rate at 36 times it, the contribution ceiling at 48 — and the minimum base for a trade's social insurance rose that year from a quarter of it to 30%.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "Two rates only: 15% on the tax base and 23% above 36× the average wage. The base is gross pay — the notorious super-gross base was abolished in 2021.",
        "Everyone gets the sleva na poplatníka, a flat credit of 30,840 Kč off the tax itself, which exempts modest incomes entirely.",
        "Children add further credits, rising with each child — and unlike the personal credit these are refundable: what will not fit under the tax is paid out as a daňový bonus, so a family on a modest wage can take home more than it earns.",
        "Social insurance stops at 48× the average wage, for the employer as much as the worker, while health insurance is not capped at all.",
      ],
      self_employed: [
        "Modeled as a trade with 60% lump-sum expenses, which stop at 1,200,000 Kč: past 2,000,000 Kč of revenue every further koruna is profit.",
        "Contributions are charged on a fraction of that profit again — 55% of it for social, 50% for health — which is why Czech contracting is taxed so lightly against employment.",
        "Both fractions have a floor under them, though, and on ordinary freelance income the floor is what bites rather than the fraction. The paušální daň regime is not modeled here.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rates",
      rows: bracketRows((params as CZParams).brackets, czk),
    }),
    parameters: (params, et) => {
      const p = params as CZParams;
      if (et === "self_employed") {
        return [
          {
            label: "Lump-sum expenses",
            value: `${pc(p.selfEmployed.expenseRate)}, at most ${czk(p.selfEmployed.expenseCap)}`,
          },
          {
            label: "Social insurance",
            value: `${pc(p.selfEmployed.socialRate, 1)} of ${pc(p.selfEmployed.socialBaseShare)} of profit, on a base of at least ${czk(p.selfEmployed.socialFloor)} and at most ${czk(p.socialCeiling)}`,
          },
          {
            label: "Health insurance",
            value: `${pc(p.selfEmployed.healthRate, 1)} of ${pc(p.selfEmployed.healthBaseShare)} of profit, on a base of at least ${czk(p.selfEmployed.healthFloor)}`,
          },
          { label: "Personal credit", value: czk(p.personalCredit) },
        ];
      }
      return [
        { label: "Social insurance (employee)", value: `${pc(p.employeeSocialRate, 1)} up to ${czk(p.socialCeiling)}` },
        { label: "Health insurance (employee)", value: pc(p.employeeHealthRate, 1) },
        { label: "Personal credit", value: czk(p.personalCredit) },
        {
          label: "Child credits (1st / 2nd / 3rd+)",
          value: `${p.childCredits.map(czk).join(" / ")}, paid out where they exceed the tax`,
        },
        {
          label: "Employer contributions",
          value: `${pc(p.employerSocialRate, 1)} up to ${czk(p.socialCeiling)}, plus ${pc(p.employerHealthRate, 1)} on the whole of the pay`,
        },
      ];
    },
  },
};
