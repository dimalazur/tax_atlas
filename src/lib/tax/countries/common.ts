import { selectRegion } from "../brackets";
import type {
  ComputationStep,
  ContributionLine,
  CountryResult,
  EmploymentType,
  HouseholdInput,
  RegionOption,
  TaxRuleDoc,
} from "../types";
import type { Calculator } from "./types";

export const COMMON_ASSUMPTIONS = [
  "Household resident for the full tax year; all income is employment/business income.",
];

export const municipalNote = (where: string, what: string) =>
  `${what} for ${where} transcribed from the published rates; neighbouring municipalities differ by a point or more.`;

export const sum = (lines: ContributionLine[]) => lines.reduce((a, l) => a + l.amount, 0);

export interface PersonContext<R extends RegionOption = RegionOption> {
  gross: number;
  employmentType: EmploymentType;
  children: number;
  region?: R;
}

export interface Household<P> {
  grossTotal: number;
  employmentType: EmploymentType;
  total: (pick: (person: P) => number) => number;
}

export interface Assessment {
  incomeTax: number;
  contributions: ContributionLine[];
  steps: ComputationStep[];
  employerCost?: number;
}

export interface PerPersonCountry<Params, P, R extends RegionOption = RegionOption> {
  assess: (params: Params, person: PersonContext<R>) => P;
  adjust?: (people: P[]) => P[];
  household: (params: Params, household: Household<P>) => Assessment;
}

// for the 20 countries that assess each person on their own
export function perPerson<Params, P, R extends RegionOption = RegionOption>(
  country: PerPersonCountry<Params, P, R>,
): Calculator {
  return (rule: TaxRuleDoc, input: HouseholdInput): CountryResult => {
    // the one cast; paramShape guards the shape at runtime
    const params = rule.params as unknown as Params;
    const region = selectRegion((rule.params.regions as R[] | undefined) ?? [], input.region);
    const married = input.maritalStatus === "married";
    const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

    const assessed = [
      country.assess(params, {
        gross: input.grossAnnual,
        employmentType: input.employmentType,
        children: input.children,
        region,
      }),
      ...(married
        ? [
            country.assess(params, {
              gross: input.spouseGrossAnnual,
              employmentType: input.employmentType,
// children are counted once, on the first person
              children: 0,
              region,
            }),
          ]
        : []),
    ];
    const people = country.adjust ? country.adjust(assessed) : assessed;

    const { incomeTax, contributions, steps, employerCost } = country.household(params, {
      grossTotal,
      employmentType: input.employmentType,
      total: (pick) => people.reduce((a, person) => a + pick(person), 0),
    });

    const net = grossTotal - incomeTax - sum(contributions);

    return {
      incomeTax,
      contributions,
      netAnnual: net,
      employerCostAnnual: input.employmentType === "employee" ? (employerCost ?? null) : null,
      notes: [...rule.assumptions, ...(region?.note ? [region.note] : [])],
      steps: [
        { label: "Gross household income", amount: grossTotal },
        ...steps,
        { label: "Income tax", amount: incomeTax, kind: "deduction" },
        { label: "Net income", amount: net },
      ],
    };
  };
}
