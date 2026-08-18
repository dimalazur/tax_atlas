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

/** what every country's rules assume, before anything country-specific */
export const COMMON_ASSUMPTIONS = [
  "Household resident for the full tax year; all income is employment/business income.",
];

/** the caveat a region option carries where one municipality's rate stands in */
export const municipalNote = (where: string, what: string) =>
  `${what} for ${where} transcribed from the published rates; neighbouring municipalities differ by a point or more.`;

/** the total a household actually hands over, across every contribution line */
export const sum = (lines: ContributionLine[]) => lines.reduce((a, l) => a + l.amount, 0);

/** one assessment's inputs: all an individually-taxing country sees of a person */
export interface PersonContext<R extends RegionOption = RegionOption> {
  gross: number;
  employmentType: EmploymentType;
  /** children claimed here — the household's on the first assessment, none on the spouse's */
  children: number;
  /** the chosen region, where the country models regional variation */
  region?: R;
}

/** the household's assessments, once the country's law has run over each person */
export interface Household<P> {
  /** everyone's gross added up: what the first and last steps bookend */
  grossTotal: number;
  employmentType: EmploymentType;
  people: P[];
  /** one figure summed across every assessment */
  total: (pick: (person: P) => number) => number;
}

/** what the household owes, in the country's own vocabulary */
export interface Assessment {
  incomeTax: number;
  contributions: ContributionLine[];
  /** the steps between the bookends; gross, income tax and net are placed around them */
  steps: ComputationStep[];
  /** what an employer pays on top of the gross; disregarded for a self-employed household */
  employerCost?: number;
}

export interface PerPersonCountry<Params, P, R extends RegionOption = RegionOption> {
  /** the country's genuine law, applied to one person */
  assess: (params: Params, person: PersonContext<R>) => P;
  /** the household-level twist, where the country has one */
  adjust?: (people: P[]) => P[];
  household: (params: Params, household: Household<P>) => Assessment;
}

/**
 * The calling convention every individually-assessed country shares: a spouse
 * becomes a second assessment, figures add up across people, region choice and
 * its caveat are plumbed through, and the narration opens on gross and closes
 * on net. A country supplies only its own tax law.
 */
export function perPerson<Params, P, R extends RegionOption = RegionOption>(
  country: PerPersonCountry<Params, P, R>,
): Calculator {
  return (rule: TaxRuleDoc, input: HouseholdInput): CountryResult => {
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
      people,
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
