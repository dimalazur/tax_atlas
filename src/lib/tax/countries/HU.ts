import type { RuleSeed } from "../types";
import { COMMON_ASSUMPTIONS, perPerson, type PersonContext } from "./common";
import { huf, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// Hungary — one rate, and a family allowance big enough to erase it
// ---------------------------------------------------------------------------

export interface HUParams {
  rate: number;
  /** the employee's whole contribution: pension, health and labour market together */
  employeeSocialRate: number;
  employerRate: number;
  minimumWageMonthly: number;
  /**
   * What one dependant takes off the monthly tax base, by how many dependants
   * the household has: a second child raises the figure for both of them, and a
   * third raises it again for all three.
   */
  familyAllowance: number[];
  selfEmployed: {
    expenseRate: number;
    /** months of the minimum wage the flat-rate trader's income is free of tax */
    exemptMonths: number;
    /** the contribution base floors, as multiples of the monthly minimum wage */
    socialFloorRate: number;
    employerFloorRate: number;
  };
}

/** the annual amount a household's children take off the tax base */
const familyAllowanceFor = (table: number[], children: number) =>
  children <= 0 ? 0 : children * table[Math.min(children, table.length) - 1] * 12;

interface HUPerson {
  social: number;
  employerTax: number;
  allowance: number;
  taxable: number;
  tax: number;
  /** allowance the tax base could not absorb, which the contribution then does */
  credit: number;
}

function assessHU(p: HUParams, { gross, employmentType, children }: PersonContext): HUPerson {
  const nothing = { social: 0, employerTax: 0, allowance: 0, taxable: 0, tax: 0, credit: 0 };
  if (gross <= 0) return nothing;

  const self = employmentType === "self_employed";
  const se = p.selfEmployed;
  const minimumWage = p.minimumWageMonthly * 12;

  // A flat-rate trader's income is 60% of revenue, and the first half-year of
  // minimum wage inside it is free of income tax — but not of contributions,
  // which is the asymmetry that decides whether the regime is worth taking.
  const income = self ? gross * (1 - se.expenseRate) : gross;
  const beforeAllowance = self ? Math.max(0, income - se.exemptMonths * p.minimumWageMonthly) : income;

  const allowance = familyAllowanceFor(p.familyAllowance, children);
  const taxable = Math.max(0, beforeAllowance - allowance);

  const social = self
    ? Math.max(income, minimumWage * se.socialFloorRate) * p.employeeSocialRate
    : gross * p.employeeSocialRate;
  const employerTax = self
    ? Math.max(income, minimumWage * se.employerFloorRate) * p.employerRate
    : 0;

  // Where the allowance runs past the tax base it does not go to waste: the
  // unused part is worth 15% of itself against the contribution, up to the
  // whole of it. A Hungarian household with three children can end the year
  // having paid neither.
  const unused = Math.max(0, allowance - beforeAllowance);
  return {
    social,
    employerTax,
    allowance,
    taxable,
    tax: taxable * p.rate,
    credit: Math.min(social, unused * p.rate),
  };
}

const calcHU = perPerson<HUParams, HUPerson>({
  assess: assessHU,
  household: (p, { grossTotal, employmentType, total }) => {
    const social = total((x) => x.social) - total((x) => x.credit);
    const employerTax = total((x) => x.employerTax);
    const self = employmentType === "self_employed";
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        { name: "Social insurance (TB járulék)", amount: social },
        ...(self ? [{ name: "Social contribution tax (szocho)", amount: employerTax }] : []),
      ],
      employerCost: grossTotal * (1 + p.employerRate),
      steps: [
        { label: "Family tax allowance", amount: total((x) => x.allowance) },
        { label: "Taxable income", amount: total((x) => x.taxable) },
        {
          label: self ? "Contributions & szocho" : "Social insurance",
          amount: social + (self ? employerTax : 0),
          kind: "deduction" as const,
        },
      ],
    };
  },
});

const huParams: HUParams = {
  rate: 0.15,
  employeeSocialRate: 0.185,
  employerRate: 0.13,
  minimumWageMonthly: 290800,
  familyAllowance: [100000, 200000, 330000],
  selfEmployed: {
    expenseRate: 0.4,
    exemptMonths: 6,
    socialFloorRate: 1,
    employerFloorRate: 1.125,
  },
};

