import { selectRegion } from "./engine";
import type {
  ATParams,
  BEParams,
  BERegion,
  BGParams,
  CZParams,
  DKParams,
  DKRegion,
  EEParams,
  FRParams,
  IEParams,
  ISParams,
  ISRegion,
  ITParams,
  ITRegion,
  NLParams,
  NLRuling30Params,
  PLParams,
  PLRyczaltParams,
  PTIficiParams,
  PTParams,
  ROParams,
  SEParams,
  SERegion,
} from "./engine";
import type { Bracket, EmploymentType } from "./types";
import {
  countryContent as moduleCountryContent,
  regimeContent as moduleRegimeContent,
} from "./countries";

export interface BracketRow {
  range: string;
  rate: string;
}

export interface BracketTable {
  title: string;
  rows: BracketRow[];
  note?: string;
}

export interface ParameterRow {
  label: string;
  value: string;
}

const eur = (n: number) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);

const pln = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} zł`;

const czk = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} Kč`;

const ron = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} lei`;

const sek = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} kr`;

const dkk = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} kr.`;

const isk = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} kr.`;

const bgn = (n: number) =>
  `${new Intl.NumberFormat("en-IE", { maximumFractionDigits: 0 }).format(n)} лв`;

const pc = (r: number, digits = 1) => `${(r * 100).toFixed(digits).replace(/\.0+$/, "")}%`;

function bracketRows(brackets: Bracket[], fmtAmount: (n: number) => string): BracketRow[] {
  let lower = 0;
  return brackets.map((b) => {
    const range =
      b.upTo === null
        ? `above ${fmtAmount(lower)}`
        : `${fmtAmount(lower)} – ${fmtAmount(b.upTo)}`;
    lower = b.upTo ?? lower;
    return { range, rate: pc(b.rate) };
  });
}

export interface CountryContent {
  /** how this country's system works, in plain language */
  mechanism: Record<EmploymentType, string[]>;
  /** what this country's region options mean, as a form label */
  regionLabel?: string;
  bracketTable: (
    params: unknown,
    employmentType: EmploymentType,
    regionCode?: string,
  ) => BracketTable | null;
  parameters: (
    params: unknown,
    employmentType: EmploymentType,
    regionCode?: string,
  ) => ParameterRow[];
}

