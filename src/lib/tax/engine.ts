import type {
  Bracket,
  ContributionLine,
  CountryResult,
  EligibilityCheck,
  EligibilityCheckResult,
  EligibilityProfile,
  EligibilityVerdict,
  HouseholdInput,
  RegionOption,
  TaxRuleDoc,
} from "./types";

export function progressiveTax(brackets: Bracket[], income: number): number {
  let tax = 0;
  let lower = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (income <= lower) break;
    const slice = Math.min(income, upper) - lower;
    tax += slice * b.rate;
    lower = upper;
  }
  return Math.max(0, tax);
}

function rateAt(brackets: Bracket[], income: number): number {
  let lower = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (income > lower && income <= upper) return b.rate;
    lower = upper;
  }
  return 0;
}

/** one scale taxing the same base as two scales applied separately */
export function combineBrackets(a: Bracket[], b: Bracket[]): Bracket[] {
  const bounds = [...new Set([...a, ...b].map((br) => br.upTo))]
    .filter((u): u is number => u !== null)
    .sort((x, y) => x - y);

  const combined: Bracket[] = [];
  let lower = 0;
  for (const upTo of bounds) {
    const mid = (lower + upTo) / 2;
    combined.push({ upTo, rate: rateAt(a, mid) + rateAt(b, mid) });
    lower = upTo;
  }
  combined.push({ upTo: null, rate: rateAt(a, lower + 1) + rateAt(b, lower + 1) });
  return combined;
}

/** region options a rule offers, empty when the country models no regional variation */
export function availableRegions(rule: TaxRuleDoc): RegionOption[] {
  return (rule.params.regions as RegionOption[] | undefined) ?? [];
}

export function selectRegion<T extends RegionOption>(regions: T[], code?: string): T | undefined {
  return regions.find((r) => r.code === code) ?? regions.find((r) => r.default) ?? regions[0];
}

const sum = (lines: ContributionLine[]) => lines.reduce((a, l) => a + l.amount, 0);

// ---------------------------------------------------------------------------
// Germany — income tax via the official §32a EStG zone formula, stored as params
// ---------------------------------------------------------------------------

interface DEZoneQuad {
  type: "quad";
  upTo: number | null;
  a: number;
  b: number;
  c: number;
  x0: number;
}
interface DEZoneLin {
  type: "lin";
  upTo: number | null;
  rate: number;
  minus: number;
}
interface DEZoneZero {
  type: "zero";
  upTo: number | null;
}
type DEZone = DEZoneQuad | DEZoneLin | DEZoneZero;

export interface DEParams {
  zones: DEZone[];
  employeeAllowance: number;
  childAllowancePerChild: number;
  social: {
    pensionRate: number;
    pensionCeiling: number;
    unemploymentRate: number;
    healthRate: number;
    healthCeiling: number;
    careRate: number;
  };
  employerSocialRate: number;
  selfEmployed: { healthCareRate: number; healthCeiling: number };
  regions?: DERegion[];
}

export interface DERegion extends RegionOption {
  /** church tax as a share of assessed income tax; 0 for non-members */
  churchTaxRate: number;
}

function deFormula(zones: DEZone[], x: number): number {
  let lower = 0;
  for (const z of zones) {
    const upper = z.upTo ?? Infinity;
    if (x <= upper || z.upTo === null) {
      if (z.type === "zero") return 0;
      if (z.type === "quad") {
        const y = (x - z.x0) / 10000;
        return (z.a * y + z.b) * y + z.c;
      }
      return z.rate * x - z.minus;
    }
    lower = upper;
  }
  void lower;
  return 0;
}

function calcDE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as DEParams;
  const notes = [...rule.assumptions];

  const socialFor = (gross: number): ContributionLine[] => {
    if (input.employmentType === "self_employed") {
      const base = Math.min(gross, p.selfEmployed.healthCeiling);
      return [
        {
          name: "Health + care insurance (voluntary statutory)",
          amount: base * p.selfEmployed.healthCareRate,
        },
      ];
    }
    const pensionBase = Math.min(gross, p.social.pensionCeiling);
    const healthBase = Math.min(gross, p.social.healthCeiling);
    return [
      { name: "Pension insurance", amount: pensionBase * p.social.pensionRate },
      { name: "Unemployment insurance", amount: pensionBase * p.social.unemploymentRate },
      { name: "Health insurance", amount: healthBase * p.social.healthRate },
      { name: "Long-term care insurance", amount: healthBase * p.social.careRate },
    ];
  };

  const primarySocial = socialFor(input.grossAnnual);
  const spouseSocial =
    input.maritalStatus === "married" && input.spouseGrossAnnual > 0
      ? socialFor(input.spouseGrossAnnual)
      : [];

  const allowance =
    input.employmentType === "employee" ? p.employeeAllowance : 0;
  const childDeduction = input.children * p.childAllowancePerChild;

  const taxableOf = (gross: number, social: ContributionLine[], extra: number) =>
    Math.max(0, gross - sum(social) - allowance - extra);

  let baseIncomeTax: number;
  let taxableTotal: number;
  if (input.maritalStatus === "married") {
    const joint =
      taxableOf(input.grossAnnual, primarySocial, 0) +
      taxableOf(input.spouseGrossAnnual, spouseSocial, 0) -
      childDeduction;
    taxableTotal = Math.max(0, joint);
    baseIncomeTax = 2 * deFormula(p.zones, taxableTotal / 2);
  } else {
    taxableTotal = taxableOf(input.grossAnnual, primarySocial, childDeduction);
    baseIncomeTax = deFormula(p.zones, taxableTotal);
  }
  baseIncomeTax = Math.max(0, Math.floor(baseIncomeTax));

  const region = selectRegion(p.regions ?? [], input.region);
  const churchTax = baseIncomeTax * (region?.churchTaxRate ?? 0);
  if (churchTax > 0 && region?.note) notes.push(region.note);
  const incomeTax = baseIncomeTax + churchTax;

  const contributions = [...primarySocial];
  if (spouseSocial.length) {
    contributions.push({ name: "Spouse social contributions", amount: sum(spouseSocial) });
  }

  const grossTotal =
    input.grossAnnual +
    (input.maritalStatus === "married" ? input.spouseGrossAnnual : 0);
  const net = grossTotal - incomeTax - sum(contributions);

  const employerCost =
    input.employmentType === "employee"
      ? grossTotal +
        (Math.min(input.grossAnnual, p.social.pensionCeiling) +
          (input.maritalStatus === "married"
            ? Math.min(input.spouseGrossAnnual, p.social.pensionCeiling)
            : 0)) *
          p.employerSocialRate
      : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    {
      label:
        input.maritalStatus === "married"
          ? "Joint taxable income (split between spouses)"
          : "Taxable income",
      amount: taxableTotal,
    },
    { label: "Income tax", amount: baseIncomeTax, kind: "deduction" as const },
    ...(churchTax > 0
      ? [
          {
            label: `Church tax (${((region?.churchTaxRate ?? 0) * 100).toFixed(0)}% of income tax)`,
            amount: churchTax,
            kind: "deduction" as const,
          },
        ]
      : []),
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

