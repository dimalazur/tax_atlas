import { describe, expect, it } from "vitest";
import { rules } from "./data";
import type { ATParams } from "./countries/AT";
import type { BEParams } from "./countries/BE";
import type { BGParams } from "./countries/BG";
import type { CZParams } from "./countries/CZ";
import type { DEParams } from "./countries/DE";
import type { DKParams } from "./countries/DK";
import type { EEParams } from "./countries/EE";
import type { ESParams } from "./countries/ES";
import type { FRParams } from "./countries/FR";
import type { ISParams } from "./countries/IS";
import type { NLParams } from "./countries/NL";
import type { IEParams } from "./countries/IE";
import type { PLParams, PLRyczaltParams } from "./countries/PL";
import type { PTParams } from "./countries/PT";
import type { SEParams } from "./countries/SE";
import type { ROParams } from "./countries/RO";

// The countersignature the launch spec asked for. fixtures.test.ts pins what
// the self-employed regimes compute — one net per country, derived by hand
// from the statute — which catches a step in the wrong order but not two errors
// that cancel, and never says where a rate came from. This file pins the other
// half: each published number on its own, against the document that publishes
// it, named and linked so a reader can check the check.
//
// A row here is a claim about the world, not about the code. When a rate
// changes, this file fails first and says which authority to go and read.

/** one published figure, or a published table read out in the order it is printed */
type Figure = number | (number | null)[];

interface Countersigned {
  /** the parameter as its own authority names it */
  parameter: string;
  /** what the shipped rule says */
  seeded: Figure;
  /** what the document says */
  published: Figure;
  /** the document and the article inside it, precise enough to look the number up */
  source: string;
  /** where that authority publishes; a deep link where one exists, its own site where not */
  url: string;
}

interface CountryCheck {
  code: string;
  /** the special regime, where the rule being countersigned is not the general one */
  regime?: string;
  /** the params key holding what only the self-employed path reads, or the whole
   * parameter set where the regime has no separate section of its own */
  section?: string;
  /** every key of that section a row below accounts for */
  covers: string[];
  rows: Countersigned[];
}

const selfEmployedRule = (code: string, regime?: string) => {
  const rule = rules.find(
    (r) =>
      r.countryCode === code &&
      r.employmentType === "self_employed" &&
      r.taxYear === 2025 &&
      (r.regime ?? undefined) === regime,
  );
  if (!rule) throw new Error(`no 2025 self-employed rule seeded for ${code}`);
  return rule;
};

const at = selfEmployedRule("AT").params as ATParams;
const cz = selfEmployedRule("CZ").params as CZParams;
const de = selfEmployedRule("DE").params as DEParams;
const fr = selfEmployedRule("FR").params as FRParams;
const es = selfEmployedRule("ES").params as ESParams;
const pt = selfEmployedRule("PT").params as PTParams;
const nl = selfEmployedRule("NL").params as NLParams;
const pl = selfEmployedRule("PL").params as PLParams;
const ryczalt = selfEmployedRule("PL", "ryczalt").params as PLRyczaltParams;
const ro = selfEmployedRule("RO").params as ROParams;
const ie = selfEmployedRule("IE").params as IEParams;
const be = selfEmployedRule("BE").params as BEParams;
const se = selfEmployedRule("SE").params as SEParams;
const dk = selfEmployedRule("DK").params as DKParams;
const bg = selfEmployedRule("BG").params as BGParams;
const ee = selfEmployedRule("EE").params as EEParams;
const is = selfEmployedRule("IS").params as ISParams;

