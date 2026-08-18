import type { EligibilityCheck, ExchangeRateDoc } from "./types";

export const VERIFIED_AT = "2026-08-17";

const regionalScaleNote = (community: string) =>
  `Autonomic IRPF scale for ${community} (unchanged since 2023) reconstructed from the community's published table; not individually verified against an official calculator.`;

const churchTaxNote = (rate: string, where: string) =>
  `Church tax at ${rate} of assessed income tax (${where}); its deductibility as a Sonderausgabe is not modeled.`;

export const deChurchRegions = [
  { code: "NONE", name: "No church tax", default: true, churchTaxRate: 0 },
  {
    code: "CH8",
    name: "Church member — Bavaria / Baden-Württemberg (8%)",
    churchTaxRate: 0.08,
    note: churchTaxNote("8%", "Bavaria, Baden-Württemberg"),
  },
  {
    code: "CH9",
    name: "Church member — other states (9%)",
    churchTaxRate: 0.09,
    note: churchTaxNote("9%", "all states except Bavaria and Baden-Württemberg"),
  },
];

export const esRegions = [
  {
    code: "AVG",
    name: "National average (supplementary scale)",
    default: true,
    brackets: [
      { upTo: 12450, rate: 0.095 },
      { upTo: 20200, rate: 0.12 },
      { upTo: 35200, rate: 0.15 },
      { upTo: 60000, rate: 0.185 },
      { upTo: null, rate: 0.225 },
    ],
  },
  {
    code: "MD",
    name: "Madrid",
    note: regionalScaleNote("Madrid"),
    brackets: [
      { upTo: 13362.22, rate: 0.085 },
      { upTo: 19004.63, rate: 0.107 },
      { upTo: 35425.68, rate: 0.128 },
      { upTo: 57320.4, rate: 0.174 },
      { upTo: null, rate: 0.205 },
    ],
  },
  {
    code: "CT",
    name: "Catalonia",
    note: regionalScaleNote("Catalonia"),
    brackets: [
      { upTo: 12450, rate: 0.105 },
      { upTo: 17707.2, rate: 0.12 },
      { upTo: 21000, rate: 0.14 },
      { upTo: 33007.2, rate: 0.15 },
      { upTo: 53407.2, rate: 0.188 },
      { upTo: 90000, rate: 0.215 },
      { upTo: 120000, rate: 0.235 },
      { upTo: 175000, rate: 0.245 },
      { upTo: null, rate: 0.255 },
    ],
  },
  {
    code: "AN",
    name: "Andalusia",
    note: regionalScaleNote("Andalusia"),
    brackets: [
      { upTo: 13000, rate: 0.095 },
      { upTo: 21000, rate: 0.12 },
      { upTo: 35200, rate: 0.15 },
      { upTo: 50000, rate: 0.185 },
      { upTo: null, rate: 0.225 },
    ],
  },
];

const PRICE_LEVEL_SOURCE = {
  sourceName: "Eurostat — comparative price levels of final consumption (EU27 = 100)",
  sourceUrl: "https://ec.europa.eu/eurostat/databrowser/view/prc_ppp_ind/",
  referenceYear: 2024,
};

const RENT_SOURCE = {
  sourceName: "Numbeo — median asking rents for a furnished apartment",
  sourceUrl: "https://www.numbeo.com/cost-of-living/",
};

/** monthly EUR asking rents for a typical flat; market estimates, never quotes */
const rents = (
  capitalName: string,
  capital: [number, number, number],
  national: [number, number, number],
) => ({
  capitalName,
  capital: { 1: capital[0], 2: capital[1], 3: capital[2] },
  national: { 1: national[0], 2: national[1], 3: national[2] },
  ...RENT_SOURCE,
});

/** price levels are transcribed from the published Eurostat table, not yet re-verified */
export const costOfLiving = [
  {
    countryCode: "DE",
    priceLevel: 109.1,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Berlin", [1250, 1750, 2300], [900, 1250, 1600]),
  },
  {
    countryCode: "FR",
    priceLevel: 108.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Paris", [1350, 2000, 2700], [800, 1100, 1400]),
  },
  {
    countryCode: "ES",
    priceLevel: 91.4,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Madrid", [1250, 1750, 2300], [850, 1150, 1450]),
  },
  {
    countryCode: "PT",
    priceLevel: 88.9,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Lisbon", [1300, 1850, 2400], [850, 1150, 1450]),
  },
  {
    countryCode: "NL",
    priceLevel: 115.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Amsterdam", [1900, 2600, 3300], [1250, 1650, 2050]),
  },
  {
    countryCode: "PL",
    priceLevel: 60.4,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Warsaw", [900, 1250, 1650], [650, 900, 1150]),
  },
  {
    countryCode: "IT",
    priceLevel: 98.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Rome", [1200, 1700, 2200], [800, 1050, 1350]),
  },
  {
    countryCode: "AT",
    priceLevel: 113.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Vienna", [1100, 1500, 1900], [850, 1150, 1450]),
  },
  {
    countryCode: "CZ",
    priceLevel: 79.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Prague", [1000, 1350, 1750], [700, 950, 1200]),
  },
  {
    countryCode: "RO",
    priceLevel: 58.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Bucharest", [500, 700, 900], [350, 500, 650]),
  },
  {
    countryCode: "IE",
    priceLevel: 138.9,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Dublin", [2000, 2600, 3300], [1400, 1800, 2200]),
  },
  {
    countryCode: "BE",
    priceLevel: 111.7,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Brussels", [1100, 1450, 1850], [850, 1100, 1400]),
  },
  {
    countryCode: "SE",
    priceLevel: 118.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Stockholm", [1400, 1900, 2400], [950, 1250, 1600]),
  },
  {
    countryCode: "DK",
    priceLevel: 143.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Copenhagen", [1600, 2200, 2800], [1150, 1500, 1900]),
  },
  {
    countryCode: "BG",
    priceLevel: 54.6,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Sofia", [600, 850, 1100], [400, 550, 750]),
  },
  {
    countryCode: "EE",
    priceLevel: 84.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Tallinn", [700, 950, 1250], [500, 650, 850]),
  },
  {
    countryCode: "IS",
    priceLevel: 143.0,
    ...PRICE_LEVEL_SOURCE,
    rents: rents("Reykjavík", [1650, 2100, 2600], [1300, 1650, 2050]),
  },
];