// ---------------------------------------------------------------------------
// Spain — state+regional aggregate scale with mínimos personal y familiar
// ---------------------------------------------------------------------------

export interface ESRegion extends RegionOption {
  /** the community's own (autonómica) half of the IRPF scale */
  brackets: Bracket[];
}

export interface ESParams {
  /** the state (estatal) half of the IRPF scale */
  stateBrackets: Bracket[];
  regions: ESRegion[];
  personalMinimum: number;
  childMinimums: number[]; // 1st, 2nd, 3rd, 4th+
  otherExpensesDeduction: number;
  jointReduction: number;
  employee: { rate: number; ceilingAnnual: number };
  employerRate: number;
  employerCeilingAnnual: number;
  autonomo: {
    monthlyQuotaTiers: { upToMonthlyNet: number | null; quota: number }[];
    expenseRate: number;
  };
}

function esChildMinimum(p: ESParams, children: number): number {
  let total = 0;
  for (let i = 0; i < children; i++) {
    total += p.childMinimums[Math.min(i, p.childMinimums.length - 1)];
  }
  return total;
}

/** state scale plus the selected community's scale, as one combined scale */
export function esScale(p: ESParams, regionCode?: string): Bracket[] {
  const region = selectRegion(p.regions ?? [], regionCode);
  return region ? combineBrackets(p.stateBrackets, region.brackets) : p.stateBrackets;
}

