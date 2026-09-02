import { progressiveTax, selectRegion } from "../brackets";
import type { Bracket, RegionOption, RuleSeed } from "../types";
import {
  COMMON_ASSUMPTIONS,
  municipalNote,
  perPerson,
  type PersonContext,
} from "./common";
import { isk, pc } from "./format";
import { bothTypes, priorYearVerified } from "./history";
import type { CountryModule } from "./types";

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

function assessIS(p: ISParams, { gross, employmentType, region }: PersonContext<ISRegion>) {
  if (gross <= 0) return { pension: 0, base: 0, gross: 0, tax: 0, credit: 0, unused: p.personalCredit };
  const self = employmentType === "self_employed";
  const pension = gross * (self ? p.selfEmployed.contributionRate : p.pensionRate);
  const base = Math.max(0, gross - pension);
  const assessed = progressiveTax(p.stateBands, base) + base * (region?.municipalRate ?? 0);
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

const calcIS = perPerson({
  assess: assessIS,
  // Whatever one spouse cannot use passes to the other, which is the only thing
  // marriage changes about an Icelandic assessment. Anyone with tax left to pay
  // has already spent their whole credit, so the transfer only runs one way —
  // and a lone assessment can only inherit its own unused credit, which is none.
  adjust: (people) => {
    let spare = people.reduce((a, x) => a + x.unused, 0);
    return people.map((person) => {
      const extra = Math.min(person.tax, Math.max(0, spare - person.unused));
      spare -= extra;
      return { ...person, tax: person.tax - extra, credit: person.credit + extra };
    });
  },
  household: (p, { grossTotal, employmentType, total }) => {
    const pension = total((x) => x.pension);
    return {
      incomeTax: total((x) => x.tax),
      contributions: [
        {
          name:
            employmentType === "employee"
              ? "Lífeyrissjóður (4%)"
              : "Lífeyrissjóður & tryggingagjald (self-employed)",
          amount: pension,
        },
      ],
      employerCost: grossTotal * (1 + p.employerPensionRate + p.employerSocialRate),
      steps: [
        { label: "Pension contribution", amount: pension, kind: "deduction" },
        { label: "Taxable income", amount: total((x) => x.base) },
        { label: "Persónuafsláttur", amount: -total((x) => x.credit) || 0 },
      ],
    };
  },
});

const isRegions: ISRegion[] = [
  {
    code: "AVG",
    // the weighted average, which is also the rate the published withholding
    // percentages are built on: 16.55 + 14.94 is the 31.49% Skatturinn prints
    name: "National average (14.94%)",
    default: true,
    municipalRate: 0.1494,
  },
  {
    code: "RVK",
    name: "Reykjavík (14.97%)",
    municipalRate: 0.1497,
    note: municipalNote("Reykjavík", "Útsvar at the statutory maximum"),
  },
  {
    code: "LOW",
    name: "Lowest municipal rate (12.44%)",
    municipalRate: 0.1244,
    note: municipalNote(
      "Fljótsdalshreppur, the one municipality charging the statutory minimum",
      "Útsvar at the lowest rate any municipality levies",
    ),
  },
];

const isParams: ISParams = {
  // The state part only; útsvar is added to every band at the region's flat
  // rate. Adding the average útsvar back gives 31.49%, 37.99% and 46.29%,
  // which are the three withholding percentages Skatturinn publishes — so the
  // split is checkable against the total even where nobody prints the split.
  stateBands: [
    { upTo: 5664060, rate: 0.1655 },
    { upTo: 15901524, rate: 0.2305 },
    { upTo: null, rate: 0.3135 },
  ],
  // the published annual figure, which is four krónur short of twelve times
  // the published monthly one
  personalCredit: 824288,
  pensionRate: 0.04,
  employerPensionRate: 0.115,
  employerSocialRate: 0.0635,
  selfEmployed: { contributionRate: 0.2185 },
  regions: isRegions,
};

const isRegions2024: ISRegion[] = isRegions.map((r) =>
  // only the weighted average moved: the standard rate and the lowest any
  // municipality levied stood in 2024 where they stand now
  r.code === "AVG" ? { ...r, name: "National average (14.93%)", municipalRate: 0.1493 } : r,
);

// Only three things moved between the two years: the two band thresholds, the
// credit, and one hundredth of a point of average útsvar. The state rates
// themselves stood still, so the published withholding percentages went from
// 31.48/37.98/46.28 to 31.49/37.99/46.29 on the útsvar alone.
const isParams2024: ISParams = {
  ...isParams,
  stateBands: [
    { upTo: 5353632, rate: 0.1655 },
    { upTo: 15030012, rate: 0.2305 },
    { upTo: null, rate: 0.3135 },
  ],
  personalCredit: 779112,
  regions: isRegions2024,
};

// The three withholding percentages including average útsvar, on monthly
// thresholds: 472.005 and 1.325.127, which are the annual bands below over
// twelve. Skatturinn keeps a page per year, so 2024's sibling is its twin.
const SOURCE = {
  sourceName: "Skatturinn — skattþrep í staðgreiðslu 2025",
  sourceUrl: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2025/",
};

const rules2025: RuleSeed[] = [
  {
    countryCode: "IS",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Launþegi (tekjuskattur og útsvar)",
    params: isParams,
    ...SOURCE,
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Municipal útsvar defaults to the national average and is charged flat on the whole base; picking a municipality applies its own rate, and rates range from roughly 12.4% to the statutory maximum of 14.97%.",
      "The persónuafsláttur is applied as an annual credit against computed tax with a floor of zero; its month-by-month carry-forward, which matters only for irregular income, is not modeled.",
      "A married person's unused personal credit transfers in full to their spouse; no other part of the assessment is joint.",
      "The mandatory 4% employee pension contribution is deducted before tax. The voluntary 2–4% supplementary contribution and its employer match, which most employees take, are not modeled and would lower taxable income further.",
      "Employer cost is the 11.5% pension contribution plus tryggingagjald at 6.35%.",
      "Barnabætur, the child benefit Skatturinn pays out, is a transfer outside the income tax and is not counted.",
      "Figures are in Icelandic krónur.",
    ],
  },
  {
    countryCode: "IS",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Sjálfstætt starfandi (reiknað endurgjald)",
    params: isParams,
    ...SOURCE,
    status: "verified",
    verifiedAt: "2026-08-28",
    assumptions: [
      ...COMMON_ASSUMPTIONS,
      "Gross is treated as the reiknað endurgjald, the remuneration a sole trader must calculate for themselves; the published minimum figures for each occupational category are not enforced.",
      "The 4% employee pension, the 11.5% employer pension and tryggingagjald at 6.35% are all charged on that remuneration and deducted before tax.",
      "Business expenses are not deducted.",
    ],
  },
];