export const countries = [
  { code: "DE", name: "Germany", currency: "EUR", flag: "🇩🇪", active: true },
  { code: "FR", name: "France", currency: "EUR", flag: "🇫🇷", active: true },
  { code: "ES", name: "Spain", currency: "EUR", flag: "🇪🇸", active: true },
  { code: "PT", name: "Portugal", currency: "EUR", flag: "🇵🇹", active: true },
  { code: "NL", name: "Netherlands", currency: "EUR", flag: "🇳🇱", active: true },
  { code: "PL", name: "Poland", currency: "PLN", flag: "🇵🇱", active: true },
  { code: "IT", name: "Italy", currency: "EUR", flag: "🇮🇹", active: true },
  { code: "AT", name: "Austria", currency: "EUR", flag: "🇦🇹", active: true },
  { code: "CZ", name: "Czechia", currency: "CZK", flag: "🇨🇿", active: true },
  { code: "RO", name: "Romania", currency: "RON", flag: "🇷🇴", active: true },
  { code: "IE", name: "Ireland", currency: "EUR", flag: "🇮🇪", active: true },
  { code: "BE", name: "Belgium", currency: "EUR", flag: "🇧🇪", active: true },
  { code: "SE", name: "Sweden", currency: "SEK", flag: "🇸🇪", active: true },
  { code: "DK", name: "Denmark", currency: "DKK", flag: "🇩🇰", active: true },
  { code: "BG", name: "Bulgaria", currency: "BGN", flag: "🇧🇬", active: true },
  { code: "EE", name: "Estonia", currency: "EUR", flag: "🇪🇪", active: true },
  { code: "IS", name: "Iceland", currency: "ISK", flag: "🇮🇸", active: true },
];

const FX_SOURCE = {
  sourceName: "European Central Bank reference rates",
  sourceUrl:
    "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
  verifiedAt: VERIFIED_AT,
};

/** units of the quoted currency per euro; every non-euro country needs one */
export const exchangeRates: ExchangeRateDoc[] = [
  { base: "EUR", quote: "PLN", rate: 4.26, ...FX_SOURCE },
  { base: "EUR", quote: "CZK", rate: 24.9, ...FX_SOURCE },
  { base: "EUR", quote: "RON", rate: 4.98, ...FX_SOURCE },
  { base: "EUR", quote: "SEK", rate: 11.35, ...FX_SOURCE },
  { base: "EUR", quote: "DKK", rate: 7.46, ...FX_SOURCE },
  { base: "EUR", quote: "BGN", rate: 1.95583, ...FX_SOURCE },
  { base: "EUR", quote: "ISK", rate: 142.2, ...FX_SOURCE },
];

/** the currencies a visitor may enter an income in */
export const currencies = [...new Set(countries.map((c) => c.currency))];

export const deParams = {
  zones: [
    { type: "zero", upTo: 12096 },
    { type: "quad", upTo: 17443, a: 932.3, b: 1400, c: 0, x0: 12096 },
    { type: "quad", upTo: 68480, a: 176.64, b: 2397, c: 1015.13, x0: 17443 },
    { type: "lin", upTo: 277825, rate: 0.42, minus: 10911.92 },
    { type: "lin", upTo: null, rate: 0.45, minus: 19246.67 },
  ],
  employeeAllowance: 1230,
  childAllowancePerChild: 9600,
  social: {
    pensionRate: 0.093,
    pensionCeiling: 96600,
    unemploymentRate: 0.013,
    healthRate: 0.0855,
    healthCeiling: 66150,
    careRate: 0.018,
  },
  employerSocialRate: 0.2095,
  selfEmployed: { healthCareRate: 0.207, healthCeiling: 66150 },
  regions: deChurchRegions,
};