const legacyCountryContent: Record<string, CountryContent> = {
  FR: {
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

  PT: {
    mechanism: {
      employee: [
        "IRS uses a progressive scale. Employees deduct the dedução específica — the higher of the fixed amount and their own social security contributions.",
        "Married couples are taxed with the quociente conjugal: joint taxable income is halved, taxed, and doubled. Each child gives a fixed tax credit.",
        "Employee social security is 11% of gross; the employer pays 23.75% on top.",
      ],
      self_employed: [
        "Independent workers under the simplified regime are taxed on 75% of income (the 0.75 coefficient); social security is an effective rate on gross.",
        "The quociente conjugal and child credit apply the same way as for employees.",
      ],
    },
    bracketTable: (params) => ({
      title: "IRS scale",
      rows: bracketRows((params as PTParams).brackets, eur),
    }),
    parameters: (params, et) => {
      const p = params as PTParams;
      if (et === "self_employed") {
        return [
          { label: "Taxable coefficient (simplified regime)", value: pc(p.selfEmployed.taxableCoefficient) },
          { label: "Social security (effective)", value: pc(p.selfEmployed.socialEffectiveRate, 2) },
          { label: "Child tax credit", value: eur(p.childCredit) },
        ];
      }
      return [
        { label: "Dedução específica (minimum)", value: eur(p.specificDeduction) },
        { label: "Employee social security", value: pc(p.employeeSocialRate) },
        { label: "Employer social security", value: pc(p.employerRate, 2) },
        { label: "Child tax credit", value: eur(p.childCredit) },
      ];
    },
  },

  NL: {
    mechanism: {
      employee: [
        "Box 1 income tax has three brackets, but the real shape comes from two credits: the general tax credit (algemene heffingskorting), which phases out with income, and the labour tax credit (arbeidskorting), which builds up and then phases out.",
        "The Netherlands taxes individuals — marriage does not change the household's total tax, and there is no child-driven income tax relief in this model.",
        "Employee social insurance is folded into the first bracket's rate; the employer pays insurance premiums on top.",
      ],
      self_employed: [
        "The self-employed deduct the entrepreneur allowance (zelfstandigenaftrek) and the SME profit exemption before the same box 1 brackets and credits.",
        "They pay the income-related Zvw health contribution themselves; there is no mandatory pension or unemployment insurance.",
      ],
    },
    bracketTable: (params) => ({
      title: "Box 1 brackets",
      rows: bracketRows((params as NLParams).brackets, eur),
      note: "Credits (general + labour) are subtracted after applying the brackets.",
    }),
    parameters: (params, et) => {
      const p = params as NLParams;
      const rows: ParameterRow[] = [
        {
          label: "General tax credit",
          value: `max ${eur(p.generalCredit.max)}, phases out from ${eur(p.generalCredit.phaseOutFrom)}`,
        },
      ];
      if (et === "employee") {
        rows.push({
          label: "Employer premiums",
          value: `${pc(p.employerRate, 1)} up to ${eur(p.employerRateCeiling)}`,
        });
      } else {
        rows.push(
          { label: "Entrepreneur allowance", value: eur(p.selfEmployed.entrepreneurDeduction) },
          { label: "SME profit exemption", value: pc(p.selfEmployed.profitExemptionRate, 2) },
          { label: "Zvw health contribution", value: `${pc(p.selfEmployed.zvwRate, 2)} up to ${eur(p.selfEmployed.zvwCeiling)}` },
        );
      }
      return rows;
    },
  },

  PL: {
    mechanism: {
      employee: [
        "Employees are taxed on the skala podatkowa: 12% and 32%, with a tax-reducing amount of 3,600 zł (equivalent to a 30,000 zł tax-free amount).",
        "Married couples can file jointly (income halved, taxed, doubled) and each child gives a tax credit.",
        "ZUS social contributions (13.71%) come off gross first — the pension/disability part is capped at the 30-krotność ceiling — and the 9% health contribution is not deductible from tax.",
      ],
      self_employed: [
        "Modeled as the linear 19% regime (podatek liniowy) common for B2B contractors: flat 19% on income after flat ZUS contributions and a limited health-contribution deduction.",
        "The linear regime has no tax-free amount, no child credit, and no joint filing — the skala can be better at low incomes.",
      ],
    },
    bracketTable: (params, et) =>
      et === "employee"
        ? {
            title: "Skala podatkowa",
            rows: bracketRows((params as PLParams).employee.brackets, pln),
            note: "Before the 3,600 zł tax-reducing amount.",
          }
        : {
            title: "Linear regime",
            rows: [{ range: "all income", rate: pc((params as PLParams).linear.rate) }],
          },
    parameters: (params, et) => {
      const p = params as PLParams;
      if (et === "self_employed") {
        return [
          { label: "ZUS contributions (flat, annual)", value: pln(p.linear.zusAnnual) },
          { label: "Health contribution", value: `${pc(p.linear.healthRate)} of income after ZUS` },
          { label: "Health deductible up to", value: pln(p.linear.healthDeductibleLimit) },
        ];
      }
      return [
        { label: "Employee ZUS", value: pc(p.employee.zusRate, 2) },
        { label: "Pension/disability ceiling (30-krotność)", value: pln(p.employee.zusPensionDisabilityCeiling) },
        { label: "Health contribution", value: `${pc(p.employee.healthRate)} (not deductible)` },
        { label: "Tax-reducing amount", value: pln(p.employee.taxReducing) },
        {
          label: "Child credits (1st…4th+)",
          value: p.employee.childCredits.map((c) => pln(c)).join(" / "),
        },
        { label: "Employer ZUS", value: `≈ ${pc(p.employerRate, 1)}` },
      ];
    },
  },

  IT: {
    regionLabel: "Region (surcharges)",
    mechanism: {
      employee: [
        "IRPEF runs on three brackets — 23%, 35% and 43% — applied to income after INPS contributions, which come off the gross first.",
        "The detrazione da lavoro dipendente is a tax credit that shrinks as income rises and reaches zero at €50,000, which is what makes low Italian salaries taxed far more lightly than the headline 23% suggests.",
        "On top of IRPEF sit a regional and a municipal surcharge, worth one to four points depending on where you live — pick a region to see its own rates.",
        "There is no joint filing: a couple is two separate assessments, and support for children arrives as the Assegno Unico benefit rather than through the tax return.",
      ],
      self_employed: [
        "The ordinary regime taxes professional income on the same IRPEF scale after the Gestione Separata contribution, without the employment credit.",
        "The regime forfettario — a 5% or 15% substitute tax for small revenues — is not modeled here, and is usually far better for those who qualify.",
      ],
    },
    bracketTable: (params) => ({
      title: "IRPEF brackets",
      rows: bracketRows((params as ITParams).brackets, eur),
      note: "Applied to income after social contributions.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as ITParams;
      const region = selectRegion((p.regions ?? []) as ITRegion[], regionCode);
      const rows: ParameterRow[] = [];
      if (et === "employee") {
        rows.push(
          { label: "INPS (employee)", value: pc(p.employeeSocialRate, 2) },
          { label: "Employment credit (maximum)", value: eur(p.employmentCredit[0].fixed) },
          { label: "Employment credit ends at", value: eur(50000) },
          { label: "Employer contributions", value: `≈ ${pc(p.employerRate)}` },
        );
      } else {
        rows.push({ label: "Gestione separata", value: pc(p.selfEmployed.socialRate, 2) });
      }
      if (region) {
        rows.push(
          { label: `Regional surcharge (${region.name})`, value: pc(region.regionalRate, 2) },
          { label: "Municipal surcharge", value: pc(region.municipalRate, 2) },
        );
      }
      return rows;
    },
  },

  AT: {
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

  CZ: {
    mechanism: {
      employee: [
        "Two rates only: 15% on the tax base and 23% above 36× the average wage. The base is gross pay — the notorious super-gross base was abolished in 2021.",
        "Everyone gets the sleva na poplatníka, a flat credit of 30,840 Kč off the tax itself, which exempts modest incomes entirely.",
        "Children add further credits, rising with each child; social insurance is capped at 48× the average wage while health insurance is not capped at all.",
      ],
      self_employed: [
        "Modeled as a trade with 60% lump-sum expenses: only 40% of revenue is profit, and contributions are charged on a fraction of that profit again.",
        "That double reduction is why Czech contracting is taxed so lightly compared with employment; the paušální daň regime is not modeled here.",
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
          { label: "Lump-sum expenses", value: pc(p.selfEmployed.expenseRate) },
          { label: "Social insurance", value: `${pc(p.selfEmployed.socialRate, 1)} of ${pc(p.selfEmployed.socialBaseShare)} of profit` },
          { label: "Health insurance", value: `${pc(p.selfEmployed.healthRate, 1)} of ${pc(p.selfEmployed.healthBaseShare)} of profit` },
          { label: "Personal credit", value: czk(p.personalCredit) },
        ];
      }
      return [
        { label: "Social insurance (employee)", value: `${pc(p.employeeSocialRate, 1)} up to ${czk(p.socialCeiling)}` },
        { label: "Health insurance (employee)", value: pc(p.employeeHealthRate, 1) },
        { label: "Personal credit", value: czk(p.personalCredit) },
        { label: "Child credits (1st / 2nd / 3rd+)", value: p.childCredits.map(czk).join(" / ") },
        { label: "Employer contributions", value: pc(p.employerSocialRate + p.employerHealthRate, 1) },
      ];
    },
  },

  RO: {
    mechanism: {
      employee: [
        "A single 10% rate on income after contributions — but the contributions are where the money goes: 25% pension and 10% health, both paid by the employee.",
        "That structure gives Romania a low headline rate and an employee burden of about 41% all the same, while the employer pays only the 2.25% work-insurance contribution.",
        "The personal deduction, which tapers with income and dependants, is not modeled, so low incomes are shown slightly worse than they are.",
      ],
      self_employed: [
        "A PFA pays the same 10% on income after contributions, but the pension contribution is charged on a fixed base of 12 or 24 minimum wages rather than on actual income.",
        "That makes the effective rate fall as income rises — the opposite shape to a progressive system.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income", rate: pc((params as ROParams).rate) }],
      note: "Applied after pension and health contributions.",
    }),
    parameters: (params, et) => {
      const p = params as ROParams;
      if (et === "self_employed") {
        return [
          { label: "Pension (CAS)", value: `${pc(p.selfEmployed.casRate)} of 12 or 24 minimum wages` },
          { label: "Health (CASS)", value: pc(p.selfEmployed.cassRate) },
          { label: "Minimum wage", value: `${ron(p.selfEmployed.minimumWageMonthly)} / month` },
        ];
      }
      return [
        { label: "Pension (CAS)", value: pc(p.casRate) },
        { label: "Health (CASS)", value: pc(p.cassRate) },
        { label: "Income tax", value: pc(p.rate) },
        { label: "Employer contribution (CAM)", value: pc(p.employerRate, 2) },
      ];
    },
  },

  IE: {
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

  BE: {
    regionLabel: "Municipal surcharge",
    mechanism: {
      employee: [
        "Belgium reaches its top 50% rate at under €50,000, which is why it sits at the heavy end of almost every comparison.",
        "Before tax, 13.07% social security and a lump-sum professional expense deduction of 30% come off, and the tax-free allowance is granted as a credit at the lowest bracket rate.",
        "A single-earner couple benefits from the quotient conjugal: up to 30% of the earner's income is taxed in the other spouse's hands, capped.",
        "Every municipality adds a surcharge on top of the federal tax — typically 6–9%.",
      ],
      self_employed: [
        "The self-employed pay the same scale after social contributions at their own rate, which is capped at a ceiling rather than charged on all income.",
        "Real business expenses, which most independents deduct instead of the lump sum, are not modeled here.",
      ],
    },
    bracketTable: (params) => ({
      title: "Federal brackets",
      rows: bracketRows((params as BEParams).brackets, eur),
      note: "Before the municipal surcharge and the tax-free allowance.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as BEParams;
      const region = selectRegion((p.regions ?? []) as BERegion[], regionCode);
      return [
        { label: "Tax-free allowance", value: eur(p.taxFreeAllowance) },
        { label: "Child supplements (1st…4th+)", value: p.childAllowance.map(eur).join(" / ") },
        {
          label: et === "employee" ? "Social security (employee)" : "Social contributions",
          value: et === "employee" ? pc(p.socialRate, 2) : pc(p.selfEmployed.socialRate, 1),
        },
        {
          label: "Professional expenses",
          value: `${pc(p.professionalExpenses.rate)} up to ${eur(p.professionalExpenses.cap)}`,
        },
        {
          label: "Marital quotient",
          value: `${pc(p.maritalQuotient.rate)} up to ${eur(p.maritalQuotient.cap)}`,
        },
        ...(region ? [{ label: `Municipal surcharge (${region.name})`, value: pc(region.municipalRate) }] : []),
        ...(et === "employee" ? [{ label: "Employer contributions", value: `≈ ${pc(p.employerRate)}` }] : []),
      ];
    },
  },

  SE: {
    regionLabel: "Municipality",
    mechanism: {
      employee: [
        "Most Swedish income tax is municipal and roughly flat — around 32%, varying by a few points between municipalities.",
        "The state adds 20% only on income above the threshold, so the marginal rate jumps sharply at one point and is flat either side of it.",
        "Two things soften the flat rate at the bottom: the grundavdrag, a basic allowance that shrinks as income rises, and the jobbskatteavdrag, a credit on earned income that is withdrawn again at the top.",
        "Employer contributions of 31.42% sit on top of gross and are where much of Sweden's tax actually lands.",
      ],
      self_employed: [
        "A sole trader pays egenavgifter on profit instead of employer contributions, then the same municipal and state tax.",
        "The profit-smoothing funds that most Swedish sole traders use are not modeled here.",
      ],
    },
    bracketTable: (params, et, regionCode) => {
      const p = params as SEParams;
      const region = selectRegion((p.regions ?? []) as SERegion[], regionCode);
      return {
        title: "Rates",
        rows: [
          { range: `municipal (${region?.name ?? "average"})`, rate: pc(region?.municipalRate ?? 0, 2) },
          { range: `state tax above ${sek(p.stateThreshold)}`, rate: pc(p.stateRate) },
        ],
        note: "Municipal tax applies after the grundavdrag; state tax applies to earned income.",
      };
    },
    parameters: (params, et) => {
      const p = params as SEParams;
      return [
        { label: "State tax threshold", value: sek(p.stateThreshold) },
        {
          label: "Grundavdrag",
          value: `${sek(p.basicAllowance.max)} falling to ${sek(p.basicAllowance.min)}`,
        },
        { label: "Jobbskatteavdrag (max)", value: sek(p.jobTaxCredit.cap) },
        ...(et === "employee"
          ? [{ label: "Employer contributions", value: pc(p.employerRate, 2) }]
          : [{ label: "Egenavgifter", value: pc(p.selfEmployed.socialRate, 2) }]),
      ];
    },
  },

  DK: {
    regionLabel: "Municipality & church",
    mechanism: {
      employee: [
        "The 8% labour market contribution comes off the top of gross pay before anything else; every other Danish tax is charged on what is left.",
        "Municipal tax of roughly 25% does most of the work, with a 12.01% bottom-bracket state tax on top and a 15% top-bracket tax above the threshold.",
        "The personal allowance and the employment allowance reduce what is taxed, and a statutory ceiling caps the combined rate.",
        "Church tax is paid only by members of the Folkekirke; employer costs are famously near zero, which is the flip side of the high employee burden.",
      ],
      self_employed: [
        "Business profit is taxed on the same scales but carries no labour market contribution or employment allowance in this model.",
        "The virksomhedsordning, which most Danish sole traders use to defer and smooth tax, is not modeled.",
      ],
    },
    bracketTable: (params, et, regionCode) => {
      const p = params as DKParams;
      const region = selectRegion((p.regions ?? []) as DKRegion[], regionCode);
      return {
        title: "Rates",
        rows: [
          { range: "labour market contribution (on gross)", rate: pc(p.labourMarketRate) },
          { range: `municipal (${region?.name ?? "average"})`, rate: pc(region?.municipalRate ?? 0, 2) },
          { range: "bottom-bracket state tax", rate: pc(p.bottomRate, 2) },
          { range: `top-bracket tax above ${dkk(p.topThreshold)}`, rate: pc(p.topRate) },
        ],
        note: `Combined tax is capped at ${pc(p.taxCeiling, 2)}.`,
      };
    },
    parameters: (params) => {
      const p = params as DKParams;
      return [
        { label: "Personal allowance", value: dkk(p.personalAllowance) },
        {
          label: "Employment allowance",
          value: `${pc(p.employmentAllowance.rate, 1)} up to ${dkk(p.employmentAllowance.cap)}`,
        },
        { label: "Tax ceiling", value: pc(p.taxCeiling, 2) },
        { label: "Employer cost on top", value: `${dkk(p.employerAnnual)} per year (ATP)` },
      ];
    },
  },

  BG: {
    mechanism: {
      employee: [
        "One rate: 10% of income after contributions, the lowest headline rate in the European Union.",
        "Employee social and health contributions of 13.78% are capped at the maximum insurable income, so the effective rate falls as pay rises — the opposite of a progressive system.",
        "Children give a deduction from the annual taxable base, claimed once per household and worth several hundred lev per child.",
      ],
      self_employed: [
        "Liberal professions deduct 25% of revenue as statutory expenses before tax and contributions, leaving an effective rate well below 10%.",
        "Contributions are paid on a declared base up to the same ceiling.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income", rate: pc((params as BGParams).rate) }],
      note: "Applied after social and health contributions.",
    }),
    parameters: (params, et) => {
      const p = params as BGParams;
      return [
        {
          label: et === "employee" ? "Social & health (employee)" : "Self-insured contributions",
          value: pc(et === "employee" ? p.employeeSocialRate : p.selfEmployed.socialRate, 2),
        },
        { label: "Maximum insurable income", value: `${bgn(p.socialCeilingMonthly)} / month` },
        { label: "Child relief (1st / 2nd / 3rd+)", value: p.childRelief.map(bgn).join(" / ") },
        ...(et === "employee"
          ? [{ label: "Employer contributions", value: pc(p.employerRate, 2) }]
          : [{ label: "Statutory expenses", value: pc(p.selfEmployed.expenseRate) }]),
      ];
    },
  },

  IS: {
    regionLabel: "Municipality",
    mechanism: {
      employee: [
        "An Icelandic payslip charges two taxes on the same base: útsvar, a flat municipal rate of around 14.7%, and tekjuskattur, the state's three-band scale on top of it.",
        "Because the municipal part is flat and only the state part is banded, the combined rate steps from about 31.5% to 38% to 46.3% — and moving municipality shifts the whole ladder by a fraction of a point rather than changing its shape.",
        "The persónuafsláttur, a personal credit of ISK 824,292 a year, is then subtracted from the computed tax. At ordinary salaries it is the single largest item on the payslip, and it is why Iceland's effective rate is far below its headline rates.",
        "The mandatory 4% pension contribution comes off before tax. A married person's unused credit passes to their spouse, which is the only thing marriage changes here.",
      ],
      self_employed: [
        "A sole trader must calculate their own remuneration — reiknað endurgjald — and pay contributions on it as though they were both employer and employee.",
        "That means the 4% employee pension, the 11.5% employer pension and tryggingagjald together, before the same tax ladder and the same personal credit apply.",
      ],
    },
    bracketTable: (params, et, regionCode) => {
      const p = params as ISParams;
      const region = selectRegion((p.regions ?? []) as ISRegion[], regionCode);
      const municipal = region?.municipalRate ?? 0;
      let lower = 0;
      const rows = p.stateBands.map((b) => {
        const range =
          b.upTo === null ? `above ${isk(lower)}` : `${isk(lower)} – ${isk(b.upTo)}`;
        lower = b.upTo ?? lower;
        return { range, rate: `${pc(b.rate + municipal, 2)} (state ${pc(b.rate, 2)})` };
      });
      return {
        title: `Combined rate — ${region?.name ?? "national average"}`,
        rows,
        note: "Municipal útsvar is flat across the whole base; only the state part is banded. The personal credit is subtracted from the total.",
      };
    },
    parameters: (params, et, regionCode) => {
      const p = params as ISParams;
      const region = selectRegion((p.regions ?? []) as ISRegion[], regionCode);
      return [
        { label: "Persónuafsláttur (annual credit)", value: isk(p.personalCredit) },
        { label: "Útsvar", value: pc(region?.municipalRate ?? 0, 2) },
        ...(et === "employee"
          ? [
              { label: "Pension contribution", value: pc(p.pensionRate) },
              { label: "Employer pension", value: pc(p.employerPensionRate, 1) },
              { label: "Tryggingagjald", value: pc(p.employerSocialRate, 2) },
            ]
          : [{ label: "Contributions on calculated remuneration", value: pc(p.selfEmployed.contributionRate, 2) }]),
      ];
    },
  },
  EE: {
    mechanism: {
      employee: [
        "A single 22% rate, raised from 20% in 2025, on income after the basic exemption.",
        "The basic exemption is the only progressive element: worth €7,848 a year at low incomes, it tapers to nothing between €14,400 and €25,200, which produces a steep effective marginal rate in that band.",
        "The employee pays only unemployment insurance and the funded-pension contribution; the 33% social tax is an employer cost, which is why Estonian employer cost is high and employee deductions are small.",
      ],
      self_employed: [
        "A sole trader pays the 33% social tax personally on business income, then 22% income tax on what remains.",
        "That makes the self-employed burden markedly heavier than the employee's, before any business expenses.",
      ],
    },
    bracketTable: (params) => ({
      title: "Income tax rate",
      rows: [{ range: "all income above the basic exemption", rate: pc((params as EEParams).rate) }],
    }),
    parameters: (params, et) => {
      const p = params as EEParams;
      return [
        { label: "Basic exemption (maximum)", value: eur(p.basicExemption.max) },
        {
          label: "Exemption tapers between",
          value: `${eur(p.basicExemption.phaseOutFrom)} and ${eur(p.basicExemption.phaseOutTo)}`,
        },
        ...(et === "employee"
          ? [
              { label: "Unemployment insurance", value: pc(p.unemploymentRate, 1) },
              { label: "Funded pension", value: pc(p.pensionRate) },
              { label: "Employer social tax", value: pc(p.employerSocialRate, 1) },
            ]
          : [{ label: "Social tax (self-paid)", value: pc(p.selfEmployed.socialRate) }]),
      ];
    },
  },
};