export const IS: CountryModule = {
  country: { code: "IS", name: "Iceland", currency: "ISK", flag: "🇮🇸", active: true },
  calculator: calcIS,
  rules: [
    ...rules2025,
    ...priorYearVerified(rules2025, { "": isParams2024 }, {
      verifiedAt: "2026-08-31",
      // the year's own page, which is why the name has to move with the URL:
      // 446.136 and 1.252.501 a month at 31,48 / 37,98 / 46,28
      source: bothTypes({
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2024/",
        name: "Skatturinn — skattþrep í staðgreiðslu 2024",
      }),
    }),
  ],
  content: {
    regionLabel: "Municipality",
    mechanism: {
      employee: [
        "An Icelandic payslip charges two taxes on the same base: útsvar, a flat municipal rate of about 15%, and tekjuskattur, the state's three-band scale on top of it.",
        "Because the municipal part is flat and only the state part is banded, the combined rate steps from about 31.5% to 38% to 46.3% — and moving municipality shifts the whole ladder by a fraction of a point rather than changing its shape.",
        "The persónuafsláttur, a personal credit of ISK 824,288 a year in 2025, is then subtracted from the computed tax. At ordinary salaries it is the single largest item on the payslip, and it is why Iceland's effective rate is far below its headline rates.",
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
};