// 2024's minimum wage, and the family allowance at the amounts that had stood
// unchanged since 2016 — 66,670, 133,330 and 220,000 forint, worth 10,000,
// 20,000 and 33,000 forint of tax a month.
const huParams2024: HUParams = {
  ...huParams,
  minimumWageMonthly: 266800,
  familyAllowance: [66670, 133330, 220000],
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "HU",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Munkaviszony (szja 15%)",
    params: huParams,
    sourceName: "Nemzeti Adó- és Vámhivatal",
    sourceUrl: "https://nav.gov.hu/ado/szja/emelkedik-a-csaladi-kedvezmeny-osszege",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The family allowance rose by half on 1 July 2025; a rule that holds one figure for the year carries the amounts in force from that date, which overstates the relief for the first half of it.",
      "Where the allowance exceeds the tax base, the unused part is applied against the employee's contribution at 15%, up to the whole of the contribution — which is what the family contribution credit does.",
      "Income tax is charged on gross pay: Hungarian contributions are not deductible from the tax base.",
      "The exemptions for those under 25, for mothers under 30 and for mothers of three or more children turn on age and family history and are not modeled.",
      "There is no ceiling on Hungarian contributions, and no general personal allowance to set against pay.",
    ],
  },
  {
    countryCode: "HU",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Átalányadózó egyéni vállalkozó (40% költséghányad)",
    params: huParams,
    sourceName: "Nemzeti Adó- és Vámhivatal",
    sourceUrl: "https://nav.gov.hu/ado/szja",
    status: "verified",
    verifiedAt: "2026-08-30",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "The general 40% flat cost ratio is applied; retail and certain listed activities are allowed 80% or 90% instead, and the regime itself is only open below ten times the annual minimum wage.",
      "Income up to half the annual minimum wage is free of income tax but not of contributions, which is how the flat-rate regime is written.",
      "The trader is assumed to be in business full time, so contributions are charged on at least the minimum wage and the social contribution tax on at least 112.5% of it.",
      "Those floors are applied to the year rather than month by month, which differs from the law where income is uneven across the year.",
      "The KATA regime, open only to traders invoicing private individuals, is not modeled.",
    ],
  },
];

export const HU: CountryModule = {
  country: { code: "HU", name: "Hungary", currency: "HUF", flag: "🇭🇺", active: true },
  calculator: calcHU,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": huParams2024 }, {
      verifiedAt: "2026-08-31",
      // One booklet carries both of the year's figures — the family allowance in
      // its three steps, and the 266 800 forint monthly minimum wage the
      // self-employed floors are set by — so both rules cite it. Neither page
      // it replaces published them: the family-allowance URL answers 200 with
      // NAV's "oldal nem található" body, which is worse than a 404 because
      // nothing flags it, and the other was the income tax topic index.
      source: bothTypes({
        url: "https://nav.gov.hu/pfile/file?path=%2Fugyfeliranytu%2Fnezzen-utana%2Finf_fuz%2Finformacios-fuzetek---2024%2F73.-Szja-adoalap-kedvezmenyek-2024.-02.-08",
        name: "NAV, 73. információs füzet — Szja adóalap-kedvezmények (2024. 02. 08.)",
      }),
      notes: {
        "": [
          "The family allowance stood at 66,670, 133,330 and 220,000 forint a month per child through the whole of 2024, where it had stood since 2016; the half-again rise came on 1 July 2025.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "One rate, 15%, on the whole of gross pay — no allowance, no bands, and no ceiling on the 18.5% of contributions beside it.",
        "That flatness makes the family allowance the only progressive thing in the system, and it is very large: from July 2025 two children take 400,000 forint a month off the tax base and three take nearly a million.",
        "When the allowance runs past the tax base the remainder is worth 15% of itself against the contribution as well, so a family with three children on an ordinary wage can pay no income tax and no social insurance at all.",
        "The employer adds 13% on top, which is one of the lower employer burdens in the region.",
      ],
      self_employed: [
        "A flat-rate trader counts 60% of revenue as income — 40% is deducted as costs without any of it being proved — and the first half-year of minimum wage inside that is free of income tax.",
        "Contributions are not forgiven the same way: 18.5% and 13% are charged on the income, and on at least the minimum wage however little the business earned.",
        "So the regime is generous at the top of its range and expensive at the bottom, where the two floors are more than the trade's own income would have produced.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income", rate: pc((params as HUParams).rate) }],
      note: "Charged on gross income; contributions are not deductible from the base.",
    }),
    parameters: (params, et) => {
      const p = params as HUParams;
      const se = p.selfEmployed;
      return [
        {
          label: "Family allowance (1 / 2 / 3+ children, each)",
          value: p.familyAllowance.map(huf).join(" / "),
        },
        { label: "Minimum wage", value: `${huf(p.minimumWageMonthly)} / month` },
        ...(et === "employee"
          ? [
              { label: "Employee contributions", value: pc(p.employeeSocialRate, 1) },
              { label: "Employer contributions", value: pc(p.employerRate) },
            ]
          : [
              { label: "Flat cost ratio", value: pc(se.expenseRate) },
              {
                label: "Income free of tax",
                value: huf(se.exemptMonths * p.minimumWageMonthly),
              },
              { label: "Contributions", value: pc(p.employeeSocialRate, 1) },
              { label: "Social contribution tax", value: pc(p.employerRate) },
            ]),
      ];
    },
  },
};