export const frBase = {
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

export const esParams = {
  stateBrackets: [
    { upTo: 12450, rate: 0.095 },
    { upTo: 20200, rate: 0.12 },
    { upTo: 35200, rate: 0.15 },
    { upTo: 60000, rate: 0.185 },
    { upTo: 300000, rate: 0.225 },
    { upTo: null, rate: 0.245 },
  ],
  regions: esRegions,
  personalMinimum: 5550,
  childMinimums: [2400, 2700, 4000, 4500],
  otherExpensesDeduction: 2000,
  jointReduction: 3400,
  employee: { rate: 0.0648, ceilingAnnual: 58914 },
  employerRate: 0.313,
  employerCeilingAnnual: 58914,
  autonomo: {
    monthlyQuotaTiers: [
      { upToMonthlyNet: 670, quota: 200 },
      { upToMonthlyNet: 900, quota: 220 },
      { upToMonthlyNet: 1166.7, quota: 260 },
      { upToMonthlyNet: 1300, quota: 291 },
      { upToMonthlyNet: 1700, quota: 294 },
      { upToMonthlyNet: 1850, quota: 310 },
      { upToMonthlyNet: 2030, quota: 315 },
      { upToMonthlyNet: 2330, quota: 320 },
      { upToMonthlyNet: 2760, quota: 330 },
      { upToMonthlyNet: 3190, quota: 350 },
      { upToMonthlyNet: 3620, quota: 370 },
      { upToMonthlyNet: 4050, quota: 390 },
      { upToMonthlyNet: 6000, quota: 420 },
      { upToMonthlyNet: null, quota: 590 },
    ],
    expenseRate: 0.07,
  },
};

export const ptParams = {
  brackets: [
    { upTo: 8059, rate: 0.125 },
    { upTo: 12160, rate: 0.16 },
    { upTo: 17233, rate: 0.215 },
    { upTo: 22306, rate: 0.244 },
    { upTo: 28400, rate: 0.314 },
    { upTo: 41629, rate: 0.349 },
    { upTo: 44987, rate: 0.431 },
    { upTo: 83696, rate: 0.446 },
    { upTo: null, rate: 0.48 },
  ],
  specificDeduction: 4462.15,
  childCredit: 600,
  employeeSocialRate: 0.11,
  employerRate: 0.2375,
  selfEmployed: { taxableCoefficient: 0.75, socialEffectiveRate: 0.1498 },
};

export const nlParams = {
  brackets: [
    { upTo: 38441, rate: 0.3582 },
    { upTo: 76817, rate: 0.3748 },
    { upTo: null, rate: 0.495 },
  ],
  generalCredit: { max: 3068, phaseOutFrom: 28406, phaseOutRate: 0.06337 },
  labourCredit: {
    pieces: [
      { upTo: 12169, rate: 0.08053 },
      { upTo: 26288, rate: 0.3003 },
      { upTo: 43071, rate: 0.02258 },
      { upTo: 129078, rate: -0.0651 },
      { upTo: null, rate: 0 },
    ],
  },
  employerRate: 0.18,
  employerRateCeiling: 75864,
  selfEmployed: {
    entrepreneurDeduction: 2470,
    profitExemptionRate: 0.127,
    zvwRate: 0.0526,
    zvwCeiling: 75864,
  },
};

export const plParams = {
  employee: {
    zusRate: 0.1371,
    zusPensionDisabilityCeiling: 260190,
    zusPensionDisabilityRate: 0.1126,
    healthRate: 0.09,
    workCostsAnnual: 3000,
    brackets: [
      { upTo: 120000, rate: 0.12 },
      { upTo: null, rate: 0.32 },
    ],
    taxReducing: 3600,
    childCredits: [1112.04, 1112.04, 2000.04, 2700],
  },
  employerRate: 0.2048,
  linear: {
    rate: 0.19,
    zusAnnual: 21287.52,
    healthRate: 0.049,
    healthDeductibleLimit: 12900,
  },
};

export const deParams2024 = {
  zones: [
    { type: "zero", upTo: 11784 },
    { type: "quad", upTo: 17005, a: 954.8, b: 1400, c: 0, x0: 11784 },
    { type: "quad", upTo: 66760, a: 181.19, b: 2397, c: 991.21, x0: 17005 },
    { type: "lin", upTo: 277825, rate: 0.42, minus: 10636.31 },
    { type: "lin", upTo: null, rate: 0.45, minus: 18971.06 },
  ],
  employeeAllowance: 1230,
  childAllowancePerChild: 9312,
  social: {
    pensionRate: 0.093,
    pensionCeiling: 90600,
    unemploymentRate: 0.013,
    healthRate: 0.0815,
    healthCeiling: 62100,
    careRate: 0.017,
  },
  employerSocialRate: 0.2065,
  selfEmployed: { healthCareRate: 0.204, healthCeiling: 62100 },
  regions: deChurchRegions,
};

export const frBase2024 = {
  brackets: [
    { upTo: 11294, rate: 0 },
    { upTo: 28797, rate: 0.11 },
    { upTo: 82341, rate: 0.3 },
    { upTo: 177106, rate: 0.41 },
    { upTo: null, rate: 0.45 },
  ],
  employee: {
    contributionLines: [
      { name: "Retirement & complementary pension", rate: 0.1131 },
      { name: "CSG / CRDS", rate: 0.0953 },
    ],
    deductibleRate: 0.1799,
    abatementRate: 0.1,
    abatementCap: 14171,
  },
  employerRate: 0.42,
  micro: { socialRate: 0.231, abatementRate: 0.34, abatementMin: 305 },
  halfPartCapPerChild: null,
};

export const esParams2024 = {
  ...esParams,
  employee: { rate: 0.0647, ceilingAnnual: 56646 },
  employerRate: 0.3098,
  employerCeilingAnnual: 56646,
  autonomo: {
    monthlyQuotaTiers: [
      { upToMonthlyNet: 670, quota: 230 },
      { upToMonthlyNet: 900, quota: 250 },
      { upToMonthlyNet: 1166.7, quota: 267 },
      { upToMonthlyNet: 1300, quota: 291 },
      { upToMonthlyNet: 1700, quota: 294 },
      { upToMonthlyNet: 1850, quota: 320 },
      { upToMonthlyNet: 2030, quota: 325 },
      { upToMonthlyNet: 2330, quota: 330 },
      { upToMonthlyNet: 2760, quota: 340 },
      { upToMonthlyNet: 3190, quota: 360 },
      { upToMonthlyNet: 3620, quota: 380 },
      { upToMonthlyNet: 4050, quota: 400 },
      { upToMonthlyNet: 6000, quota: 445 },
      { upToMonthlyNet: null, quota: 530 },
    ],
    expenseRate: 0.07,
  },
};

export const ptParams2024 = {
  brackets: [
    { upTo: 7703, rate: 0.1325 },
    { upTo: 11623, rate: 0.18 },
    { upTo: 16472, rate: 0.23 },
    { upTo: 21321, rate: 0.26 },
    { upTo: 27146, rate: 0.3275 },
    { upTo: 39791, rate: 0.37 },
    { upTo: 43000, rate: 0.435 },
    { upTo: 80000, rate: 0.45 },
    { upTo: null, rate: 0.48 },
  ],
  specificDeduction: 4104,
  childCredit: 600,
  employeeSocialRate: 0.11,
  employerRate: 0.2375,
  selfEmployed: { taxableCoefficient: 0.75, socialEffectiveRate: 0.1498 },
};

export const nlParams2024 = {
  brackets: [
    { upTo: 75518, rate: 0.3697 },
    { upTo: null, rate: 0.495 },
  ],
  generalCredit: { max: 3362, phaseOutFrom: 24812, phaseOutRate: 0.0663 },
  labourCredit: {
    pieces: [
      { upTo: 11490, rate: 0.08425 },
      { upTo: 24820, rate: 0.31433 },
      { upTo: 39957, rate: 0.02471 },
      { upTo: 124934, rate: -0.0651 },
      { upTo: null, rate: 0 },
    ],
  },
  employerRate: 0.18,
  employerRateCeiling: 71628,
  selfEmployed: {
    entrepreneurDeduction: 3750,
    profitExemptionRate: 0.1331,
    zvwRate: 0.0532,
    zvwCeiling: 71628,
  },
};

export const plParams2024 = {
  employee: {
    ...plParams.employee,
    zusPensionDisabilityCeiling: 234720,
  },
  employerRate: 0.2048,
  linear: {
    rate: 0.19,
    zusAnnual: 19203.84,
    healthRate: 0.049,
    healthDeductibleLimit: 11600,
  },
};

export const esBeckhamParams = {
  brackets: [
    { upTo: 600000, rate: 0.24 },
    { upTo: null, rate: 0.47 },
  ],
  employee: esParams.employee,
  employerRate: esParams.employerRate,
  employerCeilingAnnual: esParams.employerCeilingAnnual,
};

export const esBeckhamParams2024 = {
  ...esBeckhamParams,
  employee: esParams2024.employee,
  employerRate: esParams2024.employerRate,
  employerCeilingAnnual: esParams2024.employerCeilingAnnual,
};

export const ptIficiParams = {
  flatRate: 0.2,
  employeeSocialRate: ptParams.employeeSocialRate,
  employerRate: ptParams.employerRate,
};

export const ptIficiParams2024 = { ...ptIficiParams };

export const nlRuling30Params = {
  ...nlParams,
  ruling: { exemptRate: 0.3, salaryCap: 246000, minimumTaxableSalary: 46660 },
};

export const nlRuling30Params2024 = {
  ...nlParams2024,
  ruling: { exemptRate: 0.3, salaryCap: 233000, minimumTaxableSalary: 46107 },
};

export const plRyczaltParams = {
  rate: 0.12,
  zusAnnual: plParams.linear.zusAnnual,
  healthDeductibleShare: 0.5,
  healthTiers: [
    { upToRevenue: 60000, monthly: 461.66 },
    { upToRevenue: 300000, monthly: 769.43 },
    { upToRevenue: null, monthly: 1384.97 },
  ],
};

export const plRyczaltParams2024 = {
  ...plRyczaltParams,
  zusAnnual: plParams2024.linear.zusAnnual,
  healthTiers: [
    { upToRevenue: 60000, monthly: 419.46 },
    { upToRevenue: 300000, monthly: 699.11 },
    { upToRevenue: null, monthly: 1258.39 },
  ],
};

const surchargeNote = (where: string) =>
  `Addizionale regionale and comunale rates for ${where} transcribed from the published tables; municipal rates vary by comune and exemption thresholds are not modeled.`;

export const itRegions = [
  {
    code: "AVG",
    name: "National average",
    default: true,
    regionalRate: 0.0173,
    municipalRate: 0.0065,
  },
  {
    code: "LAZ",
    name: "Lazio (Rome)",
    regionalRate: 0.0333,
    municipalRate: 0.009,
    note: surchargeNote("Lazio and the comune of Rome"),
  },
  {
    code: "LOM",
    name: "Lombardy (Milan)",
    regionalRate: 0.0123,
    municipalRate: 0.008,
    note: surchargeNote("Lombardy and the comune of Milan"),
  },
  {
    code: "CAM",
    name: "Campania (Naples)",
    regionalRate: 0.0333,
    municipalRate: 0.008,
    note: surchargeNote("Campania and the comune of Naples"),
  },
];

export const itParams = {
  brackets: [
    { upTo: 28000, rate: 0.23 },
    { upTo: 50000, rate: 0.35 },
    { upTo: null, rate: 0.43 },
  ],
  employeeSocialRate: 0.0919,
  employerRate: 0.3,
  employmentCredit: [
    { upTo: 15000, fixed: 1955 },
    { upTo: 28000, fixed: 1910, extra: 1190, from: 28000, over: 13000 },
    { upTo: 50000, fixed: 0, extra: 1910, from: 50000, over: 22000 },
    { upTo: null, fixed: 0 },
  ],
  selfEmployed: { socialRate: 0.2607 },
  regions: itRegions,
};

export const atParams = {
  brackets: [
    { upTo: 13308, rate: 0 },
    { upTo: 21617, rate: 0.2 },
    { upTo: 35836, rate: 0.3 },
    { upTo: 69166, rate: 0.4 },
    { upTo: 103072, rate: 0.48 },
    { upTo: 1000000, rate: 0.5 },
    { upTo: null, rate: 0.55 },
  ],
  socialRate: 0.1812,
  socialCeilingRegular: 77400,
  socialCeilingSpecial: 12900,
  specialPaymentShare: 2 / 14,
  specialPaymentRate: 0.06,
  specialPaymentFree: 620,
  trafficCredit: 487,
  familyBonusPerChild: 2000,
  employerRate: 0.293,
  selfEmployed: {
    socialRate: 0.2683,
    ceilingAnnual: 90300,
    profitAllowanceRate: 0.15,
    profitAllowanceCap: 4950,
  },
};

export const czParams = {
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
  selfEmployed: {
    expenseRate: 0.6,
    socialBaseShare: 0.55,
    socialRate: 0.292,
    healthBaseShare: 0.5,
    healthRate: 0.135,
  },
};

export const roParams = {
  rate: 0.1,
  casRate: 0.25,
  cassRate: 0.1,
  employerRate: 0.0225,
  selfEmployed: {
    casRate: 0.25,
    cassRate: 0.1,
    minimumWageMonthly: 4050,
    casThresholdMonths: [12, 24],
    casBaseMonths: [12, 24],
  },
};

const municipalNote = (where: string, what: string) =>
  `${what} for ${where} transcribed from the published rates; neighbouring municipalities differ by a point or more.`;

export const ieParams = {
  standardRate: 0.2,
  higherRate: 0.4,
  band: { single: 44000, married: 53000, secondEarnerIncrease: 35000 },
  credits: { personal: 2000, marriedPersonal: 4000, employee: 2000, earnedIncome: 2000 },
  usc: [
    { upTo: 12012, rate: 0.005 },
    { upTo: 27382, rate: 0.02 },
    { upTo: 70044, rate: 0.03 },
    { upTo: null, rate: 0.08 },
  ],
  uscExemption: 13000,
  prsiRate: 0.041,
  employerPrsiRate: 0.1115,
};

export const beRegions = [
  {
    code: "AVG",
    name: "National average (7.5%)",
    default: true,
    municipalRate: 0.075,
  },
  {
    code: "BRU",
    name: "Brussels (7%)",
    municipalRate: 0.07,
    note: municipalNote("the Brussels-Capital Region", "Additional municipal tax"),
  },
  {
    code: "ANT",
    name: "Antwerp (8%)",
    municipalRate: 0.08,
    note: municipalNote("the city of Antwerp", "Additional municipal tax"),
  },
];

export const beParams = {
  brackets: [
    { upTo: 16320, rate: 0.25 },
    { upTo: 28800, rate: 0.4 },
    { upTo: 49840, rate: 0.45 },
    { upTo: null, rate: 0.5 },
  ],
  taxFreeAllowance: 10910,
  childAllowance: [1920, 4950, 11090, 17960],
  socialRate: 0.1307,
  professionalExpenses: { rate: 0.3, cap: 5750 },
  maritalQuotient: { rate: 0.3, cap: 12150 },
  employerRate: 0.25,
  selfEmployed: { socialRate: 0.205, ceilingAnnual: 105000 },
  regions: beRegions,
};

export const seRegions = [
  {
    code: "AVG",
    name: "National average (32.41%)",
    default: true,
    municipalRate: 0.3241,
  },
  {
    code: "STO",
    name: "Stockholm (29.98%)",
    municipalRate: 0.2998,
    note: municipalNote("Stockholm municipality", "Kommunalskatt including the regional part"),
  },
  {
    code: "GOT",
    name: "Gothenburg (33.06%)",
    municipalRate: 0.3306,
    note: municipalNote("Gothenburg municipality", "Kommunalskatt including the regional part"),
  },
];

export const seParams = {
  stateRate: 0.2,
  stateThreshold: 625800,
  basicAllowance: { min: 16800, max: 45300, phaseOutFrom: 180000, phaseOutRate: 0.1 },
  jobTaxCredit: { rate: 0.1, cap: 37000, taperFrom: 625800, taperRate: 0.03 },
  employerRate: 0.3142,
  selfEmployed: { socialRate: 0.2897 },
  regions: seRegions,
};

export const dkRegions = [
  {
    code: "AVG",
    name: "National average (25.07%, no church tax)",
    default: true,
    municipalRate: 0.25068,
    churchRate: 0,
  },
  {
    code: "CPH",
    name: "Copenhagen (23.50%)",
    municipalRate: 0.235,
    churchRate: 0,
    note: municipalNote("Copenhagen municipality", "Kommuneskat"),
  },
  {
    code: "AVGC",
    name: "National average, church member (+0.65%)",
    municipalRate: 0.25068,
    churchRate: 0.0065,
    note: "Kirkeskat is paid only by members of the Folkekirke and varies by parish.",
  },
];

export const dkParams = {
  labourMarketRate: 0.08,
  bottomRate: 0.1201,
  topRate: 0.15,
  topThreshold: 611800,
  personalAllowance: 51600,
  employmentAllowance: { rate: 0.108, cap: 55600 },
  taxCeiling: 0.5207,
  employerAnnual: 2376,
  regions: dkRegions,
};

export const bgParams = {
  rate: 0.1,
  employeeSocialRate: 0.1378,
  socialCeilingMonthly: 3750,
  employerRate: 0.1892,
  childRelief: [6000, 12000, 18000],
  selfEmployed: { socialRate: 0.278, expenseRate: 0.25 },
};

export const isRegions = [
  {
    code: "AVG",
    name: "National average (14.70%)",
    default: true,
    municipalRate: 0.147,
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
      "the municipalities charging the statutory minimum",
      "Útsvar at the lowest rate any municipality levies",
    ),
  },
];

