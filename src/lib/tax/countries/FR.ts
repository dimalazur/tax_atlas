import { progressiveTax } from "../brackets";
import type {
  Bracket,
  ContributionLine,
  CountryResult,
  HouseholdInput,
  RuleSeed,
  TaxRuleDoc,
} from "../types";
import { COMMON_ASSUMPTIONS, sum } from "./common";
import { bracketRows, eur, pc } from "./format";
import { priorYearVerified } from "./history";
import type { CountryModule } from "./types";

// ---------------------------------------------------------------------------
// France — barème with quotient familial
// ---------------------------------------------------------------------------

export interface FRParams {
  brackets: Bracket[];
  employee: {
    contributionLines: { name: string; rate: number }[];
    deductibleRate: number; // share of gross deductible before barème
    abatementRate: number;
    abatementCap: number;
  };
  employerRate: number;
  micro: { socialRate: number; abatementRate: number; abatementMin: number };
  halfPartCapPerChild: number | null;
}

function frParts(input: HouseholdInput): number {
  let parts = input.maritalStatus === "married" ? 2 : 1;
  parts += Math.min(input.children, 2) * 0.5;
  if (input.children > 2) parts += input.children - 2;
  return parts;
}

function calcFR(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as FRParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const parts = frParts(input);

  let contributions: ContributionLine[];
  let taxableBeforeAbatement: number;

  if (input.employmentType === "self_employed") {
    contributions = [
      {
        name: "Micro-entrepreneur social contributions",
        amount: grossTotal * p.micro.socialRate,
      },
    ];
    const abatement = Math.max(grossTotal * p.micro.abatementRate, p.micro.abatementMin);
    taxableBeforeAbatement = Math.max(0, grossTotal - abatement);
  } else {
    contributions = p.employee.contributionLines.map((l) => ({
      name: l.name,
      amount: grossTotal * l.rate,
    }));
    const afterDeductible = grossTotal * (1 - p.employee.deductibleRate);
    const abatement = Math.min(
      afterDeductible * p.employee.abatementRate,
      p.employee.abatementCap * (married ? 2 : 1),
    );
    taxableBeforeAbatement = Math.max(0, afterDeductible - abatement);
  }

  const perPart = taxableBeforeAbatement / parts;
  const incomeTax = Math.max(0, progressiveTax(p.brackets, perPart) * parts);

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    { label: "Taxable income after deductions", amount: taxableBeforeAbatement },
    { label: `Income per part (${parts} part${parts === 1 ? "" : "s"})`, amount: perPart },
    { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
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

const frBase: FRParams = {
  brackets: [
    { upTo: 11600, rate: 0 },
    { upTo: 29579, rate: 0.11 },
    { upTo: 84577, rate: 0.3 },
    { upTo: 181917, rate: 0.41 },
    { upTo: null, rate: 0.45 },
  ],
  employee: {
    contributionLines: [
      { name: "Retirement & complementary pension", rate: 0.1131 },
      { name: "CSG / CRDS", rate: 0.0953 },
    ],
    deductibleRate: 0.1799,
    abatementRate: 0.1,
    abatementCap: 14555,
  },
  employerRate: 0.42,
  micro: { socialRate: 0.246, abatementRate: 0.34, abatementMin: 305 },
  halfPartCapPerChild: null,
};

// The barème a year carries is the one its own income is assessed on, which is
// legislated the following winter: for 2024 income that is article 2 of the loi
// de finances pour 2025, indexing every limit by 1.8%. The reconstruction had
// carried the barème for 2023 income instead, a whole year behind.
const frBase2024: FRParams = {
  brackets: [
    { upTo: 11497, rate: 0 },
    { upTo: 29315, rate: 0.11 },
    { upTo: 83823, rate: 0.3 },
    { upTo: 180294, rate: 0.41 },
    { upTo: null, rate: 0.45 },
  ],
  employee: {
    contributionLines: [
      { name: "Retirement & complementary pension", rate: 0.1131 },
      { name: "CSG / CRDS", rate: 0.0953 },
    ],
    deductibleRate: 0.1799,
    abatementRate: 0.1,
    // indexed with the barème, so this moved by the same 1.8%
    abatementCap: 14426,
  },
  employerRate: 0.42,
  // 21.1% to 30 June and 23.1% after it. The year carries the later figure:
  // it holds for the second half of 2024, and for six of the nine months the
  // ratified convention weighs.
  micro: { socialRate: 0.231, abatementRate: 0.34, abatementMin: 305 },
  halfPartCapPerChild: null,
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "FR",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (barème progressif)",
    params: frBase,
    sourceName: "Direction générale des Finances publiques",
    sourceUrl: "https://www.impots.gouv.fr/simulateurs",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Barème for the income year the rule is labelled with, which France legislates the following winter; employee contributions approximated at aggregate non-cadre rates (~20.8%, URSSAF computes 21.2%).",
      "Quotient familial cap (plafonnement) not modeled.",
      "Employer cost approximated at flat 42% (varies with salary level and reductions).",
    ],
    status: "verified",
    verifiedAt: "2026-08-18",
  },
  {
    countryCode: "FR",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Micro-entrepreneur (BNC)",
    params: frBase,
    sourceName:
      "Décret n° 2024-484 du 30 mai 2024 — cotisations du micro-entrepreneur, 24,6 % à compter du 1er janvier 2025",
    sourceUrl: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049620955",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Micro-BNC regime: 34% flat expense abatement, turnover cap not enforced in calculator.",
      "Contributions at the year's rate for unregulated liberal activities affiliated to the régime général, which rose on 1 July 2024 and again on 1 January 2025; regulated professions affiliated to the CIPAV contribute at their own rate, which is not modeled.",
      "Versement libératoire not modeled; the 0.2% contribution à la formation professionnelle is not charged.",
    ],
    status: "verified",
    verifiedAt: "2026-08-19",
  },
];