function calcES(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ESParams;
  const notes = [...rule.assumptions];
  const region = selectRegion(p.regions ?? [], input.region);
  if (region?.note) notes.push(region.note);
  const scale = esScale(p, input.region);
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  let contributions: ContributionLine[];
  let taxBase: number;

  if (input.employmentType === "self_employed") {
    const netMonthly = (grossTotal * (1 - p.autonomo.expenseRate)) / 12;
    const tier =
      p.autonomo.monthlyQuotaTiers.find(
        (t) => t.upToMonthlyNet === null || netMonthly <= t.upToMonthlyNet,
      ) ?? p.autonomo.monthlyQuotaTiers[p.autonomo.monthlyQuotaTiers.length - 1];
    contributions = [{ name: "Autónomo social security quota", amount: tier.quota * 12 }];
    taxBase = Math.max(0, grossTotal * (1 - p.autonomo.expenseRate) - tier.quota * 12);
  } else {
    const ssOf = (gross: number) => Math.min(gross, p.employee.ceilingAnnual) * p.employee.rate;
    const ss = ssOf(input.grossAnnual) + (married ? ssOf(input.spouseGrossAnnual) : 0);
    contributions = [{ name: "Social security (employee)", amount: ss }];
    taxBase = Math.max(
      0,
      grossTotal - ss - p.otherExpensesDeduction * (married && input.spouseGrossAnnual > 0 ? 2 : 1),
    );
  }

  if (married) taxBase = Math.max(0, taxBase - p.jointReduction);

  const minimum = p.personalMinimum * (married ? 2 : 1) + esChildMinimum(p, input.children);
  const taxOnBase = progressiveTax(scale, taxBase);
  const minimumRelief = progressiveTax(scale, Math.min(minimum, taxBase));
  const incomeTax = Math.max(0, taxOnBase - minimumRelief);

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee"
      ? grossTotal +
        (Math.min(input.grossAnnual, p.employerCeilingAnnual) +
          (married ? Math.min(input.spouseGrossAnnual, p.employerCeilingAnnual) : 0)) *
          p.employerRate
      : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    { label: "Tax base", amount: taxBase },
    { label: "Tax on base (scale)", amount: taxOnBase },
    { label: "Relief for personal & family minimum", amount: -minimumRelief },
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

// ---------------------------------------------------------------------------
// Spain — Beckham law: flat scale on employment income, taxed per person
// ---------------------------------------------------------------------------

export interface ESBeckhamParams {
  brackets: Bracket[];
  employee: { rate: number; ceilingAnnual: number };
  employerRate: number;
  employerCeilingAnnual: number;
}

function calcESBeckham(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ESBeckhamParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const ssOf = (gross: number) => Math.min(gross, p.employee.ceilingAnnual) * p.employee.rate;
  const ss = ssOf(input.grossAnnual) + (married ? ssOf(input.spouseGrossAnnual) : 0);
  const contributions = [{ name: "Social security (employee)", amount: ss }];

  const taxOf = (gross: number) => progressiveTax(p.brackets, Math.max(0, gross));
  const incomeTax = taxOf(input.grossAnnual) + (married ? taxOf(input.spouseGrossAnnual) : 0);

  const net = grossTotal - incomeTax - ss;
  const employerCost =
    grossTotal +
    (Math.min(input.grossAnnual, p.employerCeilingAnnual) +
      (married ? Math.min(input.spouseGrossAnnual, p.employerCeilingAnnual) : 0)) *
      p.employerRate;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: employerCost,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: ss, kind: "deduction" as const },
      { label: "Employment income taxed at the flat scale", amount: grossTotal },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Portugal — progressive scale, quociente conjugal, per-child credit
// ---------------------------------------------------------------------------

export interface PTParams {
  brackets: Bracket[];
  specificDeduction: number;
  childCredit: number;
  employeeSocialRate: number;
  employerRate: number;
  selfEmployed: { taxableCoefficient: number; socialEffectiveRate: number };
}

function calcPT(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PTParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  let contributions: ContributionLine[];
  let taxableTotal: number;

  if (input.employmentType === "self_employed") {
    contributions = [
      {
        name: "Social security (independent worker)",
        amount: grossTotal * p.selfEmployed.socialEffectiveRate,
      },
    ];
    taxableTotal = grossTotal * p.selfEmployed.taxableCoefficient;
  } else {
    contributions = [
      { name: "Social security (employee)", amount: grossTotal * p.employeeSocialRate },
    ];
    // dedução específica: the higher of the fixed amount and the earner's own SS
    const taxableOf = (gross: number) =>
      gross > 0
        ? Math.max(0, gross - Math.max(p.specificDeduction, gross * p.employeeSocialRate))
        : 0;
    taxableTotal =
      taxableOf(input.grossAnnual) + (married ? taxableOf(input.spouseGrossAnnual) : 0);
  }

  const divisor = married ? 2 : 1;
  const taxBeforeCredits = progressiveTax(p.brackets, taxableTotal / divisor) * divisor;
  const childCredit = Math.min(taxBeforeCredits, input.children * p.childCredit);
  const incomeTax = Math.max(0, taxBeforeCredits - childCredit);

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
    { label: "Taxable income", amount: taxableTotal },
    { label: "Tax before credits", amount: taxBeforeCredits },
    { label: "Child tax credit", amount: -childCredit || 0 },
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

// ---------------------------------------------------------------------------
// Portugal — IFICI: flat rate on eligible employment income
// ---------------------------------------------------------------------------

export interface PTIficiParams {
  flatRate: number;
  employeeSocialRate: number;
  employerRate: number;
}

function calcPTIfici(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PTIficiParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const ss = grossTotal * p.employeeSocialRate;
  const contributions = [{ name: "Social security (employee)", amount: ss }];
  const incomeTax = grossTotal * p.flatRate;
  const net = grossTotal - incomeTax - ss;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: grossTotal * (1 + p.employerRate),
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: ss, kind: "deduction" as const },
      { label: "Eligible income taxed at the flat rate", amount: grossTotal },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Netherlands — box 1 with general & labour tax credits (individual taxation)
// ---------------------------------------------------------------------------

export interface NLParams {
  brackets: Bracket[];
  generalCredit: { max: number; phaseOutFrom: number; phaseOutRate: number };
  labourCredit: {
    pieces: { upTo: number | null; rate: number }[]; // build-up/phase-out segments
  };
  employerRate: number;
  employerRateCeiling: number;
  selfEmployed: {
    entrepreneurDeduction: number;
    profitExemptionRate: number;
    zvwRate: number;
    zvwCeiling: number;
  };
}

function nlLabourCredit(p: NLParams, income: number): number {
  let credit = 0;
  let lower = 0;
  for (const piece of p.labourCredit.pieces) {
    const upper = piece.upTo ?? Infinity;
    if (income <= lower) break;
    const slice = Math.min(income, upper) - lower;
    credit += slice * piece.rate;
    lower = upper;
  }
  return Math.max(0, credit);
}

function calcNLPerson(p: NLParams, gross: number, employmentType: string) {
  if (gross <= 0)
    return {
      tax: 0,
      contributions: [] as ContributionLine[],
      employerExtra: 0,
      taxableIncome: 0,
      grossTax: 0,
      credits: 0,
    };

  let taxableIncome = gross;
  const contributions: ContributionLine[] = [];

  if (employmentType === "self_employed") {
    const afterDeduction = Math.max(0, gross - p.selfEmployed.entrepreneurDeduction);
    taxableIncome = afterDeduction * (1 - p.selfEmployed.profitExemptionRate);
    contributions.push({
      name: "Zvw health contribution",
      amount: Math.min(taxableIncome, p.selfEmployed.zvwCeiling) * p.selfEmployed.zvwRate,
    });
  }

  const grossTax = progressiveTax(p.brackets, taxableIncome);
  const generalCredit = Math.max(
    0,
    p.generalCredit.max -
      Math.max(0, taxableIncome - p.generalCredit.phaseOutFrom) * p.generalCredit.phaseOutRate,
  );
  const labourCredit = nlLabourCredit(p, taxableIncome);
  const tax = Math.max(0, grossTax - generalCredit - labourCredit);

  const employerExtra =
    employmentType === "employee"
      ? Math.min(gross, p.employerRateCeiling) * p.employerRate
      : 0;

  return {
    tax,
    contributions,
    employerExtra,
    taxableIncome,
    grossTax,
    credits: Math.min(grossTax, generalCredit + labourCredit),
  };
}

function calcNL(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as NLParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";

  const primary = calcNLPerson(p, input.grossAnnual, input.employmentType);
  const spouse = married
    ? calcNLPerson(p, input.spouseGrossAnnual, input.employmentType)
    : {
        tax: 0,
        contributions: [],
        employerExtra: 0,
        taxableIncome: 0,
        grossTax: 0,
        credits: 0,
      };

  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const incomeTax = primary.tax + spouse.tax;
  const contributions = [...primary.contributions];
  const spouseContrib = sum(spouse.contributions);
  if (spouseContrib > 0)
    contributions.push({ name: "Spouse Zvw contribution", amount: spouseContrib });

  const net = grossTotal - incomeTax - sum(contributions);
  const employerCost =
    input.employmentType === "employee"
      ? grossTotal + primary.employerExtra + spouse.employerExtra
      : null;

  const steps = [
    { label: "Gross household income", amount: grossTotal },
    {
      label: "Taxable income (each person taxed individually)",
      amount: primary.taxableIncome + spouse.taxableIncome,
    },
    { label: "Tax before credits", amount: primary.grossTax + spouse.grossTax },
    {
      label: "General & labour tax credits",
      amount: -(primary.credits + spouse.credits),
    },
    { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
    { label: "Social contributions", amount: sum(contributions), kind: "deduction" as const },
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

// ---------------------------------------------------------------------------
// Netherlands — 30% ruling: part of the same gross salary paid tax-free
// ---------------------------------------------------------------------------

export interface NLRuling30Params extends NLParams {
  ruling: { exemptRate: number; salaryCap: number; minimumTaxableSalary: number };
}

function calcNLRuling30(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as NLRuling30Params;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const exemptOf = (gross: number) =>
    Math.min(Math.max(0, gross), p.ruling.salaryCap) * p.ruling.exemptRate;
  const exempt =
    exemptOf(input.grossAnnual) + (married ? exemptOf(input.spouseGrossAnnual) : 0);

  const primary = calcNLPerson(p, input.grossAnnual - exemptOf(input.grossAnnual), "employee");
  const spouse = married
    ? calcNLPerson(p, input.spouseGrossAnnual - exemptOf(input.spouseGrossAnnual), "employee")
    : { tax: 0, grossTax: 0, credits: 0, taxableIncome: 0 };

  const incomeTax = primary.tax + spouse.tax;
  const net = grossTotal - incomeTax;
  const employerExtraOf = (gross: number) =>
    Math.min(Math.max(0, gross), p.employerRateCeiling) * p.employerRate;
  const employerCost =
    grossTotal +
    employerExtraOf(input.grossAnnual) +
    (married ? employerExtraOf(input.spouseGrossAnnual) : 0);

  return {
    incomeTax,
    contributions: [],
    netAnnual: net,
    employerCostAnnual: employerCost,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Tax-free allowance (30% ruling)", amount: -exempt },
      { label: "Taxable income", amount: primary.taxableIncome + spouse.taxableIncome },
      { label: "Tax before credits", amount: primary.grossTax + spouse.grossTax },
      { label: "General & labour tax credits", amount: -(primary.credits + spouse.credits) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Poland — employee (skala podatkowa) and self-employed (linear 19%)
// ---------------------------------------------------------------------------

export interface PLParams {
  employee: {
    zusRate: number;
    zusPensionDisabilityCeiling: number;
    zusPensionDisabilityRate: number;
    healthRate: number;
    workCostsAnnual: number;
    brackets: Bracket[];
    taxReducing: number; // kwota zmniejszająca podatek
    childCredits: number[]; // per child: 1st, 2nd, 3rd, 4th+
  };
  employerRate: number;
  linear: {
    rate: number;
    zusAnnual: number;
    healthRate: number;
    healthDeductibleLimit: number;
  };
}

function plEmployeeTax(p: PLParams["employee"], base: number): number {
  return Math.max(0, progressiveTax(p.brackets, base) - p.taxReducing);
}

function calcPLPerson(p: PLParams, gross: number) {
  const e = p.employee;
  const pdBase = Math.min(gross, e.zusPensionDisabilityCeiling);
  const zus =
    pdBase * e.zusPensionDisabilityRate + gross * (e.zusRate - e.zusPensionDisabilityRate);
  const health = (gross - zus) * e.healthRate;
  const taxBase = Math.max(0, gross - zus - e.workCostsAnnual);
  return { zus, health, taxBase };
}

function calcPL(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PLParams;
  const notes = [...rule.assumptions];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  if (input.employmentType === "self_employed") {
    const l = p.linear;
    const perPerson = (gross: number) => {
      if (gross <= 0) return { zus: 0, health: 0, tax: 0 };
      const zus = l.zusAnnual;
      const health = Math.max(0, (gross - zus) * l.healthRate);
      const healthDeductible = Math.min(health, l.healthDeductibleLimit);
      const base = Math.max(0, gross - zus - healthDeductible);
      return { zus, health, tax: base * l.rate };
    };
    const a = perPerson(input.grossAnnual);
    const b = married ? perPerson(input.spouseGrossAnnual) : { zus: 0, health: 0, tax: 0 };
    const contributions: ContributionLine[] = [
      { name: "ZUS social contributions (flat)", amount: a.zus + b.zus },
      { name: "Health contribution (4.9%)", amount: a.health + b.health },
    ];
    const incomeTax = a.tax + b.tax;
    const net = grossTotal - incomeTax - sum(contributions);
    return {
      incomeTax,
      contributions,
      netAnnual: net,
      employerCostAnnual: null,
      notes: [...notes, "Linear 19% regime: no tax-free amount, no child credit, no joint filing."],
      steps: [
        { label: "Gross household income", amount: grossTotal },
        { label: "ZUS social contributions (flat)", amount: a.zus + b.zus, kind: "deduction" as const },
        { label: "Health contribution (4.9%)", amount: a.health + b.health, kind: "deduction" as const },
        { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
        { label: "Net income", amount: net },
      ],
    };
  }

  const a = calcPLPerson(p, input.grossAnnual);
  const b = married
    ? calcPLPerson(p, input.spouseGrossAnnual)
    : { zus: 0, health: 0, taxBase: 0 };

  let taxBeforeCredits: number;
  if (married) {
    taxBeforeCredits = 2 * plEmployeeTax(p.employee, (a.taxBase + b.taxBase) / 2);
  } else {
    taxBeforeCredits = plEmployeeTax(p.employee, a.taxBase);
  }

  let childCredit = 0;
  for (let i = 0; i < input.children; i++) {
    const credits = p.employee.childCredits;
    childCredit += credits[Math.min(i, credits.length - 1)];
  }
  childCredit = Math.min(childCredit, taxBeforeCredits);
  const incomeTax = Math.max(0, taxBeforeCredits - childCredit);

  const contributions: ContributionLine[] = [
    { name: "ZUS social contributions", amount: a.zus + b.zus },
    { name: "Health contribution (9%)", amount: a.health + b.health },
  ];

  const net = grossTotal - incomeTax - sum(contributions);
  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: grossTotal * (1 + p.employerRate),
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "ZUS social contributions", amount: a.zus + b.zus, kind: "deduction" as const },
      { label: "Health contribution (9%)", amount: a.health + b.health, kind: "deduction" as const },
      { label: "Tax base", amount: a.taxBase + b.taxBase },
      { label: "Tax before credits", amount: taxBeforeCredits },
      { label: "Child tax credit", amount: -childCredit || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Poland — ryczałt: flat rate on revenue, contributions by revenue tier
// ---------------------------------------------------------------------------

export interface PLRyczaltParams {
  rate: number;
  zusAnnual: number;
  healthDeductibleShare: number;
  healthTiers: { upToRevenue: number | null; monthly: number }[];
}

function calcPLRyczalt(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as PLRyczaltParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const perPerson = (revenue: number) => {
    if (revenue <= 0) return { zus: 0, health: 0, tax: 0 };
    const tier =
      p.healthTiers.find((t) => t.upToRevenue === null || revenue <= t.upToRevenue) ??
      p.healthTiers[p.healthTiers.length - 1];
    const health = tier.monthly * 12;
    const base = Math.max(0, revenue - p.zusAnnual - health * p.healthDeductibleShare);
    return { zus: p.zusAnnual, health, tax: base * p.rate };
  };

  const a = perPerson(input.grossAnnual);
  const b = married ? perPerson(input.spouseGrossAnnual) : { zus: 0, health: 0, tax: 0 };

  const contributions: ContributionLine[] = [
    { name: "ZUS social contributions (flat)", amount: a.zus + b.zus },
    { name: "Health contribution (revenue tier)", amount: a.health + b.health },
  ];
  const incomeTax = a.tax + b.tax;
  const net = grossTotal - incomeTax - sum(contributions);

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Revenue", amount: grossTotal },
      { label: "ZUS social contributions (flat)", amount: a.zus + b.zus, kind: "deduction" as const },
      {
        label: "Health contribution (revenue tier)",
        amount: a.health + b.health,
        kind: "deduction" as const,
      },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Italy — IRPEF with the employment credit and regional/municipal surcharges
// ---------------------------------------------------------------------------

export interface ITRegion extends RegionOption {
  /** addizionale regionale, as a rate on taxable income */
  regionalRate: number;
  /** addizionale comunale of the region's main city */
  municipalRate: number;
}

/** one piece of the detrazione da lavoro dipendente: fixed + extra × (from − income) / over */
export interface ITCreditPiece {
  upTo: number | null;
  fixed: number;
  extra?: number;
  from?: number;
  over?: number;
}

export interface ITParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  employerRate: number;
  employmentCredit: ITCreditPiece[];
  selfEmployed: { socialRate: number };
  regions: ITRegion[];
}

function itEmploymentCredit(pieces: ITCreditPiece[], income: number): number {
  let lower = 0;
  for (const piece of pieces) {
    const upper = piece.upTo ?? Infinity;
    if (income > lower && income <= upper) {
      const taper =
        piece.extra && piece.from && piece.over
          ? (piece.extra * (piece.from - income)) / piece.over
          : 0;
      return Math.max(0, piece.fixed + taper);
    }
    lower = upper;
  }
  return 0;
}

function calcITPerson(p: ITParams, gross: number, employmentType: string, surcharge: number) {
  if (gross <= 0) return { social: 0, taxable: 0, irpef: 0, credit: 0, local: 0 };
  const employee = employmentType === "employee";
  const social = gross * (employee ? p.employeeSocialRate : p.selfEmployed.socialRate);
  const taxable = Math.max(0, gross - social);
  const gross_ = progressiveTax(p.brackets, taxable);
  const credit = employee ? Math.min(gross_, itEmploymentCredit(p.employmentCredit, taxable)) : 0;
  return {
    social,
    taxable,
    irpef: Math.max(0, gross_ - credit),
    credit,
    local: taxable * surcharge,
  };
}

function calcIT(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ITParams;
  const region = selectRegion(p.regions ?? [], input.region);
  const surcharge = (region?.regionalRate ?? 0) + (region?.municipalRate ?? 0);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";

  // IRPEF is assessed individually; a couple is two separate assessments
  const people = [
    calcITPerson(p, input.grossAnnual, input.employmentType, surcharge),
    ...(married ? [calcITPerson(p, input.spouseGrossAnnual, input.employmentType, surcharge)] : []),
  ];
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const social = total((x) => x.social);
  const irpef = total((x) => x.irpef);
  const local = total((x) => x.local);
  const incomeTax = irpef + local;
  const contributions = [
    {
      name: input.employmentType === "employee" ? "INPS (employee)" : "Gestione separata",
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
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social contributions", amount: social, kind: "deduction" as const },
      { label: "Taxable income", amount: total((x) => x.taxable) },
      { label: "IRPEF before credits", amount: irpef + total((x) => x.credit) },
      { label: "Employment credit", amount: -total((x) => x.credit) || 0 },
      { label: "IRPEF", amount: irpef },
      { label: "Regional & municipal surcharge", amount: local },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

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

// ---------------------------------------------------------------------------
// Czechia — two rates on gross, flat personal credit and per-child credits
// ---------------------------------------------------------------------------

export interface CZParams {
  brackets: Bracket[];
  employeeSocialRate: number;
  employeeHealthRate: number;
  socialCeiling: number;
  employerSocialRate: number;
  employerHealthRate: number;
  personalCredit: number;
  /** credit for the first, second, third-and-later child */
  childCredits: number[];
  selfEmployed: {
    expenseRate: number;
    socialBaseShare: number;
    socialRate: number;
    healthBaseShare: number;
    healthRate: number;
  };
}

const czChildCredit = (credits: number[], children: number) => {
  let total = 0;
  for (let i = 0; i < children; i++) total += credits[Math.min(i, credits.length - 1)];
  return total;
};

function calcCZPerson(p: CZParams, gross: number, employmentType: string, children: number) {
  if (gross <= 0) return { social: 0, health: 0, taxable: 0, before: 0, credits: 0, tax: 0 };

  const self = employmentType === "self_employed";
  const profit = self ? gross * (1 - p.selfEmployed.expenseRate) : gross;
  const social = self
    ? profit * p.selfEmployed.socialBaseShare * p.selfEmployed.socialRate
    : Math.min(gross, p.socialCeiling) * p.employeeSocialRate;
  const health = self
    ? profit * p.selfEmployed.healthBaseShare * p.selfEmployed.healthRate
    : gross * p.employeeHealthRate;

  const taxable = profit;
  const before = progressiveTax(p.brackets, taxable);
  const credits = Math.min(before, p.personalCredit + czChildCredit(p.childCredits, children));
  return { social, health, taxable, before, credits, tax: Math.max(0, before - credits) };
}

function calcCZ(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as CZParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcCZPerson(p, input.grossAnnual, input.employmentType, input.children),
    ...(married ? [calcCZPerson(p, input.spouseGrossAnnual, input.employmentType, 0)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const incomeTax = total((x) => x.tax);
  const contributions = [
    { name: "Social insurance", amount: total((x) => x.social) },
    { name: "Health insurance", amount: total((x) => x.health) },
  ];
  const net = grossTotal - incomeTax - sum(contributions);

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee"
        ? grossTotal * (1 + p.employerSocialRate + p.employerHealthRate)
        : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social & health insurance", amount: sum(contributions), kind: "deduction" as const },
      { label: "Tax base", amount: total((x) => x.taxable) },
      { label: "Tax before credits", amount: total((x) => x.before) },
      { label: "Personal & child credits", amount: -total((x) => x.credits) || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Romania — flat 10% after contributions, which carry most of the burden
// ---------------------------------------------------------------------------

export interface ROParams {
  rate: number;
  casRate: number;
  cassRate: number;
  employerRate: number;
  selfEmployed: {
    casRate: number;
    cassRate: number;
    minimumWageMonthly: number;
    /** months of minimum wage forming the pension base at each income step */
    casBaseMonths: number[];
    casThresholdMonths: number[];
  };
}

function calcROPerson(p: ROParams, gross: number, employmentType: string) {
  if (gross <= 0) return { cas: 0, cass: 0, taxable: 0, tax: 0 };

  if (employmentType === "self_employed") {
    const minimumWage = p.selfEmployed.minimumWageMonthly;
    const step = p.selfEmployed.casThresholdMonths.findIndex(
      (months) => gross < months * minimumWage,
    );
    const months =
      step === -1
        ? p.selfEmployed.casBaseMonths[p.selfEmployed.casBaseMonths.length - 1]
        : (p.selfEmployed.casBaseMonths[step - 1] ?? 0);
    const cas = months * minimumWage * p.selfEmployed.casRate;
    const cass = gross * p.selfEmployed.cassRate;
    const taxable = Math.max(0, gross - cas - cass);
    return { cas, cass, taxable, tax: taxable * p.rate };
  }

  const cas = gross * p.casRate;
  const cass = gross * p.cassRate;
  const taxable = Math.max(0, gross - cas - cass);
  return { cas, cass, taxable, tax: taxable * p.rate };
}

function calcRO(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ROParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcROPerson(p, input.grossAnnual, input.employmentType),
    ...(married ? [calcROPerson(p, input.spouseGrossAnnual, input.employmentType)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const incomeTax = total((x) => x.tax);
  const contributions = [
    { name: "Pension contribution (CAS)", amount: total((x) => x.cas) },
    { name: "Health contribution (CASS)", amount: total((x) => x.cass) },
  ];
  const net = grossTotal - incomeTax - sum(contributions);

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Pension & health contributions", amount: sum(contributions), kind: "deduction" as const },
      { label: "Taxable income", amount: total((x) => x.taxable) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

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
  socialRate: number;
  professionalExpenses: { rate: number; cap: number };
  maritalQuotient: { rate: number; cap: number };
  employerRate: number;
  selfEmployed: { socialRate: number; ceilingAnnual: number };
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

  const socialOf = (gross: number) =>
    employee
      ? gross * p.socialRate
      : Math.min(gross, p.selfEmployed.ceilingAnnual) * p.selfEmployed.socialRate;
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

  const allowance = p.taxFreeAllowance + beChildAllowance(p.childAllowance, input.children);
  const lowestRate = p.brackets[0].rate;
  const beforeSurcharge = bases.reduce(
    (a, base) => a + Math.max(0, progressiveTax(p.brackets, base) - allowance * lowestRate),
    0,
  );
  const municipal = beforeSurcharge * (region?.municipalRate ?? 0);
  const incomeTax = beforeSurcharge + municipal;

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
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Sweden — municipal tax carries the burden; the state adds 20% at the top
// ---------------------------------------------------------------------------

export interface SERegion extends RegionOption {
  /** kommunalskatt, the rate that does most of the work */
  municipalRate: number;
}

export interface SEParams {
  stateRate: number;
  stateThreshold: number;
  basicAllowance: { min: number; max: number; phaseOutFrom: number; phaseOutRate: number };
  jobTaxCredit: { rate: number; cap: number; taperFrom: number; taperRate: number };
  employerRate: number;
  selfEmployed: { socialRate: number };
  regions: SERegion[];
}

const seBasicAllowance = (p: SEParams["basicAllowance"], income: number) =>
  Math.max(
    p.min,
    Math.min(p.max, p.max - Math.max(0, income - p.phaseOutFrom) * p.phaseOutRate),
  );

function calcSEPerson(p: SEParams, gross: number, employmentType: string, municipalRate: number) {
  if (gross <= 0) return { social: 0, taxable: 0, tax: 0, credit: 0 };
  const self = employmentType === "self_employed";
  const social = self ? gross * p.selfEmployed.socialRate : 0;
  const earned = Math.max(0, gross - social);
  const taxable = Math.max(0, earned - seBasicAllowance(p.basicAllowance, earned));
  const municipal = taxable * municipalRate;
  const state = Math.max(0, earned - p.stateThreshold) * p.stateRate;
  // the credit is withdrawn again as income rises past the state-tax threshold
  const credit = Math.min(
    municipal,
    Math.max(
      0,
      Math.min(p.jobTaxCredit.cap, earned * p.jobTaxCredit.rate) -
        Math.max(0, earned - p.jobTaxCredit.taperFrom) * p.jobTaxCredit.taperRate,
    ),
  );
  return { social, taxable, tax: Math.max(0, municipal + state - credit), credit };
}

function calcSE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as SEParams;
  const region = selectRegion((p.regions ?? []) as SERegion[], input.region);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const rate = region?.municipalRate ?? 0;

  const people = [
    calcSEPerson(p, input.grossAnnual, input.employmentType, rate),
    ...(married ? [calcSEPerson(p, input.spouseGrossAnnual, input.employmentType, rate)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const incomeTax = total((x) => x.tax);
  const social = total((x) => x.social);
  const contributions = social > 0 ? [{ name: "Egenavgifter (self-employed)", amount: social }] : [];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal * (1 + p.employerRate) : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      ...(social > 0
        ? [{ label: "Social contributions", amount: social, kind: "deduction" as const }]
        : []),
      { label: "Taxable income after the basic allowance", amount: total((x) => x.taxable) },
      { label: "Jobbskatteavdrag", amount: -total((x) => x.credit) || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Denmark — 8% off the top, then municipal, bottom and top-bracket tax
// ---------------------------------------------------------------------------

export interface DKRegion extends RegionOption {
  municipalRate: number;
  /** church tax, paid only by members of the Folkekirke */
  churchRate: number;
}

export interface DKParams {
  labourMarketRate: number;
  bottomRate: number;
  topRate: number;
  topThreshold: number;
  personalAllowance: number;
  employmentAllowance: { rate: number; cap: number };
  taxCeiling: number;
  /** the employer's whole statutory cost, a fixed annual amount */
  employerAnnual: number;
  regions: DKRegion[];
}

function calcDKPerson(p: DKParams, gross: number, employmentType: string, region?: DKRegion) {
  if (gross <= 0) return { am: 0, base: 0, taxable: 0, tax: 0 };
  const employee = employmentType === "employee";
  const am = employee ? gross * p.labourMarketRate : 0;
  const base = gross - am;
  const employmentAllowance = employee
    ? Math.min(base * p.employmentAllowance.rate, p.employmentAllowance.cap)
    : 0;
  const taxable = Math.max(0, base - employmentAllowance - p.personalAllowance);

  const municipal = taxable * ((region?.municipalRate ?? 0) + (region?.churchRate ?? 0));
  const bottom = Math.max(0, base - p.personalAllowance) * p.bottomRate;
  const top = Math.max(0, base - p.topThreshold) * p.topRate;
  const tax = Math.min(municipal + bottom + top, base * p.taxCeiling);
  return { am, base, taxable, tax };
}

function calcDK(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as DKParams;
  const region = selectRegion((p.regions ?? []) as DKRegion[], input.region);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcDKPerson(p, input.grossAnnual, input.employmentType, region),
    ...(married ? [calcDKPerson(p, input.spouseGrossAnnual, input.employmentType, region)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const am = total((x) => x.am);
  const incomeTax = total((x) => x.tax);
  const contributions = am > 0 ? [{ name: "Arbejdsmarkedsbidrag (8%)", amount: am }] : [];
  const net = grossTotal - incomeTax - am;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal + p.employerAnnual : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      ...(am > 0
        ? [{ label: "Labour market contribution", amount: am, kind: "deduction" as const }]
        : []),
      { label: "Taxable income after allowances", amount: total((x) => x.taxable) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Bulgaria — a 10% flat rate with capped contributions
// ---------------------------------------------------------------------------

export interface BGParams {
  rate: number;
  employeeSocialRate: number;
  socialCeilingMonthly: number;
  employerRate: number;
  /** annual taxable-income relief for the first, second, third-and-later child */
  childRelief: number[];
  selfEmployed: { socialRate: number; expenseRate: number };
}

function calcBG(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as BGParams;
  const married = input.maritalStatus === "married";
  const self = input.employmentType === "self_employed";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const ceiling = p.socialCeilingMonthly * 12;

  const socialOf = (gross: number) =>
    gross <= 0
      ? 0
      : self
        ? Math.min(gross * (1 - p.selfEmployed.expenseRate), ceiling) * p.selfEmployed.socialRate
        : Math.min(gross, ceiling) * p.employeeSocialRate;

  const social = socialOf(input.grossAnnual) + (married ? socialOf(input.spouseGrossAnnual) : 0);
  const relief = input.children > 0 ? p.childRelief[Math.min(input.children - 1, p.childRelief.length - 1)] : 0;
  const earned = self ? grossTotal * (1 - p.selfEmployed.expenseRate) : grossTotal;
  const taxable = Math.max(0, earned - social - relief);
  const incomeTax = taxable * p.rate;

  const contributions = [
    { name: self ? "Social & health (self-insured)" : "Social & health insurance", amount: social },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual: self ? null : grossTotal * (1 + p.employerRate),
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Social & health insurance", amount: social, kind: "deduction" as const },
      { label: "Taxable income", amount: taxable },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Estonia — one rate, with a basic exemption that tapers away
// ---------------------------------------------------------------------------

export interface EEParams {
  rate: number;
  basicExemption: { max: number; phaseOutFrom: number; phaseOutTo: number };
  unemploymentRate: number;
  pensionRate: number;
  employerSocialRate: number;
  selfEmployed: { socialRate: number };
}

const eeExemption = (p: EEParams["basicExemption"], income: number) => {
  if (income <= p.phaseOutFrom) return p.max;
  if (income >= p.phaseOutTo) return 0;
  return p.max * (1 - (income - p.phaseOutFrom) / (p.phaseOutTo - p.phaseOutFrom));
};

function calcEEPerson(p: EEParams, gross: number, employmentType: string) {
  if (gross <= 0) return { social: 0, taxable: 0, tax: 0, exemption: 0 };
  const self = employmentType === "self_employed";
  const social = self
    ? gross * p.selfEmployed.socialRate
    : gross * (p.unemploymentRate + p.pensionRate);
  const earned = Math.max(0, gross - social);
  const exemption = eeExemption(p.basicExemption, earned);
  const taxable = Math.max(0, earned - exemption);
  return { social, taxable, tax: taxable * p.rate, exemption };
}

function calcEE(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as EEParams;
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);

  const people = [
    calcEEPerson(p, input.grossAnnual, input.employmentType),
    ...(married ? [calcEEPerson(p, input.spouseGrossAnnual, input.employmentType)] : []),
  ];
  const total = (pick: (person: (typeof people)[number]) => number) =>
    people.reduce((a, person) => a + pick(person), 0);

  const social = total((x) => x.social);
  const incomeTax = total((x) => x.tax);
  const contributions = [
    {
      name:
        input.employmentType === "employee"
          ? "Unemployment & funded pension"
          : "Social tax (self-employed)",
      amount: social,
    },
  ];
  const net = grossTotal - incomeTax - social;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee" ? grossTotal * (1 + p.employerSocialRate) : null,
    notes: [...rule.assumptions],
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Employee contributions", amount: social, kind: "deduction" as const },
      { label: "Basic exemption", amount: total((x) => x.exemption) },
      { label: "Taxable income", amount: total((x) => x.taxable) },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

// ---------------------------------------------------------------------------
// Iceland — flat municipal útsvar, banded state tekjuskattur, one credit at the
// end that a spouse can inherit
// ---------------------------------------------------------------------------

export interface ISRegion extends RegionOption {
  /** útsvar, charged flat on the whole base rather than in bands */
  municipalRate: number;
}

export interface ISParams {
  /** the state part only; the municipal rate is added to every band */
  stateBands: Bracket[];
  /** persónuafsláttur, an annual credit against computed tax */
  personalCredit: number;
  pensionRate: number;
  employerPensionRate: number;
  /** tryggingagjald, the employer's social security charge */
  employerSocialRate: number;
  selfEmployed: { contributionRate: number };
  regions: ISRegion[];
}

function calcISPerson(p: ISParams, gross: number, employmentType: string, municipalRate: number) {
  if (gross <= 0) return { pension: 0, base: 0, gross: 0, tax: 0, credit: 0, unused: p.personalCredit };
  const self = employmentType === "self_employed";
  const pension = gross * (self ? p.selfEmployed.contributionRate : p.pensionRate);
  const base = Math.max(0, gross - pension);
  const assessed = progressiveTax(p.stateBands, base) + base * municipalRate;
  const credit = Math.min(assessed, p.personalCredit);
  return {
    pension,
    base,
    gross,
    tax: assessed - credit,
    credit,
    unused: p.personalCredit - credit,
  };
}

function calcIS(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const p = rule.params as unknown as ISParams;
  const region = selectRegion((p.regions ?? []) as ISRegion[], input.region);
  const notes = [...rule.assumptions, ...(region?.note ? [region.note] : [])];
  const married = input.maritalStatus === "married";
  const grossTotal = input.grossAnnual + (married ? input.spouseGrossAnnual : 0);
  const rate = region?.municipalRate ?? 0;

  const people = [
    calcISPerson(p, input.grossAnnual, input.employmentType, rate),
    ...(married ? [calcISPerson(p, input.spouseGrossAnnual, input.employmentType, rate)] : []),
  ];

  // Whatever one spouse cannot use passes to the other, which is the only thing
  // marriage changes about an Icelandic assessment. Anyone with tax left to pay
  // has already spent their whole credit, so the transfer only runs one way.
  let spare = married ? people.reduce((a, x) => a + x.unused, 0) : 0;
  const settled = people.map((person) => {
    const extra = Math.min(person.tax, Math.max(0, spare - person.unused));
    spare -= extra;
    return { ...person, tax: person.tax - extra, credit: person.credit + extra };
  });

  const total = (pick: (person: (typeof settled)[number]) => number) =>
    settled.reduce((a, person) => a + pick(person), 0);

  const pension = total((x) => x.pension);
  const incomeTax = total((x) => x.tax);
  const contributions = [
    {
      name:
        input.employmentType === "employee"
          ? "Lífeyrissjóður (4%)"
          : "Lífeyrissjóður & tryggingagjald (self-employed)",
      amount: pension,
    },
  ];
  const net = grossTotal - incomeTax - pension;

  return {
    incomeTax,
    contributions,
    netAnnual: net,
    employerCostAnnual:
      input.employmentType === "employee"
        ? grossTotal * (1 + p.employerPensionRate + p.employerSocialRate)
        : null,
    notes,
    steps: [
      { label: "Gross household income", amount: grossTotal },
      { label: "Pension contribution", amount: pension, kind: "deduction" as const },
      { label: "Taxable income", amount: total((x) => x.base) },
      { label: "Persónuafsláttur", amount: -total((x) => x.credit) || 0 },
      { label: "Income tax", amount: incomeTax, kind: "deduction" as const },
      { label: "Net income", amount: net },
    ],
  };
}

const calculators: Record<string, (rule: TaxRuleDoc, input: HouseholdInput) => CountryResult> = {
  DE: calcDE,
  FR: calcFR,
  ES: calcES,
  PT: calcPT,
  NL: calcNL,
  PL: calcPL,
  IT: calcIT,
  AT: calcAT,
  CZ: calcCZ,
  RO: calcRO,
  IE: calcIE,
  BE: calcBE,
  SE: calcSE,
  DK: calcDK,
  BG: calcBG,
  EE: calcEE,
  IS: calcIS,
  "ES:beckham": calcESBeckham,
  "PT:ifici": calcPTIfici,
  "NL:ruling30": calcNLRuling30,
  "PL:ryczalt": calcPLRyczalt,
};

/** picks the rule for the requested tax year, falling back to the latest available */
export function selectRule(
  rules: TaxRuleDoc[],
  countryCode: string,
  employmentType: string,
  taxYear?: number,
  regime?: string,
): TaxRuleDoc | undefined {
  const candidates = rules.filter(
    (r) =>
      r.countryCode === countryCode &&
      r.employmentType === employmentType &&
      (r.regime ?? "") === (regime ?? ""),
  );
  if (candidates.length === 0) return undefined;
  return (
    candidates.find((r) => r.taxYear === taxYear) ??
    candidates.reduce((a, b) => (b.taxYear > a.taxYear ? b : a))
  );
}

export function availableTaxYears(rules: TaxRuleDoc[]): number[] {
  return [...new Set(rules.map((r) => r.taxYear))].sort((a, b) => b - a);
}

/** the special regimes a country offers, one rule per regime for the requested year */
export function availableRegimes(
  rules: TaxRuleDoc[],
  countryCode: string,
  employmentType: string,
  taxYear?: number,
): TaxRuleDoc[] {
  const ids = [
    ...new Set(
      rules
        .filter(
          (r) =>
            r.countryCode === countryCode && r.employmentType === employmentType && r.regime,
        )
        .map((r) => r.regime as string),
    ),
  ];
  return ids
    .map((id) => selectRule(rules, countryCode, employmentType, taxYear, id))
    .filter((r): r is TaxRuleDoc => r !== undefined);
}

/** the conditions a rule is granted under; empty for a general regime */
export function eligibilityChecks(rule: TaxRuleDoc): EligibilityCheck[] {
  return rule.eligibility ?? [];
}

function checkStatus(
  check: EligibilityCheck,
  input: HouseholdInput,
  profile: EligibilityProfile,
): EligibilityCheckResult["status"] {
  switch (check.kind) {
    case "employmentType":
      return input.employmentType === check.employmentType ? "met" : "failed";
    case "maxYearsResident":
      if (profile.yearsResident === undefined) return "unknown";
      return profile.yearsResident < check.years ? "met" : "failed";
    case "notRecentlyResident":
      if (profile.recentlyResident === undefined) return "unknown";
      return profile.recentlyResident ? "failed" : "met";
    case "minimumGross":
      return input.grossAnnual >= check.amount ? "met" : "failed";
    case "maximumGross":
      return input.grossAnnual <= check.amount ? "met" : "failed";
    case "declared":
      if (profile.declared?.[check.id] === undefined) return "unknown";
      return profile.declared[check.id] ? "met" : "failed";
  }
}

/**
 * Adjudicates a regime's conditions against the visitor's answers. A failed
 * condition means ineligible; an unanswered one means unknown — never eligible.
 * This is a simplified reading of published conditions, not a determination by
 * a tax authority.
 */
export function checkEligibility(
  rule: TaxRuleDoc,
  input: HouseholdInput,
  profile: EligibilityProfile,
): EligibilityVerdict {
  const checks = eligibilityChecks(rule).map((c) => ({
    id: c.id,
    label: c.label,
    status: checkStatus(c, input, profile),
  }));

  const failed = checks.find((c) => c.status === "failed");
  if (failed) return { status: "ineligible", checks, reason: failed.label };

  const unknown = checks.find((c) => c.status === "unknown");
  if (unknown) return { status: "unknown", checks, reason: unknown.label };

  return { status: "eligible", checks };
}

export function calculate(rule: TaxRuleDoc, input: HouseholdInput): CountryResult {
  const fn = calculators[rule.regime ? `${rule.countryCode}:${rule.regime}` : rule.countryCode];
  if (!fn)
    throw new Error(
      `No calculator for ${rule.countryCode}${rule.regime ? ` regime ${rule.regime}` : ""}`,
    );
  return fn(rule, input);
}

/** numeric marginal rate on the primary earner's next unit of income */
export function marginalRate(rule: TaxRuleDoc, input: HouseholdInput, delta = 1000): number {
  const base = calculate(rule, input);
  const bumped = calculate(rule, { ...input, grossAnnual: input.grossAnnual + delta });
  return 1 - (bumped.netAnnual - base.netAnnual) / delta;
}