export const isParams = {
  // the state part only; útsvar is added to every band at the region's flat rate
  stateBands: [
    { upTo: 5664060, rate: 0.1678 },
    { upTo: 15901524, rate: 0.2328 },
    { upTo: null, rate: 0.3158 },
  ],
  personalCredit: 824292,
  pensionRate: 0.04,
  employerPensionRate: 0.115,
  employerSocialRate: 0.0635,
  selfEmployed: { contributionRate: 0.2185 },
  regions: isRegions,
};

export const eeParams = {
  rate: 0.22,
  basicExemption: { max: 7848, phaseOutFrom: 14400, phaseOutTo: 25200 },
  unemploymentRate: 0.016,
  pensionRate: 0.02,
  employerSocialRate: 0.338,
  selfEmployed: { socialRate: 0.33 },
};

const eur0 = (n: number) => `€${new Intl.NumberFormat("en-IE").format(Math.round(n))}`;
const pln0 = (n: number) => `${new Intl.NumberFormat("en-IE").format(Math.round(n))} zł`;

export const beckhamEligibility: EligibilityCheck[] = [
  {
    id: "es-beckham-employee",
    kind: "employmentType",
    employmentType: "employee",
    label: "Moving to Spain as an employee (the regime is not open to the self-employed).",
  },
  {
    id: "es-beckham-not-resident",
    kind: "notRecentlyResident",
    years: 5,
    label: "Not tax-resident in Spain in the five tax years before the move.",
  },
  {
    id: "es-beckham-window",
    kind: "maxYearsResident",
    years: 6,
    label: "Within the year of the move plus the following five tax years.",
  },
  {
    id: "es-beckham-activity",
    kind: "declared",
    label:
      "The move is linked to a qualifying employment contract, a directorship, or a recognised highly-qualified activity.",
  },
];