export interface RegimeContent {
  /** how this special regime works, in plain language */
  mechanism: string[];
  bracketTable: (params: unknown) => BracketTable | null;
  parameters: (params: unknown) => ParameterRow[];
}

/** per-regime explanations, keyed by the regime identifier on the rule */
const legacyRegimeContent: Record<string, RegimeContent> = {
  ifici: {
    mechanism: [
      "Eligible employment income is taxed at a flat 20% instead of the progressive IRS scale, which tops out at 48%.",
      "The dedução específica, the child credit and the quociente conjugal do not apply — the flat rate replaces the whole computation.",
      "Social security is unchanged at the standard employee rate.",
    ],
    bracketTable: (params) => ({
      title: "Flat rate (IFICI)",
      rows: [{ range: "all eligible employment income", rate: pc((params as PTIficiParams).flatRate) }],
    }),
    parameters: (params) => {
      const p = params as PTIficiParams;
      return [
        { label: "Flat rate on eligible income", value: pc(p.flatRate) },
        { label: "Social security (employee)", value: pc(p.employeeSocialRate) },
        { label: "Employer social rate", value: pc(p.employerRate) },
      ];
    },
  },

  ruling30: {
    mechanism: [
      "Up to 30% of the salary is paid as a tax-free allowance for extraterritorial costs; only the remaining 70% is taxed in box 1.",
      "The exemption is capped: 30% is taken of salary up to the WNT norm, so the benefit stops growing above that ceiling.",
      "Because the taxable salary falls, the general and labour tax credits are recomputed on the lower figure — part of the benefit is given back through credit phase-out.",
      "The employer pays the same gross salary either way; the ruling reallocates it rather than reducing it.",
    ],
    bracketTable: (params) => ({
      title: "Box 1 scale (applied to the taxed 70%)",
      rows: bracketRows((params as NLRuling30Params).brackets, eur),
    }),
    parameters: (params) => {
      const p = params as NLRuling30Params;
      return [
        { label: "Tax-free share of salary", value: pc(p.ruling.exemptRate) },
        { label: "Capped at salary of", value: eur(p.ruling.salaryCap) },
        { label: "Maximum tax-free amount", value: eur(p.ruling.salaryCap * p.ruling.exemptRate) },
        { label: "Minimum taxable salary required", value: eur(p.ruling.minimumTaxableSalary) },
        { label: "Employer social rate", value: pc(p.employerRate) },
      ];
    },
  },

  ryczalt: {
    mechanism: [
      "Tax is a flat 12% of revenue for IT services — business costs are not deductible, which is why the regime suits contractors with few expenses.",
      "ZUS contributions are the same flat annual amount as the linear regime and are deducted from revenue before the rate applies.",
      "The health contribution is a fixed monthly amount that steps up at two revenue thresholds; half of what is paid is deductible from revenue.",
      "There is no tax-free amount, no child credit and no joint filing.",
    ],
    bracketTable: (params) => {
      const p = params as PLRyczaltParams;
      let lower = 0;
      return {
        title: "Health contribution by annual revenue",
        rows: p.healthTiers.map((t) => {
          const range =
            t.upToRevenue === null
              ? `above ${pln(lower)}`
              : `${pln(lower)} – ${pln(t.upToRevenue)}`;
          lower = t.upToRevenue ?? lower;
          return { range, rate: `${pln(t.monthly)} / month` };
        }),
        note: "Half of the health contribution is deductible from revenue.",
      };
    },
    parameters: (params) => {
      const p = params as PLRyczaltParams;
      return [
        { label: "Rate on revenue (IT services)", value: pc(p.rate) },
        { label: "ZUS contributions (flat, annual)", value: pln(p.zusAnnual) },
        { label: "Health contribution deductible", value: pc(p.healthDeductibleShare) },
      ];
    },
  },
};

// countries still awaiting their own module; the registry is the destination
export const countryContent: Record<string, CountryContent> = {
  ...legacyCountryContent,
  ...moduleCountryContent,
};

export const regimeContent: Record<string, RegimeContent> = {
  ...legacyRegimeContent,
  ...moduleRegimeContent,
};