export const FR: CountryModule = {
  country: { code: "FR", name: "France", currency: "EUR", flag: "🇫🇷", active: true },
  calculator: calcFR,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": frBase2024 }, {
      verifiedAt: "2026-08-31",
      source: {
        employee: {
          url: "https://bofip.impots.gouv.fr/bofip/2491-PGP.html/identifiant=BOI-IR-LIQ-20-10-20250414",
          name: "BOI-IR-LIQ-20-10 — barème pour l'imposition des revenus de l'année 2024",
        },
        self_employed: {
          url: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049620955",
          name: "Décret n° 2024-484 du 30 mai 2024 — cotisations du micro-entrepreneur",
        },
      },
      notes: {
        "": [
          "The micro-entrepreneur's rate for an unregulated liberal activity rose from 21.1% to 23.1% on 1 July 2024 and to 24.6% a year later; 2024 carries the second of the three, which held for the second half of the year and for six of the nine months the convention weighs.",
          "Social contribution rates on a salary, and the employer's share, are the current year's carried rather than transcribed for 2024.",
        ],
      },
    }),
  ],
  content: {
    mechanism: {
      employee: [
        "Income tax uses the progressive barème applied per part: household income is divided by the quotient familial (2 parts for a couple, half a part for each of the first two children, a full part from the third), taxed, then multiplied back.",
        "Before the barème, a share of gross is deductible as social contributions (CSG-deductible portion and pension/unemployment), plus the 10% professional-expenses abatement (capped).",
        "Employee social contributions are modeled as an aggregate rate on gross; the employer adds roughly 45% on top.",
      ],
      self_employed: [
        "Modeled as micro-entrepreneur (micro-BNC): flat social contributions on turnover and a 34% abatement (minimum €305) before the barème.",
        "The quotient familial applies the same way as for employees.",
      ],
    },
    bracketTable: (params) => ({
      title: "Barème (per part)",
      rows: bracketRows((params as FRParams).brackets, eur),
    }),
    parameters: (params, et) => {
      const p = params as FRParams;
      if (et === "self_employed") {
        return [
          { label: "Micro-BNC social rate", value: pc(p.micro.socialRate) },
          { label: "Micro-BNC abatement", value: `${pc(p.micro.abatementRate)} (min ${eur(p.micro.abatementMin)})` },
        ];
      }
      return [
        { label: "Deductible contributions", value: pc(p.employee.deductibleRate) },
        { label: "Professional-expenses abatement", value: `${pc(p.employee.abatementRate)}, cap ${eur(p.employee.abatementCap)}` },
        { label: "Employer social rate", value: pc(p.employerRate) },
      ];
    },
  },
};