export const ificiEligibility: EligibilityCheck[] = [
  {
    id: "pt-ifici-employee",
    kind: "employmentType",
    employmentType: "employee",
    label: "Earning employment income in Portugal (self-employment is modeled separately).",
  },
  {
    id: "pt-ifici-not-resident",
    kind: "notRecentlyResident",
    years: 5,
    label: "Not Portuguese tax-resident in the five years before registering.",
  },
  {
    id: "pt-ifici-window",
    kind: "maxYearsResident",
    years: 10,
    label: "Within ten consecutive years of registering as a Portuguese tax resident.",
  },
  {
    id: "pt-ifici-activity",
    kind: "declared",
    label:
      "Working in a listed eligible activity — scientific research, innovation, or a qualifying company or role.",
  },
];

const ruling30Eligibility = (p: typeof nlRuling30Params): EligibilityCheck[] => [
  {
    id: "nl-ruling30-employee",
    kind: "employmentType",
    employmentType: "employee",
    label: "Employed by a Dutch withholding agent (the ruling does not apply to the self-employed).",
  },
  {
    id: "nl-ruling30-window",
    kind: "maxYearsResident",
    years: 5,
    label: "Within five years of the start of the Dutch employment.",
  },
  {
    id: "nl-ruling30-salary",
    kind: "minimumGross",
    amount: Math.round(p.ruling.minimumTaxableSalary / (1 - p.ruling.exemptRate)),
    label: `Gross salary of at least ${eur0(
      p.ruling.minimumTaxableSalary / (1 - p.ruling.exemptRate),
    )}, leaving the required taxable salary of ${eur0(p.ruling.minimumTaxableSalary)}.`,
  },
  {
    id: "nl-ruling30-recruited",
    kind: "declared",
    label:
      "Recruited from abroad, having lived more than 150 km from the Dutch border for at least 16 of the 24 months before starting.",
  },
];

const ryczaltEligibility = (revenueCapPln: number): EligibilityCheck[] => [
  {
    id: "pl-ryczalt-self-employed",
    kind: "employmentType",
    employmentType: "self_employed",
    label: "Running a business (działalność gospodarcza), not employed under a contract of work.",
  },
  {
    id: "pl-ryczalt-cap",
    kind: "maximumGross",
    amount: revenueCapPln,
    label: `Prior-year revenue below the €2m cap (${pln0(revenueCapPln)} at the conversion rate for this year).`,
  },
  {
    id: "pl-ryczalt-activity",
    kind: "declared",
    label:
      "The activity is IT services taxed at 12% (PKWiU 62.01/62.02) and is not one of the activities excluded from the regime.",
  },
];

export type RuleSeed = {
  countryCode: string;
  taxYear: number;
  employmentType: "employee" | "self_employed";
  /** special-regime identifier; absent = the country's general regime */
  regime?: string;
  regimeName: string;
  /** conditions the regime is granted under; absent for a general regime */
  eligibility?: EligibilityCheck[];
  params: unknown;
  sourceName: string;
  sourceUrl: string;
  assumptions: string[];
  status?: "draft" | "verified";
};

export const commonAssumptions = [
  "Household resident for the full tax year; all income is employment/business income.",
];