const checks: CountryCheck[] = [
  {
    code: "CZ",
    section: "selfEmployed",
    covers: [
      "expenseRate",
      "expenseCap",
      "socialBaseShare",
      "socialRate",
      "socialFloor",
      "healthBaseShare",
      "healthRate",
      "healthFloor",
    ],
    rows: [
      {
        parameter: "Výdaje procentem z příjmů, živnost volná",
        seeded: cz.selfEmployed.expenseRate,
        published: 0.6,
        source: "§7 odst. 7 písm. b) zákona č. 586/1992 Sb., o daních z příjmů",
        url: "https://www.zakonyprolidi.cz/cs/1992-586#p7-7-b",
      },
      {
        parameter: "Nejvyšší uplatnitelné výdaje procentem",
        seeded: cz.selfEmployed.expenseCap,
        // the same sentence as the rate above, which is why a model can read
        // one and miss the other: "nejvýše lze však uplatnit výdaje do částky"
        published: 1200000,
        source: "§7 odst. 7 písm. b) ZDP",
        url: "https://www.zakonyprolidi.cz/cs/1992-586#p7-7-b",
      },
      {
        parameter: "Vyměřovací základ OSVČ, podíl daňového základu (sociální)",
        seeded: cz.selfEmployed.socialBaseShare,
        // 50% before 2024 and 55% since, in one sentence — a figure with a
        // date attached to it, and the sort a stale transcription gets wrong
        published: 0.55,
        source: "§5b odst. 1 zákona č. 589/1992 Sb., o pojistném na sociální zabezpečení",
        url: "https://www.zakonyprolidi.cz/cs/1992-589#p5b-1",
      },
      {
        parameter: "Sazba pojistného na důchodové pojištění a státní politiku zaměstnanosti",
        seeded: cz.selfEmployed.socialRate,
        // 28% pension + 1.2% employment policy
        published: 0.292,
        source: "§7 odst. 1 písm. c) zák. 589/1992 Sb.",
        url: "https://www.zakonyprolidi.cz/cs/1992-589#p7",
      },
      {
        parameter: "Nejnižší roční vyměřovací základ, hlavní činnost",
        seeded: cz.selfEmployed.socialFloor,
        // 35% of the 46,557 Kč average wage is 16,295 Kč a month, twelve times
        published: 195540,
        source:
          "§5b odst. 2 písm. a) a §14 odst. 5 zák. 589/1992 Sb. — 35 % průměrné mzdy, 16 295 Kč měsíčně pro rok 2025",
        url: "https://www.cssz.gov.cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-v-roce-2025",
      },
      {
        parameter: "Vyměřovací základ OSVČ, podíl daňového základu (zdravotní)",
        seeded: cz.selfEmployed.healthBaseShare,
        published: 0.5,
        source: "§3a odst. 1 zákona č. 592/1992 Sb., o pojistném na veřejné zdravotní pojištění",
        url: "https://www.zakonyprolidi.cz/cs/1992-592#p3a-1",
      },
      {
        parameter: "Sazba pojistného na veřejné zdravotní pojištění",
        seeded: cz.selfEmployed.healthRate,
        published: 0.135,
        source: "§2 odst. 1 zák. 592/1992 Sb.",
        url: "https://www.zakonyprolidi.cz/cs/1992-592#p2",
      },
      {
        parameter: "Minimální roční vyměřovací základ, zdravotní pojištění",
        seeded: cz.selfEmployed.healthFloor,
        // "dvanáctinásobek 50 % průměrné mzdy" — 23,278.50 Kč a month. Health
        // and social use different fractions of the same wage, so the two
        // floors are different numbers and neither stands in for the other.
        published: 279342,
        source: "§3a odst. 2 zák. 592/1992 Sb.",
        url: "https://www.zakonyprolidi.cz/cs/1992-592#p3a-2",
      },
    ],
  },
  {
    code: "AT",
    section: "selfEmployed",
    covers: ["socialRate", "ceilingAnnual", "profitAllowanceRate", "profitAllowanceCap"],
    rows: [
      {
        parameter: "GSVG-Beitragssatz, Anteil des Pflichtversicherten",
        seeded: at.selfEmployed.socialRate,
        // 6.8 health + 18.5 pension + 1.53 provision. The 7.65% and 22.8% the
        // statute names first are the whole contribution; the Bund carries the
        // rest of each, which is why the freelancer's own rate is neither.
        published: 0.2683,
        source:
          "§27 Abs. 1a Z 1 GSVG (6.8%), §27 Abs. 2 Z 1 GSVG (18.5%), §52 Abs. 1 BMSVG (1.53%)",
        url: "https://ris.bka.gv.at/eli/bgbl/1978/560/P27/NOR40218736",
      },
      {
        parameter: "Höchstbeitragsgrundlage, auf das Jahr gerechnet",
        seeded: at.selfEmployed.ceilingAnnual,
        // 35 × €215.00 is the €7,525 a month everyone quotes, twelve times over
        published: 90300,
        source:
          "§48 GSVG — 35× the daily Höchstbeitragsgrundlage published under §108 Abs. 3 ASVG, €215.00 for 2025",
        url: "https://ris.bka.gv.at/eli/bgbl/1978/560/P48/NOR12098523",
      },
      {
        parameter: "Grundfreibetrag, Satz",
        seeded: at.selfEmployed.profitAllowanceRate,
        published: 0.15,
        source: "§10 Abs. 1 Z 2 EStG 1988 — 15% of the first €33,000 of profit",
        url: "https://ris.bka.gv.at/eli/bgbl/1988/400/P10/NOR40257623",
      },
      {
        parameter: "Grundfreibetrag, Höchstbetrag ohne Investitionserfordernis",
        seeded: at.selfEmployed.profitAllowanceCap,
        published: 4950,
        source: "§10 Abs. 1 Z 3 EStG 1988",
        url: "https://ris.bka.gv.at/eli/bgbl/1988/400/P10/NOR40257623",
      },
    ],
  },
  {
    code: "DE",
    section: "selfEmployed",
    covers: ["healthCareRate", "healthCeiling"],
    rows: [
      {
        parameter: "Health + care insurance paid in full by the member",
        seeded: de.selfEmployed.healthCareRate,
        // 14.6 allgemeiner Beitragssatz + 2.5 average Zusatzbeitrag + 3.6 Pflege
        published: 0.207,
        source:
          "§241 SGB V (14.6%), BMG announcement under §242a SGB V for 2025 (2.5%), PBAV 2025 (3.6%)",
        url: "https://www.gesetze-im-internet.de/pbav_2025/",
      },
      {
        parameter: "Beitragsbemessungsgrenze, Kranken- und Pflegeversicherung",
        seeded: de.selfEmployed.healthCeiling,
        published: 66150,
        source: "Sozialversicherungsrechengrößen-Verordnung 2025, §2 Absatz 2",
        url: "https://www.gesetze-im-internet.de/svbezgrv_2025/",
      },
    ],
  },
  {
    code: "FR",
    section: "micro",
    covers: ["socialRate", "abatementRate", "abatementMin"],
    rows: [
      {
        parameter: "Taux global de cotisations, activité libérale non réglementée (BNC)",
        seeded: fr.micro.socialRate,
        published: 0.246,
        source: "Décret n° 2024-484 du 30 mai 2024, art. 1er — rate from 1 January 2025",
        url: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049620955",
      },
      {
        parameter: "Abattement forfaitaire micro-BNC",
        seeded: fr.micro.abatementRate,
        published: 0.34,
        source: "Code général des impôts, art. 102 ter",
        url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047622381",
      },
      {
        parameter: "Plancher de l'abattement",
        seeded: fr.micro.abatementMin,
        published: 305,
        source: "Code général des impôts, art. 102 ter",
        url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047622381",
      },
    ],
  },
  {
    code: "ES",
    section: "autonomo",
    covers: [
      "monthlyBaseTiers",
      "contributionRate",
      "lgssExpenseRate",
      "expenseRate",
      "expenseCap",
    ],
    rows: [
      {
        // the bands and the bases are countersigned separately because the
        // calculator reads them for different things — the band decides which
        // row a person is on, the base decides what that row costs
        parameter: "Tramos de rendimientos netos, €/mes (tabla reducida y general)",
        seeded: es.autonomo.monthlyBaseTiers.map((t) => t.upToMonthlyNet),
        published: [
          670, 900, 1166.7, 1300, 1500, 1700, 1850, 2030, 2330, 2760, 3190, 3620, 4050, 6000, null,
        ],
        source: "Orden PJC/178/2025, art. 18.1",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-3780",
      },
      {
        parameter: "Bases mínimas de cotización RETA por tramo (tabla reducida y general)",
        seeded: es.autonomo.monthlyBaseTiers.map((t) => t.baseMin),
        published: [
          653.59, 718.95, 849.67, 950.98, 960.78, 960.78, 1143.79, 1209.15, 1274.51, 1356.21,
          1437.91, 1519.61, 1601.31, 1732.03, 1928.1,
        ],
        source: "Orden PJC/178/2025, art. 18.1",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-3780",
      },
      {
        parameter: "Tipo total de cotización RETA",
        seeded: es.autonomo.contributionRate,
        // 28.30 comunes + 1.30 profesionales + 0.90 cese + 0.10 formación + 0.80 MEI
        published: 0.314,
        source: "Orden PJC/178/2025, art. 18.2",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-3780",
      },
      {
        parameter: "Deducción por gastos genéricos al fijar el tramo",
        seeded: es.autonomo.lgssExpenseRate,
        published: 0.07,
        source: "Ley General de la Seguridad Social, art. 308.1",
        url: "https://www.boe.es/buscar/act.php?id=BOE-A-2015-11724",
      },
      {
        parameter: "Gastos de difícil justificación (estimación directa simplificada)",
        seeded: es.autonomo.expenseRate,
        // 7% was the 2023 rate alone; art. 30 RIRPF puts it back at 5% after it
        published: 0.05,
        source: "Reglamento del IRPF, art. 30.2ª — as AEAT publishes it for 2025",
        url: "https://sede.agenciatributaria.gob.es/Sede/irpf/empresarios-individuales-profesionales/regimenes-determinar-rendimiento-actividad/estimacion-directa-simplificada.html",
      },
      {
        parameter: "Límite anual de esa deducción",
        seeded: es.autonomo.expenseCap,
        published: 2000,
        source: "Reglamento del IRPF, art. 30.2ª",
        url: "https://sede.agenciatributaria.gob.es/Sede/irpf/empresarios-individuales-profesionales/regimenes-determinar-rendimiento-actividad/estimacion-directa-simplificada.html",
      },
    ],
  },
  {
    code: "PT",
    section: "selfEmployed",
    covers: ["taxableCoefficient", "socialEffectiveRate"],
    rows: [
      {
        parameter: "Coeficiente do regime simplificado, prestações de serviços do art. 151.º",
        seeded: pt.selfEmployed.taxableCoefficient,
        published: 0.75,
        source: "Código do IRS, art. 31.º n.º 1 b)",
        url: "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/Pages/irs31.aspx",
      },
      {
        parameter: "Contribuição efetiva sobre a faturação",
        seeded: pt.selfEmployed.socialEffectiveRate,
        // 21.4% charged on a relevant income of 70% of services turnover
        published: 0.1498,
        source: "Guia Prático — Regime dos Trabalhadores Independentes, Segurança Social",
        url: "https://www.seg-social.pt/trabalhadores-independentes",
      },
    ],
  },
  {
    code: "NL",
    section: "selfEmployed",
    covers: ["entrepreneurDeduction", "profitExemptionRate", "zvwRate", "zvwCeiling"],
    rows: [
      {
        parameter: "Zelfstandigenaftrek 2025",
        seeded: nl.selfEmployed.entrepreneurDeduction,
        published: 2470,
        source: "Belastingdienst — Zelfstandigenaftrek 2025",
        url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/verandering_inkomstenbelasting_vorige_jaren/veranderingen-inkomstenbelasting-2025/ondernemersaftrek-2025/zelfstandigenaftrek-2025",
      },
      {
        parameter: "Mkb-winstvrijstelling",
        seeded: nl.selfEmployed.profitExemptionRate,
        published: 0.127,
        source: "Belastingdienst — Mkb-winstvrijstelling",
        url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/winst/inkomstenbelasting/inkomstenbelasting_voor_ondernemers/mkb_winstvrijstelling",
      },
      {
        parameter: "Inkomensafhankelijke bijdrage Zvw 2025",
        seeded: nl.selfEmployed.zvwRate,
        published: 0.0526,
        source: "Belastingdienst — Percentages inkomensafhankelijke bijdrage Zvw",
        url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw",
      },
      {
        parameter: "Maximum bijdrage-inkomen Zvw 2025",
        seeded: nl.selfEmployed.zvwCeiling,
        published: 75864,
        source: "Belastingdienst — Percentages inkomensafhankelijke bijdrage Zvw",
        url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw",
      },
    ],
  },
  {
    code: "RO",
    section: "selfEmployed",
    covers: [
      "casRate",
      "cassRate",
      "casBaseMonths",
      "casThresholdMonths",
      "cassFloorMonths",
      "cassCeilingMonths",
    ],
    rows: [
      {
        parameter: "Cota contribuției de asigurări sociale",
        seeded: ro.selfEmployed.casRate,
        published: 0.25,
        source: "Codul fiscal, art. 138 lit. a)",
        url: "https://www.noulcodfiscal.ro/titlu-5/capitol-2/sectiune-6/articol-138.html",
      },
      {
        parameter: "Cota contribuției de asigurări sociale de sănătate",
        seeded: ro.selfEmployed.cassRate,
        published: 0.1,
        source: "Codul fiscal, art. 156",
        url: "https://www.noulcodfiscal.ro/titlu-5/capitol-3/sectiune-3/articol-156.html",
      },
      {
        parameter: "Plafoanele de la care se datorează CAS, în salarii minime",
        seeded: ro.selfEmployed.casThresholdMonths,
        published: [12, 24],
        source: "Codul fiscal, art. 148 alin. (1) și (2)",
        url: "https://www.noulcodfiscal.ro/titlu-5/capitol-2/sectiune-6/articol-148.html",
      },
      {
        parameter: "Bazele anuale de calcul al CAS, în salarii minime",
        seeded: ro.selfEmployed.casBaseMonths,
        // the same two numbers as the row above and not the same fact: one
        // says when the contribution starts, the other what it is charged on,
        // and a base that ignores income is the whole shape of the regime
        published: [12, 24],
        source: "Codul fiscal, art. 148 alin. (2) lit. a) și b)",
        url: "https://www.noulcodfiscal.ro/titlu-5/capitol-2/sectiune-6/articol-148.html",
      },
      {
        parameter: "Plafonul maxim al bazei anuale de calcul al CASS, în salarii minime",
        seeded: ro.selfEmployed.cassCeilingMonths,
        published: 60,
        source: "Codul fiscal, art. 170 alin. (1)",
        url: "https://www.noulcodfiscal.ro/titlu-5/capitol-3/sectiune-5/articol-170.html",
      },
      {
        parameter: "Plafonul minim al bazei anuale de calcul al CASS, în salarii minime",
        seeded: ro.selfEmployed.cassFloorMonths,
        // not in art. 170 with the ceiling, but in the article about paying:
        // someone under the floor pays the difference up to it
        published: 6,
        source: "Codul fiscal, art. 174 alin. (5)",
        url: "https://www.noulcodfiscal.ro/titlu-5/capitol-3/sectiune-5/articol-174.html",
      },
      {
        parameter: "Salariul de bază minim brut pe țară garantat în plată, 1 ianuarie 2025",
        // every threshold above is a multiple of this one number, so it is
        // countersigned here even though it sits outside the section
        seeded: ro.minimumWageMonthly,
        published: 4050,
        source: "HG nr. 1506/2024, M. Of. nr. 1185 din 28 noiembrie 2024",
        url: "https://mmuncii.ro/j33/index.php/ro/comunicare/comunicate-de-presa/7516-20241127-cp-salariu-minim-ianuarie-2025",
      },
    ],
  },
  {
    code: "IE",
    section: "selfEmployed",
    covers: [
      "earnedIncomeCredit",
      "incomeFloor",
      "minimumPrsi",
      "uscSurchargeRate",
      "uscSurchargeThreshold",
    ],
    rows: [
      {
        parameter: "Earned Income Tax Credit 2025",
        seeded: ie.selfEmployed.earnedIncomeCredit,
        published: 2000,
        source: "Revenue — Tax rates, bands and reliefs, 2025 column",
        url: "https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx",
      },
      {
        parameter: "Class S PRSI income floor",
        seeded: ie.selfEmployed.incomeFloor,
        published: 5000,
        source: "Department of Social Protection — Class S PRSI (self-employed under €5,000 not liable)",
        url: "https://www.gov.ie/en/department-of-social-protection/publications/prsi-class-s-rates/",
      },
      {
        parameter: "Class S minimum annual contribution 2025",
        seeded: ie.selfEmployed.minimumPrsi,
        // raised from €500 on 1 October 2024, so this is the first full year of it
        published: 650,
        source: "Department of Social Protection — PRSI Class S rates",
        url: "https://www.gov.ie/en/department-of-social-protection/publications/prsi-class-s-rates/",
      },
      {
        parameter: "USC surcharge on self-assessed income",
        seeded: ie.selfEmployed.uscSurchargeRate,
        published: 0.03,
        source: "s.531AN(2) Taxes Consolidation Act 1997",
        url: "https://www.revenue.ie/en/jobs-and-pensions/usc/standard-rates-thresholds.aspx",
      },
      {
        parameter: "Threshold the USC surcharge starts at",
        seeded: ie.selfEmployed.uscSurchargeThreshold,
        published: 100000,
        source: "s.531AN(2) TCA 1997",
        url: "https://www.revenue.ie/en/jobs-and-pensions/usc/standard-rates-thresholds.aspx",
      },
      {
        parameter: "Class S PRSI rate 2025, blended across the 1 October change",
        // 4.1% to 30 September and 4.2% after it; Revenue publishes exactly this
        // blend for the self-assessed, which is why the employee rule carries it too
        seeded: ie.prsi.rate,
        published: 0.04125,
        source: "Advance Notice of PRSI changes 2025 + Revenue self-assessment blended rate",
        url: "https://www.gov.ie/en/department-of-social-protection/publications/prsi-class-s-rates/",
      },
    ],
  },
  {
    code: "BE",
    section: "selfEmployed",
    covers: ["socialRate", "upperRate", "rateThreshold", "ceilingAnnual", "minimumBase"],
    rows: [
      {
        parameter: "Bijdragevoet op het gedeelte onder het tussenplafond",
        seeded: be.selfEmployed.socialRate,
        published: 0.205,
        source: "RSVZ — Sociale bijdragen 2025, algemene categorie",
        url: "https://socialsecurity.belgium.be/sites/default/files/content/docs/nl/sociaal-beleid-vorm-geven/zelfstandigen/bijdragennota_2025_tabel_n.pdf",
      },
      {
        parameter: "Bijdragevoet tussen de twee plafonds",
        seeded: be.selfEmployed.upperRate,
        published: 0.1416,
        source: "RSVZ — Sociale bijdragen 2025, algemene categorie",
        url: "https://socialsecurity.belgium.be/sites/default/files/content/docs/nl/sociaal-beleid-vorm-geven/zelfstandigen/bijdragennota_2025_tabel_n.pdf",
      },
      {
        parameter: "Tussenplafond 2025",
        seeded: be.selfEmployed.rateThreshold,
        published: 73447.52,
        source: "RSVZ — Sociale bijdragen 2025",
        url: "https://socialsecurity.belgium.be/sites/default/files/content/docs/nl/sociaal-beleid-vorm-geven/zelfstandigen/bijdragennota_2025_tabel_n.pdf",
      },
      {
        parameter: "Maximumplafond 2025",
        seeded: be.selfEmployed.ceilingAnnual,
        // the figure the rule carried before this audit was a rounded 105,000,
        // and the 2024 rule carried this one
        published: 108238.4,
        source: "RSVZ — Sociale bijdragen 2025",
        url: "https://socialsecurity.belgium.be/sites/default/files/content/docs/nl/sociaal-beleid-vorm-geven/zelfstandigen/bijdragennota_2025_tabel_n.pdf",
      },
      {
        parameter: "Minimum I, algemene categorie 2025",
        seeded: be.selfEmployed.minimumBase,
        published: 17008.88,
        source: "RSVZ — Sociale bijdragen 2025, minimum vermeld bij de 20,50%-schijf",
        url: "https://socialsecurity.belgium.be/sites/default/files/content/docs/nl/sociaal-beleid-vorm-geven/zelfstandigen/bijdragennota_2025_tabel_n.pdf",
      },
      {
        parameter: "Maximaal toerekenbaar beroepsinkomen (huwelijksquotiënt), aj. 2026",
        // shared with the employee rule, and the figure that was two assessment
        // years stale before this audit
        seeded: be.maritalQuotient.cap,
        published: 13460,
        source: "Geïndexeerde bedragen inzake inkomstenbelastingen, aanslagjaar 2026",
        url: "https://bnr.be/media/odwhpsfk/ge%C3%AFndexeerde-bedragen-aj-2026.pdf",
      },
      {
        parameter: "Verhoging van de belastingvrije som voor 1, 2, 3 en 4 kinderen, aj. 2026",
        seeded: be.childAllowance,
        published: [1980, 5110, 11440, 18510],
        source: "Geïndexeerde bedragen inzake inkomstenbelastingen, aanslagjaar 2026",
        url: "https://bnr.be/media/odwhpsfk/ge%C3%AFndexeerde-bedragen-aj-2026.pdf",
      },
      {
        parameter: "Maximumbedrag van de forfaitaire beroepskosten, aj. 2026",
        seeded: be.professionalExpenses.cap,
        published: 5930,
        source: "Geïndexeerde bedragen aj. 2026 — werknemers & zelfstandigen met winst",
        url: "https://bnr.be/media/odwhpsfk/ge%C3%AFndexeerde-bedragen-aj-2026.pdf",
      },
      {
        parameter: "Maximumbedrag van het belastingkrediet per kind ten laste",
        // the indexed tables print 570; the indexation was frozen, and the
        // figure that applies is the aanslagjaar 2025 one
        seeded: be.childTaxCredit,
        published: 550,
        source: "Circulaire 2026/C/6 over de bevriezing van de indexering van fiscale uitgaven",
        url: "https://financien.belgium.be/",
      },
    ],
  },
  {
    code: "SE",
    section: "selfEmployed",
    covers: ["socialRate"],
    rows: [
      {
        parameter: "Egenavgifter, född 1959 eller senare",
        seeded: se.selfEmployed.socialRate,
        published: 0.2897,
        source: "Skatteverket — Belopp och procent, inkomstår 2025",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2025.4.262c54c219391f2e96342eb.html",
      },
      {
        parameter: "Prisbasbelopp 2025",
        // the one number the grundavdrag and the jobbskatteavdrag are both
        // written in multiples of, so it moves every figure Sweden publishes
        seeded: se.priceBase,
        published: 58800,
        source: "Skatteverket — Skiktgränser, brytpunkter, prisbasbelopp m.m.",
        url: "https://www.skatteverket.se/download/18.1522bf3f19aea8075ba4a0/1765193942058/tabell-skiktgranser-2020-2026.pdf",
      },
      {
        parameter: "Skiktgräns för statlig inkomstskatt 2025",
        seeded: se.stateThreshold,
        published: 625800,
        source: "Skatteverket — Skiktgränser, brytpunkter, prisbasbelopp m.m.",
        url: "https://www.skatteverket.se/download/18.1522bf3f19aea8075ba4a0/1765193942058/tabell-skiktgranser-2020-2026.pdf",
      },
      {
        parameter: "Grundavdraget, 63 kap. 3 § IL, i prisbasbelopp",
        // read out as the statute prints it: where each band ends, what the
        // allowance is worth where it begins, and how fast it moves across
        seeded: se.basicAllowance.bands.flatMap((b) => [b.upTo, b.base, b.rate]),
        published: [
          0.99, 0.423, 0, 2.72, 0.423, 0.2, 3.11, 0.77, 0, 7.88, 0.77, -0.1, null, 0.293, 0,
        ],
        source: "63 kap. 3 § inkomstskattelagen (1999:1229)",
        url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/inkomstskattelag-19991229_sfs-1999-1229/",
      },
      {
        parameter: "Jobbskatteavdragets underlag 2025, 67 kap. 7 § IL, i prisbasbelopp",
        seeded: se.jobTaxCredit.bands.flatMap((b) => [b.upTo, b.base, b.rate]),
        // the constants are what the previous band reaches: 0.91 + 0.3874 ×
        // 2.33 is 1.813, and 1.813 + 0.199 × 4.84 is 2.776, so the table
        // checks itself
        published: [0.91, 0, 1, 3.24, 0.91, 0.3874, 8.08, 1.813, 0.199, null, 2.776, 0],
        source: "67 kap. 7 § IL, nuvarande lydelse i prop. 2025/26:32",
        url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/proposition/sankt-skatt-pa-arbetsinkomster-pension-och-sjuk-_hd0332/html/",
      },
      {
        parameter: "Skattereduktion för förvärvsinkomster, högsta belopp",
        seeded: se.earnedIncomeCredit.cap,
        published: 1500,
        source: "67 kap. 47 § IL",
        url: "https://www.skatteverket.se/privat/skatter/arbeteochinkomst/skattereduktioner.4.3810a01c150939e893f1a17e.html",
      },
      {
        parameter: "Arbetsgivaravgifter 2025",
        seeded: se.employerRate,
        published: 0.3142,
        source: "Skatteverket — Belopp och procent, inkomstår 2025",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2025.4.262c54c219391f2e96342eb.html",
      },
    ],
  },
  {
    code: "DK",
    // Denmark has no self-employed-only parameters: a sole trader outside the
    // virksomhedsordning meets exactly the employee's figures, which is the
    // finding rather than an omission. The rows below are therefore the whole
    // rule's, and the section held to them is the one the model still keys off.
    section: "employmentAllowance",
    covers: ["rate", "cap"],
    rows: [
      {
        parameter: "Arbejdsmarkedsbidrag",
        seeded: dk.labourMarketRate,
        published: 0.08,
        source: "§1 arbejdsmarkedsbidragsloven",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Bundskat 2025",
        seeded: dk.bottomRate,
        published: 0.1201,
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Topskat 2025",
        seeded: dk.topRate,
        published: 0.15,
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Topskattegrænse 2025, efter AM-bidrag",
        // 665,000 before the labour market contribution, which is the figure
        // most tables print — this is the same threshold net of the 8%
        seeded: dk.topThreshold,
        published: 611800,
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Personfradrag 2025",
        seeded: dk.personalAllowance,
        published: 51600,
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Beskæftigelsesfradrag 2025, procent og maksimum",
        // the maximum had been updated to the 2025 figure and the percentage
        // left at 2024's, so the allowance reached its ceiling 60,000 kr of
        // income later than it does
        seeded: [dk.employmentAllowance.rate, dk.employmentAllowance.cap],
        published: [0.123, 55600],
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Ekstra beskæftigelsesfradrag til enlige forsørgere 2025",
        seeded: [dk.loneParentAllowance.rate, dk.loneParentAllowance.cap],
        published: [0.115, 48300],
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Jobfradrag 2025: procent, bundgrænse og maksimum",
        seeded: [dk.jobAllowance.rate, dk.jobAllowance.from ?? 0, dk.jobAllowance.cap],
        published: [0.045, 224500, 2900],
        source: "Skattestyrelsen — Beskæftigelses- og jobfradrag, satser 2025",
        url: "https://skat.dk/en-us/individuals/deductions-and-allowances/deductions-and-allowances-when-working/employment-and-job-allowances",
      },
      {
        parameter: "Skatteloft for personlig indkomst 2025",
        seeded: dk.taxCeiling,
        published: 0.5207,
        source: "Skatteguiden — skattesatser 2025 (§19 personskatteloven)",
        url: "https://www.skatteguiden.dk/skattesatser/",
      },
      {
        parameter: "Kommuneskat, landsgennemsnit 2025",
        seeded: (dk.regions ?? []).find((r) => r.default)?.municipalRate ?? 0,
        published: 0.25068,
        source: "Skatteguiden — kommuneskat (gennemsnit) 2025",
        url: "https://www.skatteguiden.dk/skattesatser/",
      },
    ],
  },
  {
    code: "BG",
    section: "selfEmployed",
    covers: ["socialRate", "expenseRate", "minimumBaseMonthly"],
    rows: [
      {
        parameter: "Осигурителни вноски за самоосигуряващо се лице",
        // 14.8% пенсионен фонд + 5% универсален пенсионен фонд + 8% здравно,
        // без фонда за общо заболяване и майчинство, който е по избор
        seeded: bg.selfEmployed.socialRate,
        published: 0.278,
        source: "КСО чл. 4а и ЗЗО чл. 40 — размери за 2025 г.",
        url: "https://nra.bg/wps/portal/nra/osiguryavane/osiguritelen-dohod-2",
      },
      {
        parameter: "Нормативно признати разходи, свободни професии",
        seeded: bg.selfEmployed.expenseRate,
        published: 0.25,
        source: "чл. 29 ал. 1 т. 3 ЗДДФЛ",
        url: "https://nra.bg/",
      },
      {
        parameter: "Минимален месечен осигурителен доход за самоосигуряващите се, от 1 април 2025",
        seeded: bg.selfEmployed.minimumBaseMonthly,
        published: 1077,
        source: "Закон за бюджета на ДОО за 2025 г. — повишен от 933 лв. на 1 април",
        url: "https://nra.bg/wps/portal/nra/osiguryavane/osiguritelen-dohod-2",
      },
      {
        parameter: "Максимален месечен осигурителен доход, от 1 април 2025",
        // the same ceiling bounds the employee, the self-insured and the
        // employer, which is why it sits here rather than in three places
        seeded: bg.socialCeilingMonthly,
        published: 4130,
        source: "Закон за бюджета на ДОО за 2025 г. — повишен от 3 750 лв. на 1 април",
        url: "https://nra.bg/wps/portal/nra/osiguryavane/osiguritelen-dohod-2",
      },
      {
        parameter: "Осигурителни вноски за сметка на работника",
        seeded: bg.employeeSocialRate,
        published: 0.1378,
        source: "КСО и ЗЗО — 6,58 + 2,2 + 1,4 + 0,4 + 3,2 на сто за 2025 г.",
        url: "https://nra.bg/wps/portal/nra/osiguryavane/osiguritelen-dohod-2",
      },
      {
        parameter: "Осигурителни вноски за сметка на работодателя",
        seeded: bg.employerRate,
        published: 0.1892,
        source: "КСО и ЗЗО — 8,22 + 2,8 + 2,1 + 0,6 + 4,8 + 0,4 на сто за 2025 г.",
        url: "https://nra.bg/wps/portal/nra/osiguryavane/osiguritelen-dohod-2",
      },
      {
        parameter: "Данъчно облекчение за деца, едно / две / три и повече",
        seeded: bg.childRelief,
        published: [6000, 12000, 18000],
        source: "чл. 22в ЗДДФЛ, размери за 2025 г.",
        url: "https://nra.bg/wps/portal/nra/taxes/godishen-danak-varhu-dohdite/Danuchni_oblekchenia_za-deca",
      },
      {
        parameter: "Данъчна ставка",
        seeded: bg.rate,
        published: 0.1,
        source: "чл. 48 ЗДДФЛ",
        url: "https://nra.bg/",
      },
    ],
  },
  {
    code: "EE",
    section: "selfEmployed",
    covers: ["socialRate", "minimumBaseAnnual", "maximumBaseAnnual"],
    rows: [
      {
        parameter: "Sotsiaalmaksu määr",
        seeded: ee.selfEmployed.socialRate,
        published: 0.33,
        source: "Sotsiaalmaksuseadus § 7",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/social-tax",
      },
      {
        parameter: "FIE sotsiaalmaksu miinimumkohustuse aluseks olev aastane summa 2025",
        // twelve times the €820 monthly rate, which is what the €811.80
        // quarterly obligation EMTA publishes is a quarter of
        seeded: ee.selfEmployed.minimumBaseAnnual,
        published: 9840,
        source: "EMTA — 2025. aasta maksumuudatused (kuumäär 820 €)",
        url: "https://www.emta.ee/uudised/2025-aasta-maksumuudatused",
      },
      {
        parameter: "FIE sotsiaalmaksu maksimaalne aastane baas 2025",
        // ten minimum wages a month, twelve months: 886 × 10 × 12, which caps
        // the obligation at €35,085.60
        seeded: ee.selfEmployed.maximumBaseAnnual,
        published: 106320,
        source: "Sotsiaalmaksuseadus § 2 lg 4 — 10-kordne kuu miinimumpalk",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/social-tax",
      },
      {
        parameter: "Tulumaksu määr 2025",
        seeded: ee.rate,
        published: 0.22,
        source: "Tulumaksuseadus § 4 — tõusis 20%-lt 2025. aastal",
        url: "https://www.emta.ee/uudised/2025-aasta-maksumuudatused",
      },
      {
        parameter: "Maksuvaba tulu ja selle vähenemise piirid",
        seeded: [
          ee.basicExemption.max,
          ee.basicExemption.phaseOutFrom,
          ee.basicExemption.phaseOutTo,
        ],
        published: [7848, 14400, 25200],
        source: "Tulumaksuseadus § 23 lg 2",
        url: "https://www.emta.ee/uudised/2025-aasta-maksumuudatused",
      },
      {
        parameter: "Töötuskindlustusmakse ja kogumispensioni makse, töötaja osa",
        seeded: [ee.unemploymentRate, ee.pensionRate],
        published: [0.016, 0.02],
        source: "EMTA — maksumäärad 2025",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/social-tax",
      },
      {
        parameter: "Tööandja sotsiaalmaks ja töötuskindlustusmakse kokku",
        seeded: ee.employerSocialRate,
        published: 0.338,
        source: "SMS § 7 (33%) ja tööandja töötuskindlustusmakse 0,8%",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/social-tax",
      },
    ],
  },
  {
    code: "IS",
    section: "selfEmployed",
    covers: ["contributionRate"],
    rows: [
      {
        parameter: "Iðgjöld á reiknað endurgjald",
        // 4% employee pension + 11.5% employer pension + 6.35% tryggingagjald,
        // all of which a sole trader pays on the remuneration they set
        seeded: is.selfEmployed.contributionRate,
        published: 0.2185,
        source: "Skatturinn — reiknað endurgjald og tryggingagjald 2025",
        url: "https://www.skatturinn.is/einstaklingar/helstutolur/2025/",
      },
      {
        parameter: "Persónuafsláttur 2025, á ári",
        // the published annual figure; twelve times the published monthly one
        // is 824,292, and the law prints 824,288
        seeded: is.personalCredit,
        published: 824288,
        source: "Skatturinn — helstu tölur og prósentur 2025",
        url: "https://www.skatturinn.is/einstaklingar/helstutolur/2025/",
      },
      {
        parameter: "Tekjuskattur ríkisins, þrepin þrjú",
        // adding the 14.94% average útsvar to each gives 31.49%, 37.99% and
        // 46.29%, which are the withholding percentages Skatturinn publishes
        seeded: is.stateBands.map((b) => b.rate),
        published: [0.1655, 0.2305, 0.3135],
        source: "lög nr. 90/2003 § 66, staðgreiðsluhlutföll 2025",
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2025/",
      },
      {
        parameter: "Þrepamörk 2025, á ári",
        // twelve times the monthly 472,005 and 1,325,127 the table prints
        seeded: is.stateBands.map((b) => b.upTo),
        published: [5664060, 15901524, null],
        source: "Skatturinn — skattþrep í staðgreiðslu 2025",
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2025/",
      },
      {
        parameter: "Vegið meðalútsvar 2025",
        seeded: (is.regions ?? []).find((r) => r.default)?.municipalRate ?? 0,
        published: 0.1494,
        source: "Stjórnarráðið — skattabreytingar á árinu 2025 (hækkar um 0,01 prósentustig)",
        url: "https://www.stjornarradid.is/efst-a-baugi/frettir/stok-frett/2024/12/20/Skattabreytingar-a-arinu-2025/",
      },
      {
        parameter: "Lífeyrisiðgjald launþega og launagreiðanda",
        seeded: [is.pensionRate, is.employerPensionRate],
        published: [0.04, 0.115],
        source: "lög nr. 129/1997 — lágmarksiðgjald 15,5%, skipt 4% og 11,5%",
        url: "https://www.skatturinn.is/einstaklingar/helstutolur/2025/",
      },
      {
        parameter: "Tryggingagjald 2025",
        seeded: is.employerSocialRate,
        published: 0.0635,
        source: "Skatturinn — tryggingagjald 2025",
        url: "https://www.skatturinn.is/einstaklingar/helstutolur/2025/",
      },
    ],
  },
  {
    code: "PL",
    regime: "ryczalt",
    // the regime has no self-employed sub-section: the whole parameter set is
    // what only it reads, so the whole parameter set is what is held here
    covers: ["rate", "zusAnnual", "healthDeductibleShare", "healthTiers"],
    rows: [
      {
        parameter: "Stawka ryczałtu dla usług IT (PKWiU 62.01, 62.02)",
        seeded: ryczalt.rate,
        published: 0.12,
        source: "art. 12 ust. 1 pkt 2b ustawy o zryczałtowanym podatku dochodowym",
        url: "https://www.podatki.gov.pl/pit/",
      },
      {
        parameter: "Miesięczna składka zdrowotna w 2025 r., trzy progi",
        // 9% of 60%, 100% and 180% of 8,549.18 zł, the Q4 2024 average wage
        seeded: ryczalt.healthTiers.map((t) => t.monthly),
        published: [461.66, 769.43, 1384.97],
        source: "Obwieszczenie Prezesa GUS z 22 stycznia 2025 r. + art. 81 ustawy zdrowotnej",
        url: "https://www.zus.pl/",
      },
      {
        parameter: "Progi przychodu dla składki zdrowotnej",
        seeded: ryczalt.healthTiers.map((t) => t.upToRevenue),
        published: [60000, 300000, null],
        source: "art. 81 ust. 2e ustawy o świadczeniach opieki zdrowotnej",
        url: "https://www.zus.pl/",
      },
      {
        parameter: "Odliczenie połowy składki zdrowotnej od przychodu",
        seeded: ryczalt.healthDeductibleShare,
        published: 0.5,
        source: "art. 11 ust. 1a ustawy o zryczałtowanym podatku dochodowym",
        url: "https://www.podatki.gov.pl/pit/",
      },
      {
        parameter: "Roczne składki ZUS (duży ZUS z chorobowym i FP)",
        // the same figure the linear regime carries, since the social
        // contributions do not depend on which income tax was chosen
        seeded: ryczalt.zusAnnual,
        published: 21287.52,
        source: "ZUS — składki na ubezpieczenia społeczne w 2025 r.",
        url: "https://www.zus.pl/",
      },
    ],
  },
  {
    code: "PL",
    section: "linear",
    covers: ["rate", "zusAnnual", "healthRate", "healthDeductibleLimit"],
    rows: [
      {
        parameter: "Stawka podatku liniowego",
        seeded: pl.linear.rate,
        published: 0.19,
        source: "Ustawa o podatku dochodowym od osób fizycznych, art. 30c",
        url: "https://www.podatki.gov.pl/pit/",
      },
      {
        parameter: "Roczne składki ZUS (duży ZUS z chorobowym i FP)",
        seeded: pl.linear.zusAnnual,
        // 1,773.96 a month on the 5,203.80 declared base, twelve months
        published: 21287.52,
        source: "ZUS — składki na ubezpieczenia społeczne w 2025 r.",
        url: "https://www.zus.pl/",
      },
      {
        parameter: "Stawka składki zdrowotnej na podatku liniowym",
        seeded: pl.linear.healthRate,
        published: 0.049,
        source: "Ustawa o świadczeniach opieki zdrowotnej, art. 79a",
        url: "https://www.zus.pl/",
      },
      {
        parameter: "Limit odliczenia składki zdrowotnej w 2025 r.",
        seeded: pl.linear.healthDeductibleLimit,
        published: 12900,
        source: "Obwieszczenie Ministra Finansów z 17 grudnia 2024 r. (M.P. 2024 poz. 1084)",
        url: "https://www.podatki.gov.pl/pit/",
      },
    ],
  },
];

