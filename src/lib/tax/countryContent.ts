import { esScale, selectRegion } from "./engine";
import type {
  ATParams,
  CZParams,
  DEParams,
  ESBeckhamParams,
  ESParams,
  FRParams,
  ITParams,
  ITRegion,
  NLParams,
  NLRuling30Params,
  PLParams,
  PLRyczaltParams,
  PTIficiParams,
  PTParams,
  ROParams,
} from "./engine";
import type { Bracket, EmploymentType } from "./types";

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

function deZoneRows(p: DEParams): BracketRow[] {
  let lower = 0;
  return p.zones.map((z) => {
    const range =
      z.upTo === null ? `above ${eur(lower)}` : `${eur(lower)} – ${eur(z.upTo)}`;
    let rate: string;
    if (z.type === "zero") {
      rate = "0%";
    } else if (z.type === "quad") {
      const at = (x: number) => (2 * z.a * ((x - z.x0) / 10000) + z.b) / 10000;
      rate = `${pc(at(lower))} → ${pc(at(z.upTo ?? lower))} (progressive)`;
    } else {
      rate = pc(z.rate);
    }
    lower = z.upTo ?? lower;
    return { range, rate };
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

export const countryContent: Record<string, CountryContent> = {
  DE: {
    regionLabel: "Church tax",
    mechanism: {
      employee: [
        "Income tax follows the official §32a EStG formula: a tax-free basic allowance, two progressive zones where the marginal rate climbs smoothly from 14% to 42%, then flat 42% and 45% zones.",
        "Married couples are taxed with Ehegattensplitting: joint income is halved, taxed, and the tax doubled — a large saving when one spouse earns much more than the other.",
        "Children reduce taxable income through the child allowance (Kinderfreibetrag); social contributions (pension, health, care, unemployment) are capped by assessment ceilings.",
      ],
      self_employed: [
        "The self-employed pay the same §32a income tax formula but no mandatory pension or unemployment insurance — only health and long-term care insurance, self-paid at the full rate.",
        "Ehegattensplitting and the child allowance apply exactly as for employees.",
      ],
    },
    bracketTable: (params) => ({
      title: "Tax zones (§32a EStG)",
      rows: deZoneRows(params as DEParams),
      note: "Marginal rates; the formula applies them smoothly, not in steps.",
    }),
    parameters: (params, et, regionCode) => {
      const p = params as DEParams;
      const church = selectRegion(p.regions ?? [], regionCode);
      const rows: ParameterRow[] = [
        { label: "Child allowance (per child)", value: eur(p.childAllowancePerChild) },
      ];
      if (church && church.churchTaxRate > 0) {
        rows.push({
          label: "Church tax",
          value: `${pc(church.churchTaxRate)} of assessed income tax`,
        });
      }
      if (et === "employee") {
        rows.unshift({ label: "Employee lump-sum allowance", value: eur(p.employeeAllowance) });
        rows.push(
          { label: "Pension insurance", value: `${pc(p.social.pensionRate)} up to ${eur(p.social.pensionCeiling)}` },
          { label: "Unemployment insurance", value: pc(p.social.unemploymentRate) },
          { label: "Health insurance", value: `${pc(p.social.healthRate)} up to ${eur(p.social.healthCeiling)}` },
          { label: "Long-term care insurance", value: pc(p.social.careRate) },
          { label: "Employer social rate", value: pc(p.employerSocialRate) },
        );
      } else {
        rows.push({
          label: "Health + care insurance (self-paid)",
          value: `${pc(p.selfEmployed.healthCareRate)} up to ${eur(p.selfEmployed.healthCeiling)}`,
        });
      }
      return rows;
    },
  },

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

  ES: {
    regionLabel: "Autonomous community",
    mechanism: {
      employee: [
        "IRPF uses the combined state + regional scale. Instead of a tax-free bracket, Spain taxes the full base and then subtracts the tax computed on the personal and family minimum (mínimo personal y familiar) — €5,550 per adult plus rising amounts per child.",
        "Employees deduct social security and a flat €2,000 other-expenses deduction; joint filing adds a €3,400 reduction.",
        "Social security is a flat rate on gross up to a ceiling; the employer pays around 30% on top.",
      ],
      self_employed: [
        "Autónomos pay a monthly social security quota that depends on their net income tier (real-income system), plus IRPF on net income after a flat expense allowance.",
        "The personal and family minimums apply the same way as for employees.",
      ],
    },
    bracketTable: (params, _et, regionCode) => {
      const p = params as ESParams;
      const region = selectRegion(p.regions ?? [], regionCode);
      return {
        title: "IRPF scale (state + regional)",
        rows: bracketRows(esScale(p, regionCode), eur),
        note: `State scale combined with the autonomic scale of ${region?.name ?? "the default region"}.`,
      };
    },
    parameters: (params, et) => {
      const p = params as ESParams;
      const rows: ParameterRow[] = [
        { label: "Personal minimum", value: eur(p.personalMinimum) },
        {
          label: "Child minimums (1st…4th+)",
          value: p.childMinimums.map((m) => eur(m)).join(" / "),
        },
      ];
      if (et === "employee") {
        rows.push(
          { label: "Other-expenses deduction", value: eur(p.otherExpensesDeduction) },
          { label: "Employee social security", value: `${pc(p.employee.rate, 2)} up to ${eur(p.employee.ceilingAnnual)}` },
          { label: "Employer social security", value: `${pc(p.employerRate, 2)} up to ${eur(p.employerCeilingAnnual)}` },
        );
      } else {
        rows.push({
          label: "Flat expense allowance",
          value: pc(p.autonomo.expenseRate),
        });
      }
      return rows;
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
};

export interface RegimeContent {
  /** how this special regime works, in plain language */
  mechanism: string[];
  bracketTable: (params: unknown) => BracketTable | null;
  parameters: (params: unknown) => ParameterRow[];
}

/** per-regime explanations, keyed by the regime identifier on the rule */
export const regimeContent: Record<string, RegimeContent> = {
  beckham: {
    mechanism: [
      "Employment income is taxed at a flat 24% up to €600,000 and 47% above it, instead of the state plus autonomic progressive scale.",
      "The personal and family minimums, joint filing and the regional scale do not apply — every euro is taxed from the first one, so the regime only pays off above roughly €60,000.",
      "Social security is unchanged: the same contributions as any employee, and they are not deductible from the taxable base.",
    ],
    bracketTable: (params) => ({
      title: "Flat scale (régimen de impatriados)",
      rows: bracketRows((params as ESBeckhamParams).brackets, eur),
      note: "Applied to each person's employment income separately.",
    }),
    parameters: (params) => {
      const p = params as ESBeckhamParams;
      return [
        { label: "Social security (employee)", value: `${pc(p.employee.rate, 2)} up to ${eur(p.employee.ceilingAnnual)}` },
        { label: "Employer social rate", value: pc(p.employerRate) },
      ];
    },
  },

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