const rules2025: RuleSeed[] = [
  {
    countryCode: "DE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (Steuerklasse I/IV)",
    params: deParams,
    sourceName: "Bundesministerium der Finanzen",
    sourceUrl: "https://www.bmf-steuerrechner.de/",
    assumptions: [
      ...commonAssumptions,
      "Church tax charged only when a church-tax option is selected; solidarity surcharge not modeled (abolished for most incomes).",
      "Social contributions treated as fully deductible (approximation of Vorsorgeaufwendungen).",
      "Child allowance applied instead of Kindergeld comparison (Günstigerprüfung not modeled).",
    ],
  },
  {
    countryCode: "DE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Freiberufler (liberal profession)",
    params: deParams,
    sourceName: "Bundesministerium der Finanzen",
    sourceUrl: "https://www.bmf-steuerrechner.de/",
    assumptions: [
      ...commonAssumptions,
      "No mandatory pension/unemployment insurance; voluntary statutory health + care at full self-paid rate (~20.7%) modeled.",
      "No trade tax (Gewerbesteuer) — assumes liberal profession, not trade business.",
    ],
  },
  {
    countryCode: "FR",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (barème progressif)",
    params: frBase,
    sourceName: "Direction générale des Finances publiques",
    sourceUrl: "https://www.impots.gouv.fr/simulateurs",
    assumptions: [
      ...commonAssumptions,
      "Barème for 2025 income (declared 2026); employee contributions approximated at aggregate non-cadre rates (~20.8%, URSSAF computes 21.2%).",
      "Quotient familial cap (plafonnement) not modeled.",
      "Employer cost approximated at flat 42% (varies with salary level and reductions).",
    ],
  },
  {
    countryCode: "FR",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Micro-entrepreneur (BNC)",
    params: frBase,
    sourceName: "URSSAF",
    sourceUrl: "https://www.autoentrepreneur.urssaf.fr/",
    assumptions: [
      ...commonAssumptions,
      "Micro-BNC regime: 34% flat expense abatement, turnover cap not enforced in calculator.",
      "Versement libératoire not modeled.",
    ],
  },
  {
    countryCode: "ES",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (state + regional scale)",
    params: esParams,
    sourceName: "Agencia Tributaria",
    sourceUrl: "https://sede.agenciatributaria.gob.es/",
    assumptions: [
      ...commonAssumptions,
      "State scale plus the chosen community's autonomic scale; the default is the supplementary scale used where a community sets none.",
      "Basque Country and Navarre run their own foral IRPF systems and are not modeled; regional personal minimums, deductions and credits are not modeled either.",
      "Reduction for low salaries (rendimientos del trabajo) not modeled.",
    ],
  },
  {
    countryCode: "ES",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Autónomo (estimación directa simplificada)",
    params: esParams,
    sourceName: "Seguridad Social / Agencia Tributaria",
    sourceUrl: "https://portal.seg-social.gob.es/",
    assumptions: [
      ...commonAssumptions,
      "Income-based quota table approximated; 7% generic expense deduction.",
      "State scale plus the chosen community's autonomic scale; Basque Country and Navarre run their own foral systems and are not modeled.",
    ],
  },
  {
    countryCode: "PT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (IRS geral)",
    params: ptParams,
    sourceName: "Autoridade Tributária e Aduaneira",
    sourceUrl: "https://www.portaldasfinancas.gov.pt/",
    assumptions: [
      ...commonAssumptions,
      "Continental scale with the mid-2025 rate cuts (Lei 55-A/2025); bracket math computed progressively (parcela a abater equivalent).",
      "Dedução específica replaced by employee SS contributions when higher (art. 25.º/2 CIRS).",
      "General family expense deductions beyond child credit not modeled.",
    ],
  },
  {
    countryCode: "PT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Trabalhador independente (regime simplificado)",
    params: ptParams,
    sourceName: "Autoridade Tributária / Segurança Social",
    sourceUrl: "https://www.seg-social.pt/trabalhadores-independentes",
    assumptions: [
      ...commonAssumptions,
      "75% coefficient (services); social security at 21.4% on 70% of income.",
      "First-year social security exemption not modeled.",
    ],
  },
  {
    countryCode: "NL",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Standard (Box 1)",
    params: nlParams,
    sourceName: "Belastingdienst",
    sourceUrl: "https://www.belastingdienst.nl/",
    assumptions: [
      ...commonAssumptions,
      "Taxed individually (no joint filing in NL); credits per earner.",
      "Child benefits (kinderbijslag/kindgebonden budget) are allowances, not tax — not modeled.",
      "Employer cost approximated at 18% up to premium ceiling.",
    ],
  },
  {
    countryCode: "NL",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Zelfstandige (with zelfstandigenaftrek)",
    params: nlParams,
    sourceName: "Belastingdienst",
    sourceUrl: "https://www.belastingdienst.nl/",
    assumptions: [
      ...commonAssumptions,
      "Entrepreneur deduction €2,470 + 12.7% profit exemption; hours criterion assumed met.",
    ],
  },
  {
    countryCode: "PL",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Umowa o pracę (skala podatkowa)",
    params: plParams,
    sourceName: "Ministerstwo Finansów / ZUS",
    sourceUrl: "https://www.podatki.gov.pl/",
    assumptions: [
      ...commonAssumptions,
      "Standard work costs (250 PLN/month); PIT-0 reliefs (young, large family) not modeled.",
      "Child credit income cap for one child not enforced.",
    ],
  },
  {
    countryCode: "PL",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Działalność gospodarcza (podatek liniowy 19%)",
    params: plParams,
    sourceName: "Ministerstwo Finansów / ZUS",
    sourceUrl: "https://www.podatki.gov.pl/",
    assumptions: [
      ...commonAssumptions,
      "Full ZUS (duży ZUS) with sickness contribution; start-up reliefs not modeled.",
      "Health contribution deductible up to annual limit.",
    ],
  },
  {
    countryCode: "IT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lavoro dipendente (IRPEF)",
    params: itParams,
    sourceName: "Agenzia delle Entrate — IRPEF",
    sourceUrl: "https://www.agenziaentrate.gov.it/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "IRPEF is assessed individually; there is no joint filing, so a couple is two separate assessments.",
      "Detrazione da lavoro dipendente modeled on its published formula; the trattamento integrativo and other bonuses are not.",
      "Assegno Unico Universale for children is a benefit paid outside the tax system and is not counted.",
      "INPS employee contribution applied at the standard rate with no assessment ceiling.",
      "Regional and municipal surcharges default to a national average; picking a region applies that region's published rates.",
    ],
  },
  {
    countryCode: "IT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Lavoro autonomo (regime ordinario)",
    params: itParams,
    sourceName: "Agenzia delle Entrate / INPS gestione separata",
    sourceUrl: "https://www.agenziaentrate.gov.it/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Gestione separata contribution at the standard rate for professionals without their own pension fund.",
      "Regime forfettario (the 5%/15% flat regime) is not modeled — this is the ordinary regime.",
      "Business expenses beyond contributions are not deducted.",
    ],
  },
  {
    countryCode: "AT",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Angestellte (Einkommensteuer)",
    params: atParams,
    sourceName: "Bundesministerium für Finanzen",
    sourceUrl: "https://www.bmf.gv.at/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Annual gross is assumed to be paid in 14 instalments: two of them are the 13th and 14th salaries, taxed at 6% above the free amount.",
      "Verkehrsabsetzbetrag and Familienbonus Plus applied; Alleinverdiener/Alleinerzieherabsetzbetrag and the SV-Rückerstattung are not.",
      "Social insurance capped at the monthly maximum base, applied separately to regular and special payments.",
      "Assessment is individual; Austria has no joint taxation.",
    ],
  },
  {
    countryCode: "AT",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selbständige (GSVG)",
    params: atParams,
    sourceName: "Bundesministerium für Finanzen / SVS",
    sourceUrl: "https://www.bmf.gv.at/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "GSVG contributions at the standard combined rate up to the annual maximum base.",
      "Basic Gewinnfreibetrag applied at 15% up to its cap; the investment-linked part is not modeled.",
      "No 13th/14th salary treatment — the 6% rate applies to employment income only.",
    ],
  },
  {
    countryCode: "CZ",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Zaměstnanec (daň z příjmů)",
    params: czParams,
    sourceName: "Finanční správa České republiky",
    sourceUrl: "https://www.financnisprava.cz/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Tax base is gross pay (the super-gross base was abolished in 2021).",
      "Personal credit and per-child credits applied; the child credit is capped at the tax due rather than paid out as a bonus.",
      "Social insurance capped at 48× the average wage; health insurance has no ceiling.",
      "Figures are in Czech koruna.",
    ],
  },
  {
    countryCode: "CZ",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "OSVČ (paušální výdaje 60 %)",
    params: czParams,
    sourceName: "Finanční správa / ČSSZ",
    sourceUrl: "https://www.financnisprava.cz/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Lump-sum expenses at 60% of revenue (živnost volná), without the statutory expense cap.",
      "Contribution bases at 55% of profit for social and 50% for health insurance; statutory minimum bases are not enforced.",
      "The paušální daň flat-tax regime is not modeled.",
    ],
  },
  {
    countryCode: "RO",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Salariat (impozit 10%)",
    params: roParams,
    sourceName: "Agenția Națională de Administrare Fiscală",
    sourceUrl: "https://www.anaf.ro/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Personal deduction, which phases out with income and dependants, is not modeled.",
      "The IT sector income-tax exemption is treated as ended and is not applied.",
      "Employer pays only the work-insurance contribution (CAM); the burden sits almost entirely on the employee.",
      "Figures are in Romanian lei.",
    ],
  },
  {
    countryCode: "RO",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "PFA (sistem real)",
    params: roParams,
    sourceName: "Agenția Națională de Administrare Fiscală",
    sourceUrl: "https://www.anaf.ro/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Pension contribution charged on a base of 12 or 24 minimum wages according to income, not on actual income.",
      "Health contribution charged on income without the statutory floor and ceiling.",
      "Business expenses beyond contributions are not deducted.",
    ],
  },
  {
    countryCode: "IE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "PAYE employee",
    params: ieParams,
    sourceName: "Revenue Commissioners",
    sourceUrl: "https://www.revenue.ie/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Joint assessment for married couples, with the standard rate band widened by the second earner's income up to the transferable limit.",
      "Personal and employee tax credits applied; no other credits (rent, medical, tuition) are modeled.",
      "USC charged on each earner's own income, with the low-income exemption; the reduced rate for medical-card holders is not modeled.",
      "Child Benefit is a payment outside the tax system and is not counted.",
    ],
  },
  {
    countryCode: "IE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Self-assessed (Schedule D)",
    params: ieParams,
    sourceName: "Revenue Commissioners",
    sourceUrl: "https://www.revenue.ie/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Earned Income Credit replaces the PAYE credit; the USC surcharge on non-PAYE income above €100,000 is not modeled.",
      "Business expenses and capital allowances are not deducted.",
    ],
  },
  {
    countryCode: "BE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Werknemer / travailleur salarié",
    params: beParams,
    sourceName: "FOD Financiën / SPF Finances",
    sourceUrl: "https://financien.belgium.be/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Lump-sum professional expenses at 30% up to the statutory cap; actual expenses are not modeled.",
      "The marital quotient transfers up to 30% of the higher income to a lower-earning spouse, capped.",
      "The tax-free allowance and child supplements are granted at the lowest bracket rate.",
      "Municipal surcharge defaults to the national average; picking a municipality applies its own rate.",
      "The special social security contribution and the werkbonus are not modeled.",
    ],
  },
  {
    countryCode: "BE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Zelfstandige / indépendant",
    params: beParams,
    sourceName: "FOD Financiën / RSVZ",
    sourceUrl: "https://financien.belgium.be/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Social contributions at the standard rate on net professional income up to the highest bracket ceiling; quarterly minimums are not enforced.",
      "The same lump-sum professional expenses are applied as for employees, which understates real business costs.",
    ],
  },
  {
    countryCode: "SE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Anställd (kommunal- och statlig skatt)",
    params: seParams,
    sourceName: "Skatteverket",
    sourceUrl: "https://www.skatteverket.se/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Municipal tax defaults to the national average; picking a municipality applies its own rate.",
      "The grundavdrag is approximated by a straight taper between its statutory floor and ceiling rather than by the official table.",
      "The jobbskatteavdrag is approximated as a proportion of earned income up to a cap, withdrawn again above the state-tax threshold; the official formula depends on the price base amount and age.",
      "The employee's 7% pension contribution is fully credited against tax in practice and is therefore not shown.",
      "Figures are in Swedish krona.",
    ],
  },
  {
    countryCode: "SE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Enskild firma (egenavgifter)",
    params: seParams,
    sourceName: "Skatteverket",
    sourceUrl: "https://www.skatteverket.se/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Egenavgifter at the standard rate on profit; the reduced rate for new businesses is not modeled.",
      "Periodiseringsfond and expansionsfond, which most sole traders use to smooth profit, are not modeled.",
    ],
  },
  {
    countryCode: "DK",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Lønmodtager (A-indkomst)",
    params: dkParams,
    sourceName: "Skattestyrelsen",
    sourceUrl: "https://skat.dk/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "The 8% labour market contribution is taken first; every later tax is charged on what remains.",
      "Municipal tax defaults to the national average; church tax applies only if the church-member option is chosen.",
      "The employment allowance and personal allowance are applied; the job allowance and pension deductions are not.",
      "The tax ceiling caps the combined rate.",
      "The employer's statutory cost is little more than ATP — Danish employer contributions are famously low.",
      "Figures are in Danish kroner.",
    ],
  },
  {
    countryCode: "DK",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Selvstændig (personlig virksomhed)",
    params: dkParams,
    sourceName: "Skattestyrelsen",
    sourceUrl: "https://skat.dk/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Modeled outside the virksomhedsordning, which most Danish sole traders use and which changes the outcome substantially.",
      "No labour market contribution or employment allowance is applied to business profit.",
    ],
  },
  {
    countryCode: "BG",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Трудов договор (плосък данък 10%)",
    params: bgParams,
    sourceName: "Национална агенция за приходите",
    sourceUrl: "https://nra.bg/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Employee social and health contributions applied at the combined rate up to the maximum insurable income.",
      "Child tax relief is applied as a deduction from the annual taxable base, claimed once per household.",
      "Figures are in Bulgarian lev, which is pegged to the euro.",
    ],
  },
  {
    countryCode: "BG",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Свободна професия (10%)",
    params: bgParams,
    sourceName: "Национална агенция за приходите",
    sourceUrl: "https://nra.bg/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Statutory 25% lump-sum expense recognition for liberal professions.",
      "Self-insured contributions on the declared base up to the maximum insurable income; the statutory minimum base is not enforced.",
    ],
  },
  {
    countryCode: "EE",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Töötaja (22% tulumaks)",
    params: eeParams,
    sourceName: "Maksu- ja Tolliamet",
    sourceUrl: "https://www.emta.ee/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Rate of 22% from 2025; the basic exemption tapers to zero between the statutory bounds.",
      "Employee pays unemployment insurance and the second-pillar pension contribution at the default rate; the raised 4% and 6% options are not modeled.",
      "Social tax of 33% is an employer cost and is shown as such, not deducted from the employee.",
    ],
  },
  {
    countryCode: "EE",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "FIE (füüsilisest isikust ettevõtja)",
    params: eeParams,
    sourceName: "Maksu- ja Tolliamet",
    sourceUrl: "https://www.emta.ee/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Social tax of 33% is paid by the FIE on business income, with the statutory minimum obligation not enforced.",
      "Business expenses are not deducted.",
    ],
  },
  {
    countryCode: "IS",
    taxYear: 2025,
    employmentType: "employee",
    regimeName: "Launþegi (tekjuskattur og útsvar)",
    params: isParams,
    sourceName: "Skatturinn",
    sourceUrl: "https://www.skatturinn.is/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Municipal útsvar defaults to the national average and is charged flat on the whole base; picking a municipality applies its own rate, and rates range from roughly 12.4% to the statutory maximum of 14.97%.",
      "The persónuafsláttur is applied as an annual credit against computed tax with a floor of zero; its month-by-month carry-forward, which matters only for irregular income, is not modeled.",
      "A married person's unused personal credit transfers in full to their spouse; no other part of the assessment is joint.",
      "The mandatory 4% employee pension contribution is deducted before tax. The voluntary 2–4% supplementary contribution and its employer match, which most employees take, are not modeled and would lower taxable income further.",
      "Employer cost is the 11.5% pension contribution plus tryggingagjald at 6.35%.",
      "Figures are in Icelandic krónur.",
    ],
  },
  {
    countryCode: "IS",
    taxYear: 2025,
    employmentType: "self_employed",
    regimeName: "Sjálfstætt starfandi (reiknað endurgjald)",
    params: isParams,
    sourceName: "Skatturinn",
    sourceUrl: "https://www.skatturinn.is/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Gross is treated as the reiknað endurgjald, the remuneration a sole trader must calculate for themselves; the published minimum figures for each occupational category are not enforced.",
      "The 4% employee pension, the 11.5% employer pension and tryggingagjald at 6.35% are all charged on that remuneration and deducted before tax.",
      "Business expenses are not deducted.",
    ],
  },
];