describe("the self-employed rules, countersigned against primary sources", () => {
  for (const check of checks) {
    describe(check.code, () => {
      for (const row of check.rows) {
        it(`${row.parameter} is what ${row.source} publishes`, () => {
          expect(row.seeded, row.url).toEqual(row.published);
        });
      }

      // A rate nobody countersigned is the failure this whole file exists to
      // prevent, and the quiet way to get one is to add a parameter rather than
      // change one. This holds the country's self-employed section to the rows
      // above; the scale and the allowances it shares with the employee rule
      // are that rule's evidence to carry, not this file's.
      it("has a countersignature for every parameter in its self-employed section", () => {
        const rule = selfEmployedRule(check.code, check.regime);
        const params = rule.params as Record<string, object>;
        const section = check.section ? params[check.section] : params;
        expect(Object.keys(section).sort()).toEqual([...check.covers].sort());
      });
    });
  }

  // The employee regimes were checked against national calculators; these have
  // none to check against, which is why they are checked parameter by parameter
  // instead. Read off the seed rather than listed here, so a seventh
  // self-employed rule cannot reach `verified` without coming through this file
  // — which is the whole point of writing the countersignature down.
  it("covers every self-employed rule the product calls verified", () => {
    const verified = rules
      .filter((r) => r.employmentType === "self_employed" && r.status === "verified")
      .map((r) => `${r.countryCode}${r.regime ? `:${r.regime}` : ""} ${r.taxYear}`)
      .sort();
    expect(verified).toEqual(
      checks.map((c) => `${c.code}${c.regime ? `:${c.regime}` : ""} 2025`).sort(),
    );
  });
});