const regimeRules2025: RuleSeed[] = [
  {
    countryCode: "ES",
    taxYear: 2025,
    employmentType: "employee",
    regime: "beckham",
    regimeName: "Beckham law (régimen de impatriados)",
    eligibility: beckhamEligibility,
    params: esBeckhamParams,
    sourceName: "Agencia Tributaria — art. 93 Ley 35/2006",
    sourceUrl: "https://sede.agenciatributaria.gob.es/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Applies for the year of the move plus the five following tax years (6 years total).",
      "Requires not having been Spanish tax resident in the five tax years before the move, and a move linked to an employment contract or qualifying activity.",
      "Flat 24% on employment income up to €600,000 and 47% above; no personal or family minimums, no joint filing, contributions not deductible.",
      "Only Spanish-source employment income is modeled; the regime's treatment of foreign income and wealth tax is not.",
    ],
  },
  {
    countryCode: "PT",
    taxYear: 2025,
    employmentType: "employee",
    regime: "ifici",
    regimeName: "IFICI (NHR successor)",
    eligibility: ificiEligibility,
    params: ptIficiParams,
    sourceName: "Autoridade Tributária — art. 58.º-A EBF",
    sourceUrl: "https://www.portaldasfinancas.gov.pt/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Applies for ten consecutive years from the year of registration as a Portuguese tax resident.",
      "Requires not having been Portuguese tax resident in the previous five years, and employment in a listed eligible activity or entity.",
      "Flat 20% on eligible employment income; no child credit, no quociente conjugal, no specific deduction.",
      "Income outside the eligible activity is taxed on the general scale and is not modeled here.",
    ],
  },
  {
    countryCode: "NL",
    taxYear: 2025,
    employmentType: "employee",
    regime: "ruling30",
    regimeName: "30% ruling (30%-regeling)",
    eligibility: ruling30Eligibility(nlRuling30Params),
    params: nlRuling30Params,
    sourceName: "Belastingdienst — 30%-regeling",
    sourceUrl: "https://www.belastingdienst.nl/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Applies for a maximum of five years from the start of the employment.",
      "Requires recruitment from abroad (more than 150 km from the Dutch border for two of the preceding two years) and a taxable salary of at least €46,660 in 2025.",
      "30% of salary paid tax-free, capped at the €246,000 WNT norm; the reduction to 27% announced for 2027 is not modeled.",
      "Employer cost is unchanged — the exemption is a reallocation of the same gross salary.",
    ],
  },
  {
    countryCode: "PL",
    taxYear: 2025,
    employmentType: "self_employed",
    regime: "ryczalt",
    regimeName: "Ryczałt ewidencjonowany (12% IT)",
    eligibility: ryczaltEligibility(8569200),
    params: plRyczaltParams,
    sourceName: "Ministerstwo Finansów / ZUS",
    sourceUrl: "https://www.podatki.gov.pl/",
    status: "draft",
    assumptions: [
      ...commonAssumptions,
      "Available from the tax year the taxpayer opts in, while revenue stays below the €2m annual cap; the cap is not enforced in the calculator.",
      "12% rate for IT services (PKWiU 62.01/62.02); the 8.5% rate for other services is not modeled.",
      "Tax is charged on revenue — business costs are not deductible, so this regime suits contractors with few costs.",
      "Health contribution is a flat monthly amount by revenue tier; half of it is deductible from revenue.",
    ],
  },
];

const params2024: Record<string, unknown> = {
  DE: deParams2024,
  FR: frBase2024,
  ES: esParams2024,
  PT: ptParams2024,
  NL: nlParams2024,
  PL: plParams2024,
  "ES:beckham": esBeckhamParams2024,
  "PT:ifici": ptIficiParams2024,
  "NL:ruling30": nlRuling30Params2024,
  "PL:ryczalt": plRyczaltParams2024,
};

// conditions whose thresholds move with the tax year
const eligibility2024: Record<string, EligibilityCheck[]> = {
  "NL:ruling30": ruling30Eligibility(nlRuling30Params2024),
  "PL:ryczalt": ryczaltEligibility(9218200),
};

const ruleKey = (r: RuleSeed) => (r.regime ? `${r.countryCode}:${r.regime}` : r.countryCode);

/** history exists only where a prior-year table has been transcribed; never inferred */
const priorYear = (seeds: RuleSeed[]): RuleSeed[] =>
  seeds
    .filter((r) => params2024[ruleKey(r)] !== undefined)
    .map((r) => ({
      ...r,
      taxYear: 2024,
      params: params2024[ruleKey(r)],
      eligibility: eligibility2024[ruleKey(r)] ?? r.eligibility,
      assumptions: [
        ...r.assumptions,
        "2024 parameter set reconstructed from official published tables; draft until verified against an official calculator run.",
      ],
      status: "draft" as const,
    }));

export const rules: RuleSeed[] = [
  ...rules2025,
  ...priorYear(rules2025),
  ...regimeRules2025,
  ...priorYear(regimeRules2025),
];
