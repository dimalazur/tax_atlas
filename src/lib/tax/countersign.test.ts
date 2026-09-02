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
import type { GBParams } from "./countries/GB";
import type { CHParams } from "./countries/CH";
import type { CYParams } from "./countries/CY";
import type { FIParams } from "./countries/FI";
import type { GRParams } from "./countries/GR";
import type { HRParams } from "./countries/HR";
import type { HUParams } from "./countries/HU";
import type { ITParams } from "./countries/IT";
import type { ISParams } from "./countries/IS";
import type { LTParams } from "./countries/LT";
import type { LUParams } from "./countries/LU";
import type { MTParams } from "./countries/MT";
import { differentiatedOrNull, flatMonthlyOrNull, type LVParams } from "./countries/LV";
import type { SIParams } from "./countries/SI";
import type { SKParams } from "./countries/SK";
import type { NLParams } from "./countries/NL";
import type { NOParams } from "./countries/NO";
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

/**
 * One published figure, or a published table read out in the order it is
 * printed. `null` stands for a bound the published rule does not have — an open
 * top band, or a taper the year in question had not yet invented.
 */
type Figure = number | null | (number | null)[];

interface Countersigned {
  /** the parameter as its own authority names it */
  parameter: string;
  /** what the shipped rule says */
  seeded: Figure;
  /** what the document says */
  published: Figure;
  /** the document and the article inside it, precise enough to look the number up */
  source: string;
  /** the document itself: a deep link, never an authority's front door */
  url: string;
}

/**
 * The same row, for a figure whose own authority publishes something else:
 * `published` is what the document says *instead of* what we ship. It cannot be
 * signed — a countersignature quoting a number its document contradicts is the
 * defect this file exists to catch — but the divergence is a fact about the
 * world too, and one that should fail here the day somebody resolves it, so the
 * row can go back where it belongs.
 */
type Diverging = Countersigned;

interface CountryCheck {
  code: string;
  /** the special regime, where the rule being countersigned is not the general one */
  regime?: string;
  /** the year this check reads; the current one unless said otherwise */
  taxYear?: number;
  /** the params key holding what only the self-employed path reads, or the whole
   * parameter set where the regime has no separate section of its own */
  section?: string;
  /** every key of that section a row below accounts for */
  covers: string[];
  rows: Countersigned[];
  /** the figures this country cannot sign, and what its authority says instead */
  diverging?: Diverging[];
}

const selfEmployedRule = (code: string, regime?: string, taxYear = 2025) => {
  const rule = rules.find(
    (r) =>
      r.countryCode === code &&
      r.employmentType === "self_employed" &&
      r.taxYear === taxYear &&
      (r.regime ?? undefined) === regime,
  );
  if (!rule) throw new Error(`no ${taxYear} self-employed rule seeded for ${code}`);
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
const lt = selfEmployedRule("LT").params as LTParams;
const lv = selfEmployedRule("LV").params as LVParams;
const sk = selfEmployedRule("SK").params as SKParams;
const si = selfEmployedRule("SI").params as SIParams;
const hr = selfEmployedRule("HR").params as HRParams;
const hu = selfEmployedRule("HU").params as HUParams;
const gr = selfEmployedRule("GR").params as GRParams;
const fi = selfEmployedRule("FI").params as FIParams;
const cy = selfEmployedRule("CY").params as CYParams;
const mt = selfEmployedRule("MT").params as MTParams;
const lu = selfEmployedRule("LU").params as LUParams;
const gb = selfEmployedRule("GB").params as GBParams;
const no = selfEmployedRule("NO").params as NOParams;
const ch = selfEmployedRule("CH").params as CHParams;
/** the canton, and its scale narrowed to the shape that canton publishes */
/** a canton of a given year's parameters, and its scale narrowed to what that canton publishes */
const cantonOf = (p: CHParams, code: string) => p.regions.find((r) => r.code === code)!;
const tariffs = (p: CHParams, code: string) => {
  const scale = cantonOf(p, code).scale;
  if (scale.kind !== "tariffs") throw new Error(`${code} does not publish two tariffs`);
  return scale;
};
const bareme = (p: CHParams, code: string) => {
  const scale = cantonOf(p, code).scale;
  if (scale.kind !== "splitting") throw new Error(`${code} does not tax by splitting`);
  return scale;
};
// the prior year, now that it has been checked against the tables published
// for it rather than reconstructed from the current year's
const gb24 = selfEmployedRule("GB", undefined, 2024).params as GBParams;
const no24 = selfEmployedRule("NO", undefined, 2024).params as NOParams;
const ch24 = selfEmployedRule("CH", undefined, 2024).params as CHParams;
const ee24 = selfEmployedRule("EE", undefined, 2024).params as EEParams;
const cy24 = selfEmployedRule("CY", undefined, 2024).params as CYParams;
const bg24 = selfEmployedRule("BG", undefined, 2024).params as BGParams;
const ro24 = selfEmployedRule("RO", undefined, 2024).params as ROParams;
const hu24 = selfEmployedRule("HU", undefined, 2024).params as HUParams;
const pl24 = selfEmployedRule("PL", undefined, 2024).params as PLParams;
const plRyczalt24 = selfEmployedRule("PL", "ryczalt", 2024).params as PLRyczaltParams;
const cz24 = selfEmployedRule("CZ", undefined, 2024).params as CZParams;
const is24 = selfEmployedRule("IS", undefined, 2024).params as ISParams;
const mt24 = selfEmployedRule("MT", undefined, 2024).params as MTParams;
const sk24 = selfEmployedRule("SK", undefined, 2024).params as SKParams;
const si24 = selfEmployedRule("SI", undefined, 2024).params as SIParams;
const hr24 = selfEmployedRule("HR", undefined, 2024).params as HRParams;
const lv24 = selfEmployedRule("LV", undefined, 2024).params as LVParams;
const lt24 = selfEmployedRule("LT", undefined, 2024).params as LTParams;
const gr24 = selfEmployedRule("GR", undefined, 2024).params as GRParams;
const at24 = selfEmployedRule("AT", undefined, 2024).params as ATParams;
const be24 = selfEmployedRule("BE", undefined, 2024).params as BEParams;
const dk24 = selfEmployedRule("DK", undefined, 2024).params as DKParams;
const fi24 = selfEmployedRule("FI", undefined, 2024).params as FIParams;
const ie24 = selfEmployedRule("IE", undefined, 2024).params as IEParams;
const de24 = selfEmployedRule("DE", undefined, 2024).params as DEParams;
const es24 = selfEmployedRule("ES", undefined, 2024).params as ESParams;
const fr24 = selfEmployedRule("FR", undefined, 2024).params as FRParams;
const it24 = selfEmployedRule("IT", undefined, 2024).params as ITParams;
/** Italy's current year, named for its year because a bare `it` is vitest's */
const it25 = selfEmployedRule("IT").params as ITParams;
/** one of Italy's regions, whose surcharges are as much a published figure as the scale */
const itRegion = (p: ITParams, code: string) => p.regions.find((r) => r.code === code)!;
/** its scale read out the way the Dipartimento delle Finanze prints it: bounds, then rates */
const itScale = (p: ITParams, code: string) => [
  ...itRegion(p, code).regionalBrackets.map((b) => b.upTo),
  ...itRegion(p, code).regionalBrackets.map((b) => b.rate),
];
const lu24 = selfEmployedRule("LU", undefined, 2024).params as LUParams;
const nl24 = selfEmployedRule("NL", undefined, 2024).params as NLParams;
const pt24 = selfEmployedRule("PT", undefined, 2024).params as PTParams;
const se24 = selfEmployedRule("SE", undefined, 2024).params as SEParams;

/** 2024's earned income deduction in the only shape that has one; null would fail the rows below */
const fi24Earned = fi24.earnedIncomeDeduction;

/** 2024's allowance in the only shape that has a slope; null would fail the row below */
const lv24Withdrawal = differentiatedOrNull(lv24.nonTaxable);

const checks: CountryCheck[] = [
  {
    code: "DE",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["healthCareRate", "healthCeiling"],
    rows: [
      {
        parameter: "Health + care insurance paid in full by the member, 2024",
        // 14.6 allgemeiner Beitragssatz + 1.7 average Zusatzbeitrag + 3.4 Pflege
        seeded: de24.selfEmployed.healthCareRate,
        published: 0.197,
        source: "§241 SGB V (14,6 %), BMG-Bekanntmachung nach §242a SGB V für 2024 (1,7 %), Pflege 3,4 %",
        url: "https://www.gesetze-im-internet.de/sgb_5/__241.html",
      },
      {
        parameter: "Beitragsbemessungsgrenze Kranken- und Pflegeversicherung 2024",
        seeded: de24.selfEmployed.healthCeiling,
        published: 62100,
        source: "Sozialversicherungsrechengrößen-Verordnung 2024, §2 Absatz 2",
        url: "https://www.gesetze-im-internet.de/svbezgrv_2024/__2.html",
      },
      {
        parameter: "Beitragsbemessungsgrenze der allgemeinen Rentenversicherung 2024",
        seeded: de24.social.pensionCeiling,
        published: 90600,
        source: "Sozialversicherungsrechengrößen-Verordnung 2024, §4 Absatz 1 Nummer 1",
        url: "https://www.gesetze-im-internet.de/svbezgrv_2024/__4.html",
      },
      {
        parameter: "Einkommensteuertarif 2024 — Zonengrenzen",
        seeded: de24.zones.map((z) => z.upTo),
        published: [11784, 17005, 66760, 277825, null],
        source: "§32a Abs. 1 EStG in der Fassung des Gesetzes vom 2. Dezember 2024",
        url: "https://www.recht.bund.de/bgbl/1/2024/386/regelungstext.pdf",
      },
      {
        parameter: "Einkommensteuertarif 2024 — Konstanten der beiden Progressionszonen",
        seeded: de24.zones.flatMap((z) =>
          z.type === "quad" ? [z.a, z.b, z.c] : z.type === "lin" ? [z.rate, z.minus] : [],
        ),
        published: [954.8, 1400, 0, 181.19, 2397, 991.21, 0.42, 10636.31, 0.45, 18971.06],
        source: "§32a Abs. 1 Nr. 2 bis 5 EStG, Fassung vom 2. Dezember 2024",
        url: "https://www.recht.bund.de/bgbl/1/2024/386/regelungstext.pdf",
      },
      {
        parameter: "Kinder- und Betreuungsfreibetrag je Kind, beide Elternteile 2024",
        // 3.306 + 1.464 per parent; the first of the two was raised from 3.192
        seeded: de24.childAllowancePerChild,
        published: 9540,
        source: "§32 Abs. 6 Satz 1 EStG, Fassung vom 2. Dezember 2024",
        url: "https://www.recht.bund.de/bgbl/1/2024/386/regelungstext.pdf",
      },
      {
        parameter: "Beitragssätze des Arbeitnehmers 2024 und Arbeitnehmer-Pauschbetrag",
        seeded: [
          de24.social.pensionRate,
          de24.social.unemploymentRate,
          de24.social.healthRate,
          de24.social.careRate,
          de24.employeeAllowance,
        ],
        published: [0.093, 0.013, 0.0815, 0.017, 1230],
        source: "§158 SGB VI, §341 SGB III, §241 SGB V + 1,7 % Zusatzbeitrag zur Hälfte, §55 SGB XI, §9a EStG",
        url: "https://www.gesetze-im-internet.de/sgb_5/__241.html",
      },
      {
        parameter: "Arbeitgeberanteil 2024, die vier Zweige zusammen",
        seeded: de24.employerSocialRate,
        published: 0.2045,
        source: "§168 SGB VI, §346 SGB III, §249 SGB V und §58 SGB XI — je die Arbeitgeberhälfte",
        url: "https://www.gesetze-im-internet.de/sgb_5/__241.html",
      },
    ],
  },
  {
    code: "ES",
    taxYear: 2024,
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
        parameter: "Tramos de rendimientos netos 2024, €/mes",
        seeded: es24.autonomo.monthlyBaseTiers.map((t) => t.upToMonthlyNet),
        published: [
          670, 900, 1166.7, 1300, 1500, 1700, 1850, 2030, 2330, 2760, 3190, 3620, 4050, 6000, null,
        ],
        source: "Orden PJC/51/2024, art. 16.1",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-1691",
      },
      {
        parameter: "Bases mínimas de cotización RETA por tramo 2024",
        seeded: es24.autonomo.monthlyBaseTiers.map((t) => t.baseMin),
        published: [
          735.29, 816.99, 872.55, 950.98, 960.78, 960.78, 1045.75, 1062.09, 1078.43, 1111.11,
          1176.47, 1241.83, 1307.19, 1454.25, 1732.03,
        ],
        source: "Orden PJC/51/2024, art. 16.1",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-1691",
      },
      {
        parameter: "Tipo total de cotización RETA 2024",
        // 28.30 comunes + 1.30 profesionales + 0.90 cese + 0.10 formación + 0.70 MEI
        seeded: es24.autonomo.contributionRate,
        published: 0.313,
        source: "Orden PJC/51/2024, art. 16.2 — con el MEI al 0,70 %",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-1691",
      },
      {
        parameter: "Deducción por gastos genéricos al fijar el tramo",
        seeded: es24.autonomo.lgssExpenseRate,
        published: 0.07,
        source: "Ley General de la Seguridad Social, art. 308.1",
        url: "https://www.boe.es/buscar/act.php?id=BOE-A-2015-11724",
      },
      {
        parameter: "Gastos de difícil justificación y su límite anual",
        seeded: [es24.autonomo.expenseRate, es24.autonomo.expenseCap],
        published: [0.05, 2000],
        source: "Reglamento del IRPF, art. 30.2ª",
        url: "https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820",
      },
      {
        parameter: "Cotización del trabajador y base máxima anual 2024",
        // 4.70 comunes + 1.55 desempleo + 0.10 formación + 0.12 MEI, hasta
        // 4.720,50 € al mes
        seeded: [es24.employee.rate, es24.employee.ceilingAnnual],
        published: [0.0647, 56646],
        source: "Orden PJC/51/2024, art. 3 y art. 9",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-1691",
      },
      {
        parameter: "Tipo empresarial 2024, sin la tarifa de accidentes de trabajo",
        // 23.60 + 5.50 + 0.60 + 0.20 + 0.58; AT/EP se cotiza por la tarifa de
        // actividades y no tiene un tipo nacional
        seeded: es24.employerRate,
        published: 0.3048,
        source: "Orden PJC/51/2024, art. 9 — cuotas a cargo de la empresa",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2024-1691",
      },
      {
        parameter: "Escala estatal 2024 y mínimo personal, sin cambios",
        seeded: [...es24.stateBrackets.map((b) => b.upTo), es24.personalMinimum],
        published: [12450, 20200, 35200, 60000, 300000, null, 5550],
        source: "art. 63 y art. 57 Ley 35/2006 — vigentes sin cambio en 2024",
        url: "https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764",
      },
    ],
  },
  {
    code: "FR",
    taxYear: 2024,
    section: "micro",
    covers: ["socialRate", "abatementRate", "abatementMin"],
    rows: [
      {
        parameter: "Taux global de cotisations 2024, activité libérale non réglementée (BNC)",
        // 21.1% jusqu'au 30 juin, 23.1% ensuite
        seeded: fr24.micro.socialRate,
        published: 0.231,
        source: "Décret n° 2024-484 du 30 mai 2024, art. 1er — taux au 1er juillet 2024",
        url: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049620955",
      },
      {
        parameter: "Abattement forfaitaire micro-BNC et son plancher",
        seeded: [fr24.micro.abatementRate, fr24.micro.abatementMin],
        published: [0.34, 305],
        source: "Code général des impôts, art. 102 ter",
        url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000047622381",
      },
      {
        parameter: "Barème de l'impôt sur les revenus de 2024 — limites des tranches",
        seeded: fr24.brackets.map((b) => b.upTo),
        published: [11497, 29315, 83823, 180294, null],
        source: "CGI art. 197, 1 du I — barème indexé de 1,8 % par la LF 2025, art. 2",
        url: "https://bofip.impots.gouv.fr/bofip/2491-PGP.html/identifiant=BOI-IR-LIQ-20-10-20250414",
      },
      {
        parameter: "Barème de l'impôt sur les revenus de 2024 — taux",
        seeded: fr24.brackets.map((b) => b.rate),
        published: [0, 0.11, 0.3, 0.41, 0.45],
        source: "CGI art. 197, 1 du I",
        url: "https://bofip.impots.gouv.fr/bofip/2491-PGP.html/identifiant=BOI-IR-LIQ-20-10-20250414",
      },
      {
        parameter: "Plafond de la déduction forfaitaire de 10 % pour les revenus de 2024",
        seeded: fr24.employee.abatementCap,
        published: 14426,
        source: "CGI art. 83, 3° — plafond indexé comme le barème",
        url: "https://bofip.impots.gouv.fr/bofip/2287-PGP.html/identifiant=BOI-RSA-BASE-30-50-20-20190301",
      },
    ],
  },
  {
    code: "IT",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate", "contributionCeiling"],
    rows: [
      {
        parameter: "Aliquota gestione separata 2024, professionista senza altra copertura",
        seeded: it24.selfEmployed.socialRate,
        published: 0.2607,
        source: "INPS, circolare 24/2024 — 25% IVS più 1,07% di aliquote aggiuntive",
        url: "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2024.01.gestione-separata-le-aliquote-contributive-per-il-2024.html",
      },
      {
        parameter: "Massimale annuo di reddito 2024",
        seeded: it24.selfEmployed.contributionCeiling,
        published: 119650,
        source: "INPS, circolare 24/2024 — massimale 2024",
        url: "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2024.01.gestione-separata-le-aliquote-contributive-per-il-2024.html",
      },
      {
        parameter: "Scaglioni IRPEF 2024 e aliquote",
        seeded: [...it24.brackets.map((b) => b.upTo), ...it24.brackets.map((b) => b.rate)],
        published: [28000, 50000, null, 0.23, 0.35, 0.43],
        source: "art. 11 TUIR come modificato dal d.lgs. 216/2023 per il 2024",
        url: "https://def.finanze.it/DocTribFrontend/getAttoNormativoDetail.do?id=%7bEC163B0F-5FAA-4C88-B9D0-A5F0A5FC1BCB%7d",
      },
      {
        parameter: "Detrazione per lavoro dipendente 2024, primo scaglione",
        seeded: it24.employmentCredit[0].fixed,
        published: 1955,
        source: "art. 13 TUIR — 1.880 € aumentati di 75 € per il 2024 dal d.lgs. 216/2023",
        url: "https://def.finanze.it/DocTribFrontend/getAttoNormativoDetail.do?id=%7bEC163B0F-5FAA-4C88-B9D0-A5F0A5FC1BCB%7d",
      },
      {
        parameter: "Trattamento integrativo 2024 — importo e soglia",
        seeded: [it24.furtherCredit.amount, it24.furtherCredit.taperTo],
        published: [1200, 15000],
        source: "art. 1 del d.l. 3/2020 — 1.200 € fino a 15.000 € di reddito complessivo",
        url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legge:2020-02-05;3",
      },
      {
        parameter: "Aliquota IVS a carico del lavoratore dipendente, 2024",
        // la circolare che spiega l'esonero del 2024 lo calcola proprio su
        // questa quota, e per farlo la scrive: 9,19% nei periodi di paga 2024
        seeded: it24.employeeSocialRate,
        published: 0.0919,
        source:
          "INPS, circolare 11/2024 — «la quota di contribuzione IVS a carico del lavoratore sia pari al 9,19%»",
        url: "https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2024.01.circolare-numero-11-del-16-01-2024_14436.html",
      },
      // Le tre tabelle regionali del 2024 sono quelle del 2025, ma sono state
      // lette per l'anno d'imposta 2024 e non trascinate dall'anno corrente —
      // ognuna dalla pagina della propria regione, come per l'anno corrente.
      {
        parameter: "Addizionale regionale 2024 — Lombardia",
        seeded: itScale(it24, "LOM"),
        published: [15000, 28000, 50000, null, 0.0123, 0.0158, 0.0172, 0.0173],
        source: "Dipartimento delle Finanze, anno d'imposta 2024 — invariata rispetto al 2025",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/addregirpef.php?reg=10&anno=2024",
      },
      {
        parameter: "Addizionale regionale 2024 — Lazio, con la maggiorazione disapplicata",
        seeded: [
          ...itScale(it24, "LAZ"),
          itRegion(it24, "LAZ").flatBelow?.upTo ?? null,
          itRegion(it24, "LAZ").flatBelow?.rate ?? null,
        ],
        published: [15000, 28000, 50000, null, 0.0173, 0.0333, 0.0333, 0.0333, 28000, 0.0173],
        source: "Dipartimento delle Finanze, anno d'imposta 2024 — l.r. Lazio 4/2024",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/addregirpef.php?reg=08&anno=2024",
      },
      {
        parameter: "Addizionale regionale 2024 — Campania",
        seeded: itScale(it24, "CAM"),
        published: [15000, 28000, 50000, null, 0.0173, 0.0296, 0.032, 0.0333],
        source: "Dipartimento delle Finanze, anno d'imposta 2024 — invariata rispetto al 2025",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/addregirpef.php?reg=05&anno=2024",
      },
      {
        parameter: "Addizionale comunale 2024 — la soglia di Roma prima del rialzo",
        seeded: [
          itRegion(it24, "LAZ").municipalRate,
          itRegion(it24, "LAZ").municipalExemptBelow ?? null,
          itRegion(it24, "LOM").municipalRate,
          itRegion(it24, "LOM").municipalExemptBelow ?? null,
          itRegion(it24, "CAM").municipalRate,
          itRegion(it24, "CAM").municipalExemptBelow ?? null,
        ],
        published: [0.009, 12000, 0.008, 23000, 0.01, 12000],
        source:
          "Dipartimento delle Finanze, elenco annuale delle aliquote dell'addizionale comunale, anno d'imposta 2024",
        url: "https://www.finanze.gov.it/it/fiscalita/fiscalita-regionale-e-locale/Addizionale-comunale-allIRPEF/aliquote-applicabili/archivio-aliquote-anni-precedenti/",
      },
      {
        parameter: "Media nazionale 2024 dell'addizionale regionale, fascia per fascia",
        // 1,3752, 1,6524, 1,9743 e 2,0900 % sulle 21 tabelle regionali del 2024
        seeded: itScale(it24, "AVG"),
        published: [15000, 28000, 50000, null, 0.0138, 0.0165, 0.0197, 0.0209],
        source:
          "media aritmetica, fascia per fascia, delle 21 tabelle regionali per il 2024 raggiungibili da questa pagina",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/sceltaregione.htm",
      },
      {
        parameter: "Media nazionale 2024 dell'addizionale comunale",
        seeded: itRegion(it24, "AVG").municipalRate,
        published: 0.0058,
        source:
          "media aritmetica delle 6.720 aliquote uniche dell'elenco annuale 2024, esclusi i 1.173 comuni che pubblicano una scala",
        url: "https://www.finanze.gov.it/it/fiscalita/fiscalita-regionale-e-locale/Addizionale-comunale-allIRPEF/aliquote-applicabili/archivio-aliquote-anni-precedenti/",
      },
      {
        parameter: "Esonero 2024 sulla quota IVS a carico del lavoratore — punti e soglie",
        seeded: [
          it24.contributionRelief?.bands[0].points ?? null,
          it24.contributionRelief?.bands[0].upTo ?? null,
          it24.contributionRelief?.bands[1].points ?? null,
          it24.contributionRelief?.bands[1].upTo ?? null,
        ],
        published: [0.07, 1923, 0.06, 2692],
        source:
          "art. 1, comma 15, della l. 213/2023 — 6 punti fino a 2.692 € mensili, 7 fino a 1.923 €",
        url: "https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2024.01.circolare-numero-11-del-16-01-2024_14436.html",
      },
      {
        parameter: "Le mensilità su cui l'esonero 2024 si legge",
        // la norma parametra la soglia «su base mensile per tredici
        // mensilità», e la circolare aggiunge che la tredicesima non
        // concorre alla soglia e non è oggetto di esonero: tredici mensilità,
        // dodici delle quali esonerate
        seeded: [
          it24.contributionRelief?.instalments ?? null,
          it24.contributionRelief?.relieved ?? null,
        ],
        published: [13, 12],
        source:
          "art. 1, comma 15, della l. 213/2023 e circolare INPS 11/2024, § 3 — la tredicesima fuori dalla soglia e fuori dall'esonero",
        url: "https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2024.01.circolare-numero-11-del-16-01-2024_14436.html",
      },
    ],
  },
  {
    code: "LU",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["pensionRate", "healthRate", "minimumBaseMonthly"],
    rows: [
      {
        parameter: "Cotisation pension de l'indépendant 2024 — les deux parts",
        seeded: lu24.selfEmployed.pensionRate,
        published: 0.16,
        source: "CCSS, avis aux non-salariés du 16.03.2024 — taux au 01.01.2024, «Assurance pension 16,00 %»",
        url: "https://ccss.public.lu/dam-assets/publications/2024/ccss-20240316-avis-60-fr-de.pdf",
      },
      {
        parameter: "Cotisation maladie de l'indépendant 2024",
        // l'avis imprime les deux lignes séparément: 6,10% est notre somme
        seeded: lu24.selfEmployed.healthRate,
        published: 0.061,
        source:
          "CCSS, avis aux non-salariés du 16.03.2024 — maladie-maternité 5,60% et majoration de 0,50% pour prestations en espèces",
        url: "https://ccss.public.lu/dam-assets/publications/2024/ccss-20240316-avis-60-fr-de.pdf",
      },
      {
        parameter: "Salaire social minimum mensuel 2024, travailleur non qualifié",
        seeded: lu24.selfEmployed.minimumBaseMonthly,
        published: 2570.93,
        source: "Paramètres sociaux valables au 1er janvier 2024 (indice 944,43)",
        url: "https://gouvernement.lu/dam-assets/documents/actualites/2024/01/10-adaption-parametres-sociaux/paramtres-sociaux-janvier-2024.pdf",
      },
      {
        parameter: "Plafond cotisable mensuel 2024 et abattement de l'assurance dépendance",
        // cinq fois le salaire social minimum, et un quart de celui-ci
        seeded: [lu24.ceilingMonthly, lu24.dependency.abatementMonthly],
        published: [12854.65, 642.73],
        source: "Paramètres sociaux au 1er janvier 2024 — 5× et ¼ du SSM de 2.570,93 €",
        url: "https://gouvernement.lu/dam-assets/documents/actualites/2024/01/10-adaption-parametres-sociaux/paramtres-sociaux-janvier-2024.pdf",
      },
      {
        parameter: "Tarif de base 2024 — limites des tranches",
        seeded: lu24.brackets.map((b) => b.upTo),
        published: [
          12438, 14508, 16578, 18648, 20718, 22788, 24939, 27090, 29241, 31392, 33543, 35694,
          37845, 39996, 42147, 44298, 46449, 48600, 50751, 110403, 165600, 220788, null,
        ],
        source: "art. 118 L.I.R. tel qu'applicable à partir de l'année d'imposition 2024",
        url: "https://wdocs-pub.chd.lu/docs/compilation/docpa/pdf/8343_Dossier_Complet.pdf",
      },
      {
        parameter: "Tarif de base 2024 — taux",
        seeded: lu24.brackets.map((b) => b.rate),
        published: [
          0, 0.08, 0.09, 0.1, 0.11, 0.12, 0.14, 0.16, 0.18, 0.2, 0.22, 0.24, 0.26, 0.28, 0.3,
          0.32, 0.34, 0.36, 0.38, 0.39, 0.4, 0.41, 0.42,
        ],
        source: "art. 118 L.I.R. tel qu'applicable à partir de l'année d'imposition 2024",
        url: "https://wdocs-pub.chd.lu/docs/compilation/docpa/pdf/8343_Dossier_Complet.pdf",
      },
      {
        parameter: "Classe 1a 2024 — part du complément, montant de référence et plancher du plafonnement",
        // la moitié du complément à 49.752 €, remplacée pour 2025 par un quart
        // du complément à 79.380 €
        seeded: [lu24.classOneA.fraction, lu24.classOneA.complementTo, lu24.classOneA.cappedFrom],
        published: [0.5, 49752, 41814],
        source: "art. 120bis L.I.R. tel qu'applicable à partir de l'année d'imposition 2024",
        url: "https://wdocs-pub.chd.lu/docs/compilation/docpa/pdf/8343_Dossier_Complet.pdf",
      },
      {
        parameter: "Classe 1a 2024 — taux d'accroissement maximaux et leurs tranches",
        seeded: [
          ...lu24.classOneA.cappedRates.map((b) => b.upTo),
          ...lu24.classOneA.cappedRates.map((b) => b.rate),
        ],
        published: [110403, 165600, 220788, null, 0.39, 0.4, 0.41, 0.42],
        source: "art. 120bis L.I.R., année d'imposition 2024",
        url: "https://wdocs-pub.chd.lu/docs/compilation/docpa/pdf/8343_Dossier_Complet.pdf",
      },
      {
        parameter: "CIS et CI-CO2 salarié 2024 — montants et bornes",
        // le crédit carbone dans sa première année, à 168 € et non 192 €
        seeded: [
          lu24.credit.max,
          lu24.credit.carbonMax,
          lu24.credit.from,
          lu24.credit.fullFrom,
          lu24.credit.taperFrom,
          lu24.credit.taperTo,
        ],
        published: [600, 168, 936, 11265, 40000, 80000],
        source: "art. 154quater L.I.R. — CIS et CI-CO2 salarié pour l'année d'imposition 2024",
        url: "https://impotsdirects.public.lu/fr/az/c/credit-impot-salaries/cis2024.html",
      },
    ],
  },
  {
    code: "NL",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["entrepreneurDeduction", "profitExemptionRate", "zvwRate", "zvwCeiling"],
    rows: [
      {
        parameter: "Zelfstandigenaftrek 2024",
        seeded: nl24.selfEmployed.entrepreneurDeduction,
        published: 3750,
        source: "Belastingdienst — tarieven en bedragen loonheffingen 2024",
        url: "https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2024-lh2091b42fd.pdf",
      },
      {
        parameter: "Mkb-winstvrijstelling 2024",
        seeded: nl24.selfEmployed.profitExemptionRate,
        published: 0.1331,
        source: "Wet IB 2001 art. 3.79a — 13,31 % voor 2024",
        url: "https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2024-lh2091b42fd.pdf",
      },
      {
        parameter: "Inkomensafhankelijke bijdrage Zvw 2024 en maximum bijdrage-inkomen",
        seeded: [nl24.selfEmployed.zvwRate, nl24.selfEmployed.zvwCeiling],
        published: [0.0532, 71628],
        source: "Belastingdienst — percentages inkomensafhankelijke bijdrage Zvw 2024",
        url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw",
      },
      {
        parameter: "Schijven box 1 in 2024 — grens en tarieven",
        seeded: [...nl24.brackets.map((b) => b.upTo), ...nl24.brackets.map((b) => b.rate)],
        published: [75518, null, 0.3697, 0.495],
        source: "Belastingdienst — tarieven loonbelasting 2024, twee schijven",
        url: "https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2024-lh2091b42fd.pdf",
      },
      {
        parameter: "Algemene heffingskorting 2024 — maximum, afbouwpunt en afbouwpercentage",
        seeded: [
          nl24.generalCredit.max,
          nl24.generalCredit.phaseOutFrom,
          nl24.generalCredit.phaseOutRate,
        ],
        published: [3362, 24812, 0.0663],
        source: "Belastingdienst — tabel algemene heffingskorting 2024",
        url: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/algemene_heffingskorting/tabel-algemene-heffingskorting-2024",
      },
      {
        parameter: "Arbeidskorting 2024 — knikpunten en opbouwpercentages",
        // 11.490 × 8,425 % + 13.330 × 31,433 % + 15.137 × 2,471 % is € 5.532,
        // het maximum dat de Belastingdienst voor 2024 publiceert
        seeded: [
          ...nl24.labourCredit.pieces.map((x) => x.upTo),
          ...nl24.labourCredit.pieces.map((x) => x.rate),
        ],
        published: [
          11490, 24820, 39957, 124934, null, 0.08425, 0.31433, 0.02471, -0.0651, 0,
        ],
        source: "Belastingdienst — tabel arbeidskorting 2024",
        url: "https://download.belastingdienst.nl/belastingdienst/docs/bijlage-nieuwsbrief-loonheffingen-2024-lh2091b42fd.pdf",
      },
    ],
  },
  {
    code: "PT",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["taxableCoefficient", "socialEffectiveRate"],
    rows: [
      {
        parameter: "Coeficiente do regime simplificado 2024, prestações de serviços",
        seeded: pt24.selfEmployed.taxableCoefficient,
        published: 0.75,
        source: "Código do IRS, art. 31.º n.º 1 b), inalterado em 2024",
        url: "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/Pages/irs31.aspx",
      },
      {
        parameter: "Contribuição efetiva sobre a faturação 2024",
        // 21,4 % sobre um rendimento relevante de 70 % da faturação
        seeded: pt24.selfEmployed.socialEffectiveRate,
        published: 0.1498,
        source: "Código Contributivo, art. 162.º e 168.º — regime dos trabalhadores independentes",
        url: "https://www.seg-social.pt/trabalhadores-independentes",
      },
      {
        parameter: "Escalões do art. 68.º CIRS para 2024 — limites",
        seeded: pt24.brackets.map((b) => b.upTo),
        published: [7703, 11623, 16472, 21321, 27146, 39791, 43000, 80000, null],
        source: "art. 68.º CIRS na redação da Lei n.º 33/2024, de 7 de agosto",
        url: "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/ra/Pages/irs68ra_202412.aspx",
      },
      {
        parameter: "Escalões do art. 68.º CIRS para 2024 — taxas normais",
        // seis das nove desceram em agosto de 2024, com efeitos a 1 de janeiro
        seeded: pt24.brackets.map((b) => b.rate),
        published: [0.13, 0.165, 0.22, 0.25, 0.32, 0.355, 0.435, 0.45, 0.48],
        source: "art. 68.º CIRS na redação da Lei n.º 33/2024, de 7 de agosto",
        url: "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/ra/Pages/irs68ra_202412.aspx",
      },
      {
        parameter: "Dedução específica 2024 e dedução por dependente",
        // 8,54 × o IAS de 509,26 €, que excede o piso de 4.104 € do artigo
        seeded: [pt24.specificDeduction, pt24.childCredit],
        published: [4349.08, 600],
        source: "art. 25.º n.º 1 a) e art. 78.º-A CIRS — IAS de 509,26 € em 2024",
        url: "https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/cirs_rep/Pages/irs25.aspx",
      },
      {
        parameter: "Taxa contributiva do trabalhador e da entidade empregadora",
        seeded: [pt24.employeeSocialRate, pt24.employerRate],
        published: [0.11, 0.2375],
        source:
          "Código dos Regimes Contributivos, art. 53.º — «34,75 %, cabendo 23,75 % à entidade empregadora e 11 % ao trabalhador», artigo sem alterações desde 2009",
        url: "https://diariodarepublica.pt/dr/legislacao-consolidada/lei/2009-34514575-43543475",
      },
    ],
  },
  {
    code: "SE",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate"],
    rows: [
      {
        parameter: "Egenavgifter 2024, född 1958 eller senare",
        seeded: se24.selfEmployed.socialRate,
        published: 0.2897,
        source: "Skatteverket — belopp och procent, inkomstår 2024",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html",
      },
      {
        parameter: "Prisbasbelopp 2024",
        seeded: se24.priceBase,
        published: 57300,
        source: "Skatteverket — belopp och procent, inkomstår 2024",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html",
      },
      {
        parameter: "Skiktgräns för statlig inkomstskatt 2024 och skattesatsen",
        seeded: [se24.stateThreshold, se24.stateRate],
        published: [598500, 0.2],
        source: "Skatteverket — belopp och procent, inkomstår 2024",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html",
      },
      {
        parameter: "Genomsnittlig kommunalskatt 2024",
        seeded: se24.regions.find((r) => r.default)!.municipalRate,
        published: 0.3237,
        source: "Skatteverket — belopp och procent, inkomstår 2024",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html",
      },
      {
        parameter: "Kommunalskatt i Stockholm och Göteborg 2024, inklusive regionskatten",
        // Stockholm 17,98 + 12,38 och Göteborg 21,12 + 11,48; Stockholm höjde
        // sin egen sats med 24 öre till 2025, Göteborg står stilla
        seeded: [
          se24.regions.find((r) => r.code === "STO")!.municipalRate,
          se24.regions.find((r) => r.code === "GOT")!.municipalRate,
        ],
        published: [0.3036, 0.326],
        source: "Stockholms stad och Göteborgs Stad — kommunalskatten 2024",
        url: "https://start.stockholm/om-stockholms-stad/sa-anvands-dina-skattepengar/kommunalskatten/",
      },
      {
        parameter: "Arbetsgivaravgifter 2024",
        seeded: se24.employerRate,
        published: 0.3142,
        source: "Skatteverket — belopp och procent, inkomstår 2024",
        url: "https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html",
      },
      {
        parameter: "Jobbskatteavdragets underlag 2024, 67 kap. 7 § IL, i prisbasbelopp",
        // 0,91 + 0,3874 × 2,33 är 1,813, och 1,813 + 0,1643 × 4,84 är 2,608 —
        // tabellen kontrollerar sig själv
        seeded: se24.jobTaxCredit.bands.flatMap((b) => [b.upTo, b.base, b.rate]),
        published: [0.91, 0, 1, 3.24, 0.91, 0.3874, 8.08, 1.813, 0.1643, null, 2.608, 0],
        source: "67 kap. 7 § inkomstskattelagen i sin lydelse för inkomståret 2024",
        url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/inkomstskattelag-19991229_sfs-1999-1229/",
      },
      {
        parameter: "Avtrappning av jobbskatteavdraget 2024",
        // avskaffad från 2025, vilket är hela skillnaden i toppen
        seeded: [se24.jobTaxCredit.taper?.fromPbb ?? null, se24.jobTaxCredit.taper?.rate ?? null],
        published: [13.54, 0.03],
        source: "67 kap. 7 § IL i sin lydelse för inkomståret 2024 — 3 % över 13,54 prisbasbelopp",
        url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/inkomstskattelag-19991229_sfs-1999-1229/",
      },
      {
        parameter: "Grundavdraget 2024, 63 kap. 3 § IL, i prisbasbelopp",
        seeded: se24.basicAllowance.bands.flatMap((b) => [b.upTo, b.base, b.rate]),
        published: [
          0.99, 0.423, 0, 2.72, 0.423, 0.2, 3.11, 0.77, 0, 7.88, 0.77, -0.1, null, 0.293, 0,
        ],
        source: "63 kap. 3 § inkomstskattelagen (1999:1229) — samma band i båda åren",
        url: "https://www.riksdagen.se/sv/dokument-och-lagar/dokument/svensk-forfattningssamling/inkomstskattelag-19991229_sfs-1999-1229/",
      },
    ],
  },
  {
    code: "AT",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate", "ceilingAnnual", "profitAllowanceRate", "profitAllowanceCap"],
    rows: [
      {
        parameter: "GSVG-Beitragssatz 2024, Anteil des Pflichtversicherten",
        // 6.8 health + 18.5 pension + 1.53 provision, exactly as in 2025
        seeded: at24.selfEmployed.socialRate,
        published: 0.2683,
        source: "Beitragsrechtliche Werte 2024, Abschnitt D — KV 6,80 %, PV 18,50 %, BV 1,53 %",
        url: "https://www.sozialversicherung.at/cdscontent/load?contentid=10008.797716",
      },
      {
        parameter: "Höchstbeitragsgrundlage GSVG 2024, auf das Jahr gerechnet",
        // €7,070 a month, twelve times over
        seeded: at24.selfEmployed.ceilingAnnual,
        published: 84840,
        source: "Beitragsrechtliche Werte 2024, Abschnitt D — Höchstbeitragsgrundlage 7.070,00 €",
        url: "https://www.sozialversicherung.at/cdscontent/load?contentid=10008.797716",
      },
      {
        parameter: "Grundfreibetrag 2024 — Satz und Höchstbetrag",
        seeded: [at24.selfEmployed.profitAllowanceRate, at24.selfEmployed.profitAllowanceCap],
        published: [0.15, 4950],
        source: "§10 Abs. 1 Z 2 und Z 3 EStG 1988, unverändert gegenüber 2025",
        url: "https://ris.bka.gv.at/eli/bgbl/1988/400/P10/NOR40257623",
      },
      {
        parameter: "Einkommensteuertarif 2024 — Tarifstufen",
        seeded: at24.brackets.map((b) => b.upTo),
        published: [12816, 20818, 34513, 66612, 99266, 1000000, null],
        source: "§33 Abs. 1 EStG 1988 in der Fassung 2024 — Steuerbuch 2025, Seite 34",
        url: "https://www.bmf.gv.at/dam/jcr:060eafef-ba40-43e1-bce2-ac046673681c/250506_Steuerbuch2025_DE_BF.pdf",
      },
      {
        parameter: "Einkommensteuertarif 2024 — Grenzsteuersätze",
        seeded: at24.brackets.map((b) => b.rate),
        published: [0, 0.2, 0.3, 0.4, 0.48, 0.5, 0.55],
        source: "§33 Abs. 1 EStG 1988 in der Fassung 2024 — Steuerbuch 2025, Seite 34",
        url: "https://www.bmf.gv.at/dam/jcr:060eafef-ba40-43e1-bce2-ac046673681c/250506_Steuerbuch2025_DE_BF.pdf",
      },
      {
        parameter: "Verkehrsabsetzbetrag 2024 und sein Zuschlag mit der Einschleifregelung",
        seeded: [
          at24.trafficCredit,
          at24.trafficSupplement.amount,
          at24.trafficSupplement.upTo,
          at24.trafficSupplement.goneAt,
        ],
        published: [463, 752, 18499, 28326],
        source: "§33 Abs. 5 EStG 1988 — Steuerbuch 2025, Veranlagung 2024, Seite 31",
        url: "https://www.bmf.gv.at/dam/jcr:060eafef-ba40-43e1-bce2-ac046673681c/250506_Steuerbuch2025_DE_BF.pdf",
      },
      {
        parameter: "Freigrenze für sonstige Bezüge 2024",
        // raised from €2,100 in March 2024 with effect from the start of it
        seeded: at24.specialPaymentExemptUpTo,
        published: 2447,
        source: "§67 Abs. 1 EStG 1988 — Steuerbuch 2025, Seite 67",
        url: "https://www.bmf.gv.at/dam/jcr:060eafef-ba40-43e1-bce2-ac046673681c/250506_Steuerbuch2025_DE_BF.pdf",
      },
      {
        parameter: "Familienbonus Plus je Kind unter 18, 2024",
        seeded: at24.familyBonusPerChild,
        published: 2000.16,
        source: "§33 Abs. 3a EStG 1988 — 166,68 € monatlich, Steuerbuch 2025",
        url: "https://www.bmf.gv.at/dam/jcr:060eafef-ba40-43e1-bce2-ac046673681c/250506_Steuerbuch2025_DE_BF.pdf",
      },
      {
        parameter: "Höchstbeitragsgrundlagen ASVG 2024 — laufende Bezüge und Sonderzahlungen",
        seeded: [at24.socialCeilingRegular, at24.socialCeilingSpecial],
        published: [72720, 12120],
        source: "Beitragsrechtliche Werte 2024, A.1 — 6.060,00 € monatlich, 12.120,00 € jährlich",
        url: "https://www.sozialversicherung.at/cdscontent/load?contentid=10008.797716",
      },
      {
        parameter: "Dienstnehmer- und Dienstgeberanteil, Angestellte 2024",
        // 3,87 + 10,25 + 0,50 + 0,50 on one side and 3,78 + 1,10 + 12,55 +
        // 2,95 + 0,10 + 0,50 on the other, the graded unemployment share apart
        seeded: [at24.socialRate, at24.employer.socialRate],
        published: [0.1512, 0.2098],
        source: "Beitragsrechtliche Werte 2024, A.3 d) Angestellte — 18,07 % / 20,98 % insgesamt",
        url: "https://www.sozialversicherung.at/cdscontent/load?contentid=10008.797716",
      },
      {
        parameter: "Gestaffelter Arbeitslosenversicherungsbeitrag 2024 — Grenzen und Sätze",
        seeded: [
          ...at24.unemploymentBands.map((b) => b.upTo),
          ...at24.unemploymentBands.map((b) => b.rate),
        ],
        published: [1951, 2128, 2306, null, 0, 0.01, 0.02, 0.0295],
        source: "§2a AMPFG — Fußnote 2 zur Angestellten-Tabelle, Beitragsrechtliche Werte 2024",
        url: "https://www.sozialversicherung.at/cdscontent/load?contentid=10008.797716",
      },
    ],
  },
  {
    code: "BE",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate", "upperRate", "rateThreshold", "ceilingAnnual", "minimumBase"],
    rows: [
      {
        parameter: "Bijdragevoeten 2024, boven en onder het tussenplafond",
        seeded: [be24.selfEmployed.socialRate, be24.selfEmployed.upperRate],
        published: [0.205, 0.1416],
        source: "KB nr. 38 art. 12 §1 — de twee voeten liggen vast en wijzigden niet in 2024",
        url: "https://www.rsvz.be/nl/faq/hoeveel-sociale-bijdragen-moet-ik-betalen",
      },
      {
        parameter: "Tussenplafond, maximumplafond en minimumdrempel 2024",
        seeded: [
          be24.selfEmployed.rateThreshold,
          be24.selfEmployed.ceilingAnnual,
          be24.selfEmployed.minimumBase,
        ],
        published: [72810.95, 107300.3, 16861.46],
        source: "RSVZ — geïndexeerde grensbedragen voor de bijdragen van 2024",
        url: "https://www.rsvz.be/nl/faq/hoeveel-sociale-bijdragen-moet-ik-betalen",
      },
      {
        parameter: "Belastingschijven aanslagjaar 2025 — bovengrenzen",
        seeded: be24.brackets.map((b) => b.upTo),
        published: [15820, 27920, 48320, null],
        source: "WIB92 art. 130 — bericht automatische indexering, aanslagjaar 2025",
        url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
      },
      {
        parameter: "Basisbedrag van de belastingvrije som, aanslagjaar 2025",
        seeded: be24.taxFreeAllowance,
        published: 10570,
        source: "WIB92 art. 131 — geïndexeerd bedrag aanslagjaar 2025",
        url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
      },
      {
        parameter: "Verhoging voor 1, 2, 3 en 4 kinderen ten laste, aanslagjaar 2025",
        seeded: be24.childAllowance,
        published: [1920, 4950, 11090, 17940],
        source: "WIB92 art. 132 — geïndexeerde bedragen aanslagjaar 2025",
        url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
      },
      {
        parameter: "Toeslag voor een alleen belaste ouder, aanslagjaar 2025",
        seeded: be24.loneParentAllowance,
        published: 1920,
        source: "WIB92 art. 133, 1° — geïndexeerd bedrag aanslagjaar 2025",
        url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
      },
      {
        parameter: "Forfaitaire beroepskosten en huwelijksquotiënt, aanslagjaar 2025",
        seeded: [
          be24.professionalExpenses.rate,
          be24.professionalExpenses.cap,
          be24.maritalQuotient.rate,
          be24.maritalQuotient.cap,
        ],
        published: [0.3, 5750, 0.3, 13050],
        source: "WIB92 art. 51 en art. 88 — geïndexeerde bedragen aanslagjaar 2025",
        url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
      },
      {
        parameter: "Belastingkrediet per kind ten laste, aanslagjaar 2025",
        // the same €550 in both years: the indexation of this one was frozen,
        // which is why the current year's figure carries back unchanged
        seeded: be24.childTaxCredit,
        published: 550,
        source: "WIB92 art. 134 §3 — bedrag aanslagjaar 2025",
        url: "https://www.ejustice.just.fgov.be/cgi/article_body.pl?language=nl&caller=summary&pub_date=24-02-23&numac=2024001745",
      },
      {
        parameter: "Werknemersbijdrage sociale zekerheid 2024",
        // de instructies dragen het kwartaal waarop ze slaan, maar tellen de
        // werknemersbijdrage niet op: 7,50 + 3,55 + 1,15 + 0,87 is onze som
        seeded: be24.socialRate,
        published: 0.1307,
        source:
          "RSZ, administratieve instructies 2024/1 — werknemersbijdragen 7,50 % pensioenen, 3,55 % ziekte en invaliditeit, 1,15 % geneeskundige verzorging, 0,87 % werkloosheid",
        url: "https://www.socialsecurity.be/employer/instructions/dmfa/nl/2024-1/instructions/socialsecuritycontributions/contributions.html",
      },
      {
        parameter: "Basiswerkgeversbijdrage van de private profitsector",
        // de instructies rekenen met 24,92 % en houden de structurele
        // vermindering apart; 25 % is het vaste percentage waarin de RSZ ze
        // al heeft verwerkt, en het percentage dat het model draagt
        seeded: be24.employerRate,
        published: 0.25,
        source: "RSZ — «De werkgeversbijdrage bedraagt voor de private profitsector 25%»",
        url: "https://www.socialsecurity.be/site_nl/employer/infos/employers_nsso/which-contributions.htm",
      },
    ],
  },
  {
    code: "DK",
    taxYear: 2024,
    section: "employmentAllowance",
    covers: ["rate", "cap"],
    rows: [
      {
        parameter: "Personfradrag 2024",
        seeded: dk24.personalAllowance,
        published: 49700,
        source: "Personskatteloven § 10 — beløbsgrænser reguleret efter § 20, 2024",
        url: "https://skm.dk/tal-og-metode/satser/regulering-af-beloebsgraenser/beloebsgraenser-i-skattelovgivningen-der-reguleres-efter-personskattelovens-20-2023-2024",
      },
      {
        parameter: "Topskattegrænse 2024, efter AM-bidrag",
        seeded: dk24.topThreshold,
        published: 588900,
        source: "Personskatteloven § 7 — beløbsgrænser reguleret efter § 20, 2024",
        url: "https://skm.dk/tal-og-metode/satser/regulering-af-beloebsgraenser/beloebsgraenser-i-skattelovgivningen-der-reguleres-efter-personskattelovens-20-2023-2024",
      },
      {
        parameter: "Beskæftigelsesfradrag 2024, procent og maksimum",
        seeded: [dk24.employmentAllowance.rate, dk24.employmentAllowance.cap],
        published: [0.1065, 45100],
        source: "Ligningsloven § 9 J — sats 10,65 % (skattesatser 2018-2024), maksimum 45.100 kr.",
        url: "https://skm.dk/tal-og-metode/satser/tidsserier/centrale-skattesatser-i-skattelovgivningen-2018-2024",
      },
      {
        parameter: "Ekstra beskæftigelsesfradrag til enlige forsørgere 2024",
        seeded: [dk24.loneParentAllowance.rate, dk24.loneParentAllowance.cap],
        published: [0.0625, 25300],
        source: "Ligningsloven § 9 J stk. 4 — 6,25 %, maksimum 25.300 kr.",
        url: "https://skm.dk/tal-og-metode/satser/tidsserier/centrale-skattesatser-i-skattelovgivningen-2018-2024",
      },
      {
        parameter: "Jobfradrag 2024: procent, bundgrænse og maksimum",
        // the bundgrænse the reconstruction had as a round 210,000
        seeded: [dk24.jobAllowance.rate, dk24.jobAllowance.from ?? 0, dk24.jobAllowance.cap],
        published: [0.045, 216100, 2800],
        source: "Ligningsloven § 9 K stk. 1 og 2 — beløbsgrænser efter § 20, 2024",
        url: "https://skm.dk/tal-og-metode/satser/regulering-af-beloebsgraenser/beloebsgraenser-i-skattelovgivningen-der-reguleres-efter-personskattelovens-20-2023-2024",
      },
      {
        parameter: "Arbejdsmarkedsbidrag, bundskat, topskat og skatteloft 2024",
        seeded: [dk24.labourMarketRate, dk24.bottomRate, dk24.topRate, dk24.taxCeiling],
        published: [0.08, 0.1201, 0.15, 0.5207],
        source: "Skatteministeriet — centrale skattesatser i skattelovgivningen 2018-2024",
        url: "https://skm.dk/tal-og-metode/satser/tidsserier/centrale-skattesatser-i-skattelovgivningen-2018-2024",
      },
      {
        parameter: "ATP-bidrag, arbejdsgiverens andel 2024, på årsbasis",
        // 198,00 kr. a month for an employee working at least 117 hours
        seeded: dk24.employerAnnual,
        published: 2376,
        source: "ATP — A-sats 297,00 kr. månedligt fra 1. januar 2024, arbejdsgiveren betaler to tredjedele",
        url: "https://virk.dk/atp-satser/",
      },
    ],
  },
  {
    code: "FI",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["yelRate", "yelMinimum", "yelMaximum", "dailyAllowanceRate"],
    rows: [
      {
        parameter: "YEL-maksuprosentti 2024, alle 53-vuotias",
        seeded: fi24.selfEmployed.yelRate,
        published: 0.241,
        source: "Eläketurvakeskus — työeläkemaksut vuonna 2024",
        url: "https://www.etk.fi/ajankohtaista/tyoelakemaksut-vuonna-2024/",
      },
      {
        parameter: "YEL-työtulon ala- ja yläraja 2024",
        seeded: [fi24.selfEmployed.yelMinimum, fi24.selfEmployed.yelMaximum],
        published: [9010.28, 204625],
        source: "Eläketurvakeskus — YEL-työtulon rajat vuonna 2024",
        url: "https://www.etk.fi/ajankohtaista/tyoelakemaksut-vuonna-2024/",
      },
      {
        parameter: "Yrittäjän päivärahamaksu 2024 — 1,01 % ja 0,22 prosenttiyksikön lisärahoitusosuus",
        seeded: fi24.selfEmployed.dailyAllowanceRate,
        published: 0.0123,
        source: "Verohallinto — vakuutetun sairausvakuutusmaksu, vuoden 2024 prosentit",
        url: "https://www.vero.fi/syventavat-vero-ohjeet/ohje-hakusivu/338472/vakuutetun-sairausvakuutusmaksu2/",
      },
      {
        parameter: "Valtion tuloveroasteikko 2024 — tulorajat",
        seeded: fi24.brackets.map((b) => b.upTo),
        published: [20500, 30500, 50400, 88200, 150000, null],
        source: "Laki vuoden 2024 tuloveroasteikosta (1193/2023) 1 §",
        url: "https://www.finlex.fi/fi/laki/alkup/2023/20231193",
      },
      {
        parameter: "Valtion tuloveroasteikko 2024 — marginaaliprosentit",
        seeded: fi24.brackets.map((b) => b.rate),
        published: [0.1264, 0.19, 0.3025, 0.34, 0.42, 0.44],
        source: "Laki vuoden 2024 tuloveroasteikosta (1193/2023) 1 §",
        url: "https://www.finlex.fi/fi/laki/alkup/2023/20231193",
      },
      {
        parameter: "Työtulovähennys 2024 — prosentti, enimmäismäärä ja lapsikorotus",
        // there was no per-child increase in 2024; the current year's €50 is
        // the later invention, which is why this row publishes a zero
        seeded: [fi24.workCredit.rate, fi24.workCredit.max, fi24.workCredit.perChild],
        published: [0.12, 2140, 0],
        source: "TVL 125 § sellaisena kuin se on laissa 1194/2023",
        url: "https://www.finlex.fi/fi/laki/alkup/2023/20231194",
      },
      {
        parameter: "Työtulovähennyksen pienenemisrajat ja -prosentit 2024",
        seeded: [
          fi24.workCredit.reduceFrom,
          fi24.workCredit.reduceRate,
          fi24.workCredit.higherFrom,
          fi24.workCredit.higherRate,
        ],
        published: [23420, 0.0203, 71900, 0.0121],
        source: "TVL 125 § (1194/2023) — 2,03 % yli 23 420 euron, 1,21 % yli 71 900 euron",
        url: "https://www.finlex.fi/fi/laki/alkup/2023/20231194",
      },
      {
        parameter: "Perusvähennyksen enimmäismäärä ja poistumaprosentti 2024",
        seeded: [fi24.basicDeduction.max, fi24.basicDeduction.taper],
        published: [3980, 0.18],
        source: "TVL 106 § sellaisena kuin se on laissa 1194/2023",
        url: "https://www.finlex.fi/fi/laki/alkup/2023/20231194",
      },
      {
        parameter: "Ansiotulovähennys 2024 — prosentit, rajat, enimmäismäärä ja poistuma",
        seeded: [
          fi24Earned?.rate ?? null,
          fi24Earned?.from ?? null,
          fi24Earned?.to ?? null,
          fi24Earned?.upperRate ?? null,
          fi24Earned?.max ?? null,
          fi24Earned?.reduceFrom ?? null,
          fi24Earned?.reduceRate ?? null,
        ],
        published: [0.51, 2500, 7230, 0.28, 3570, 14000, 0.045],
        source: "TVL 105 a § sellaisena kuin se on laissa 1123/2022, voimassa vielä verovuonna 2024",
        url: "https://www.finlex.fi/fi/laki/alkup/2022/20221123",
      },
      {
        parameter: "Palkansaajan TyEL-maksu ja työttömyysvakuutusmaksu 2024",
        seeded: [fi24.pensionRate, fi24.unemploymentRate],
        published: [0.0715, 0.0079],
        source: "Eläketurvakeskus — työeläkemaksut vuonna 2024; Työllisyysrahasto 0,79 %",
        url: "https://www.etk.fi/ajankohtaista/tyoelakemaksut-vuonna-2024/",
      },
      {
        parameter: "Sairaanhoitomaksu ja päivärahamaksu 2024",
        seeded: [fi24.medicalCareRate, fi24.dailyAllowance.rate, fi24.dailyAllowance.from],
        published: [0.0051, 0.0101, 16499],
        source: "Verohallinto — vakuutetun sairausvakuutusmaksu 2024, päivärahamaksun alaraja 16 499 €",
        url: "https://www.vero.fi/syventavat-vero-ohjeet/ohje-hakusivu/338472/vakuutetun-sairausvakuutusmaksu2/",
      },
      {
        parameter: "Kuntien tuloveroprosentin painotettu keskiarvo 2024",
        seeded: fi24.regions.find((r) => r.default)!.municipalRate,
        published: 0.0746,
        source: "Verohallinto / Kuntaliitto — kuntien veroprosentit 2024, verotettavilla tuloilla painotettu keskiarvo",
        url: "https://www.vero.fi/syventavat-vero-ohjeet/paatokset/47465/kuntien-ja-seurakuntien-tuloveroprosentit-vuonna-2024/",
      },
      {
        parameter: "Tulonhankkimisvähennys ja yleisradiovero 2024",
        seeded: [
          fi24.incomeAcquisition,
          fi24.broadcastTax.rate,
          fi24.broadcastTax.from,
          fi24.broadcastTax.max,
        ],
        published: [750, 0.025, 14000, 163],
        source: "TVL 95 § ja laki yleisradioverosta (484/2012) 2 § — verovuosi 2024",
        url: "https://www.finlex.fi/fi/laki/ajantasa/2012/20120484",
      },
    ],
  },
  {
    code: "IE",
    taxYear: 2024,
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
        parameter: "Earned Income Tax Credit 2024",
        seeded: ie24.selfEmployed.earnedIncomeCredit,
        published: 1875,
        source: "Revenue — Tax rates, bands and reliefs, 2024 column",
        url: "https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx",
      },
      {
        parameter: "Class S PRSI income floor 2024",
        seeded: ie24.selfEmployed.incomeFloor,
        published: 5000,
        source: "SW14 2024 — Class S, no liability below €5,000 of reckonable income",
        url: "https://assets.gov.ie/290551/43f9992f-04fb-4094-9a1a-06ef7f5e9ce4.pdf",
      },
      {
        parameter: "Class S minimum annual contribution 2024, blended across the 1 October change",
        // €500 until 30 September and €650 after it
        seeded: ie24.selfEmployed.minimumPrsi,
        published: 537.5,
        source: "SW14 2024 — proportionate minimum payment of €537.50 on 2024 self-employed income",
        url: "https://assets.gov.ie/290551/43f9992f-04fb-4094-9a1a-06ef7f5e9ce4.pdf",
      },
      {
        parameter: "USC surcharge on self-assessed income 2024",
        seeded: [ie24.selfEmployed.uscSurchargeRate, ie24.selfEmployed.uscSurchargeThreshold],
        published: [0.03, 100000],
        source: "s.531AN(2) Taxes Consolidation Act 1997, unchanged",
        url: "https://www.revenue.ie/en/jobs-and-pensions/usc/standard-rates-thresholds.aspx",
      },
      {
        parameter: "Class S PRSI rate 2024, blended across the 1 October change",
        seeded: ie24.prsi.rate,
        published: 0.04025,
        source: "SW14 2024 — 4% until 30 September, 4.1% after it, proportionate rate 4.025%",
        url: "https://assets.gov.ie/290551/43f9992f-04fb-4094-9a1a-06ef7f5e9ce4.pdf",
      },
      {
        parameter: "Standard rate band 2024 — single, married, second earner, lone parent",
        seeded: [
          ie24.band.single,
          ie24.band.married,
          ie24.band.secondEarnerIncrease,
          ie24.band.childCarerIncrease,
        ],
        published: [42000, 51000, 33000, 4000],
        source: "Revenue — Tax rates, bands and reliefs, 2024 column",
        url: "https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx",
      },
      {
        parameter: "Tax credits 2024 — personal, married, employee, child carer, home carer",
        seeded: [
          ie24.credits.personal,
          ie24.credits.marriedPersonal,
          ie24.credits.employee,
          ie24.credits.childCarer,
          ie24.credits.homeCarer.amount,
          ie24.credits.homeCarer.incomeLimit,
        ],
        published: [1875, 3750, 1875, 1750, 1800, 7200],
        source: "Revenue — Tax rates, bands and reliefs, 2024 column",
        url: "https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx",
      },
      {
        parameter: "USC 2024 — band ceilings and rates, and the exemption",
        seeded: [
          ...ie24.usc.map((b) => b.upTo),
          ...ie24.usc.map((b) => b.rate),
          ie24.uscExemption,
        ],
        published: [12012, 25760, 70044, null, 0.005, 0.02, 0.04, 0.08, 13000],
        source: "Revenue — USC standard rates and thresholds, 2024",
        url: "https://www.revenue.ie/en/jobs-and-pensions/usc/standard-rates-thresholds.aspx",
      },
      {
        parameter: "Employee PRSI threshold and credit 2024",
        seeded: [
          ie24.prsi.weeklyThreshold,
          ie24.prsi.credit.weekly,
          ie24.prsi.credit.goneAtWeekly,
        ],
        published: [352, 12, 424],
        source: "SW14 2024 — Class A, nothing to €352 a week and a €12 credit gone at €424",
        url: "https://assets.gov.ie/290551/43f9992f-04fb-4094-9a1a-06ef7f5e9ce4.pdf",
      },
      {
        parameter: "Employer PRSI 2024 — blended rates and the threshold between them",
        // 11.05% and 8.8% to 30 September, 11.15% and 8.9% after it; the
        // threshold is the €441 of the first nine months, not the later €496
        seeded: [ie24.employerPrsi.rate, ie24.employerPrsi.lowerRate, ie24.employerPrsi.weeklyThreshold],
        published: [0.11075, 0.08825, 441],
        source: "SW14 2024 — Class A1 and AL, both sides of the 1 October change",
        url: "https://assets.gov.ie/290551/43f9992f-04fb-4094-9a1a-06ef7f5e9ce4.pdf",
      },
    ],
  },
  {
    code: "LU",
    section: "selfEmployed",
    covers: ["pensionRate", "healthRate", "minimumBaseMonthly"],
    rows: [
      {
        parameter: "Cotisation pension de l'indépendant — les deux parts",
        // l'indépendant porte les deux parts, mais l'avis n'imprime que le
        // taux global: le partage 8% + 8% est notre lecture, pas la sienne
        seeded: lu.selfEmployed.pensionRate,
        published: 0.16,
        source: "CCSS, avis aux non-salariés du 14.03.2025 — taux au 01.01.2025, «Assurance pension 16,00 %»",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250314-avis-60-fr-de.pdf",
      },
      {
        parameter: "Cotisation maladie de l'indépendant — en nature et en espèces",
        // 5.60% in kind and 0.50% in cash, both halves together
        seeded: lu.selfEmployed.healthRate,
        published: 0.061,
        source:
          "CCSS, avis aux non-salariés du 14.03.2025 — maladie-maternité 5,60% et majoration de 0,50% pour prestations en espèces",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250314-avis-60-fr-de.pdf",
      },
      {
        parameter: "Salaire social minimum mensuel, travailleur non qualifié",
        seeded: lu.selfEmployed.minimumBaseMonthly,
        published: 2703.74,
        source:
          "CCSS, avis aux employeurs du 11.07.2025 — «Minimum cotisable 18 ans et plus non qualifié (SSM) 2.703,74 €», indice 968,04",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250711-avis-80-99-fr-de.pdf",
      },
      {
        parameter: "Tarif de base 2025 — limites des tranches",
        seeded: lu.brackets.map((b) => b.upTo),
        published: [
          13230, 15435, 17640, 19845, 22050, 24255, 26550, 28845, 31140, 33435, 35730, 38025,
          40320, 42615, 44910, 47205, 49500, 51795, 54090, 117450, 176160, 234870, null,
        ],
        source: "art. 118 LIR — tarif applicable à partir de l'année d'imposition 2025",
        url: "https://impotsdirects.public.lu/fr/az/t/tarif_pers.html",
      },
      {
        parameter: "Tarif de base 2025 — taux",
        seeded: lu.brackets.map((b) => b.rate),
        published: [
          0, 0.08, 0.09, 0.1, 0.11, 0.12, 0.14, 0.16, 0.18, 0.2, 0.22, 0.24, 0.26, 0.28, 0.3,
          0.32, 0.34, 0.36, 0.38, 0.39, 0.4, 0.41, 0.42,
        ],
        source: "art. 118 LIR — tarif applicable à partir de l'année d'imposition 2025",
        url: "https://impotsdirects.public.lu/fr/az/t/tarif_pers.html",
      },
      {
        parameter: "Classe 1a 2025 — part du complément, montant de référence et plancher du plafonnement",
        seeded: [lu.classOneA.fraction, lu.classOneA.complementTo, lu.classOneA.cappedFrom],
        published: [0.25, 79380, 51804],
        source: "art. 120bis L.I.R. — un quart du complément à 79.380 €, plafonnement dès 51.804 €",
        url: "https://impotsdirects.public.lu/fr/az/t/tarif_pers.html",
      },
      {
        parameter: "Classe 1a 2025 — taux d'accroissement maximaux et leurs tranches",
        seeded: [
          ...lu.classOneA.cappedRates.map((b) => b.upTo),
          ...lu.classOneA.cappedRates.map((b) => b.rate),
        ],
        published: [117450, 176160, 234870, null, 0.39, 0.4, 0.41, 0.42],
        source: "art. 120bis L.I.R. — 39 %, 40 %, 41 % et 42 % sur les mêmes tranches que le tarif",
        url: "https://impotsdirects.public.lu/fr/az/t/tarif_pers.html",
      },
      {
        parameter: "Contribution au fonds pour l'emploi — taux et seuils",
        seeded: [
          lu.surcharge.rate,
          lu.surcharge.higherRate,
          lu.surcharge.from,
          lu.surcharge.fromJoint,
        ],
        published: [0.07, 0.09, 150000, 300000],
        source: "Loi modifiée du 30 juin 1976 portant création d'un fonds pour l'emploi",
        url: "https://impotsdirects.public.lu/fr/baremes.html",
      },
      {
        parameter: "Crédit d'impôt salarié et CI-CO2 — montants et bornes 2025",
        seeded: [
          lu.credit.max,
          lu.credit.carbonMax,
          lu.credit.from,
          lu.credit.fullFrom,
          lu.credit.taperFrom,
          lu.credit.taperTo,
        ],
        published: [600, 192, 936, 11265, 40000, 80000],
        source: "art. 139bis LIR — CIS et CI-CO2 salarié pour l'année d'imposition 2025",
        url: "https://impotsdirects.public.lu/fr/az/c/credit-impot-salaries/cis2025.html",
      },
      {
        parameter: "Cotisations du salarié — pension et maladie",
        // l'avis imprime la maladie en deux lignes, 2,80% et 0,25%: 3,05%
        // est la somme que le paramètre porte
        seeded: [lu.pensionRate, lu.healthRate],
        published: [0.08, 0.0305],
        source:
          "CCSS, avis aux employeurs du 17.01.2025 — part assuré: pension 8,00%, maladie 2,80%, majoration 0,25%",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250117-avis-80-99-fr-de.pdf",
      },
      {
        parameter: "Abattement mensuel de l'assurance dépendance — un quart du SSM",
        // le taux de 1,40% est dans l'avis de janvier, l'abattement dans
        // celui de juillet: une ligne par document, chacune avec le sien
        seeded: lu.dependency.abatementMonthly,
        published: 675.93,
        source:
          "CCSS, avis aux employeurs du 11.07.2025 — «un abattement correspondant à ¼ du salaire social minimum (675,93 EUR)»",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250711-avis-80-99-fr-de.pdf",
      },
      {
        parameter: "Taux de l'assurance dépendance",
        seeded: lu.dependency.rate,
        published: 0.014,
        source: "CCSS, avis aux employeurs du 17.01.2025 — «Assurance dépendance 1,40 %»",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250117-avis-80-99-fr-de.pdf",
      },
      {
        parameter: "Frais d'obtention et dépenses spéciales forfaitaires",
        seeded: [lu.deductions.workExpenses, lu.deductions.special],
        published: [540, 480],
        source: "art. 107 et 113 LIR — minima forfaitaires",
        url: "https://impotsdirects.public.lu/fr/baremes.html",
      },
      {
        parameter: "Cotisations patronales — pension, maladie, accident, santé au travail, mutualité",
        seeded: [
          lu.employer.pension,
          lu.employer.health,
          lu.employer.accident,
          lu.employer.occupationalHealth,
          lu.employer.mutual,
        ],
        published: [0.08, 0.0305, 0.007, 0.0014, 0.0007],
        source:
          "CCSS, avis aux employeurs du 17.01.2025 — part employeur: pension 8,00%, maladie 2,80% + 0,25%, accident 0,700%, santé au travail 0,14%, mutualité classe 1 0,07%",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250117-avis-80-99-fr-de.pdf",
      },
    ],
    diverging: [
      {
        parameter: "Plafond cotisable mensuel — cinq fois le salaire social minimum",
        // 279,30 × 5 × 968,04/100 côté CCSS, l'indice appliqué avant l'arrondi;
        // cinq fois le SSM déjà arrondi côté paramètre. Deux centimes d'écart,
        // et une signature de moins tant qu'ils ne sont pas réconciliés.
        seeded: lu.ceilingMonthly,
        published: 13518.68,
        source: "CCSS, avis aux employeurs du 11.07.2025 — «Maximum cotisable (5 x SSM) 13.518,68 €»",
        url: "https://ccss.public.lu/dam-assets/publications/2025/ccss-20250711-avis-80-99-fr-de.pdf",
      },
    ],
  },
  {
    code: "MT",
    section: "classTwo",
    covers: ["rate", "maximumIncome"],
    rows: [
      {
        parameter: "Class 2 contribution rate for a self-occupied person",
        seeded: mt.classTwo.rate,
        published: 0.15,
        source: "Social Security Act (Cap. 318), Class 2 contributions",
        url: "https://socialsecurity.gov.mt/en/contributory-social-security-contributions/",
      },
      {
        parameter: "Maximum annual income on which Class 2 is charged",
        // 15% of it is €4,245.50, which is where the contribution stops
        seeded: mt.classTwo.maximumIncome,
        published: 28303.35,
        source: "Department of Social Security — Class 2 contribution rates 2025",
        url: "https://socialsecurity.gov.mt/en/contributory-social-security-contributions/",
      },
      {
        parameter: "Single rates — band ceilings",
        seeded: mt.single.map((b) => b.upTo),
        published: [12000, 16000, 60000, null],
        source: "Art. 56 Income Tax Act (Cap. 123), basis year 2025",
        url: "https://cfr.gov.mt/en/individuals/Pages/Tax-Rates.aspx",
      },
      {
        parameter: "Single rates — rates and subtractions",
        seeded: [...mt.single.map((b) => b.rate), ...mt.single.map((b) => b.subtract)],
        published: [0, 0.15, 0.25, 0.35, 0, 1800, 3400, 9400],
        source: "Art. 56 Income Tax Act (Cap. 123), basis year 2025",
        url: "https://cfr.gov.mt/en/individuals/Pages/Tax-Rates.aspx",
      },
      {
        parameter: "Married rates — band ceilings and subtractions",
        seeded: [...mt.married.map((b) => b.upTo), ...mt.married.map((b) => b.subtract)],
        published: [15000, 23000, 60000, null, 0, 2250, 4550, 10550],
        source: "Art. 56 Income Tax Act (Cap. 123), married computation, basis year 2025",
        url: "https://cfr.gov.mt/en/individuals/Pages/Tax-Rates.aspx",
      },
      {
        parameter: "Parent rates — band ceilings and subtractions",
        seeded: [...mt.parent.map((b) => b.upTo), ...mt.parent.map((b) => b.subtract)],
        published: [13000, 17500, 60000, null, 0, 1950, 3700, 9700],
        source: "Art. 56 Income Tax Act (Cap. 123), parent computation, basis year 2025",
        url: "https://cfr.gov.mt/en/individuals/Pages/Tax-Rates.aspx",
      },
      {
        parameter: "Class 1 rate and annual maximum for those born after 1961",
        seeded: [mt.classOne.rate, mt.classOne.maximum],
        published: [0.1, 2830.36],
        source: "Department of Social Security — Class 1 contribution rates 2025",
        url: "https://socialsecurity.gov.mt/en/contributory-social-security-contributions/",
      },
      {
        parameter: "Employer Class 1 rate",
        seeded: mt.employerRate,
        published: 0.1,
        source: "Social Security Act (Cap. 318), employer share of Class 1",
        url: "https://socialsecurity.gov.mt/en/contributory-social-security-contributions/",
      },
    ],
  },
  {
    code: "CY",
    section: "selfEmployed",
    covers: ["socialRate", "ghsRate"],
    rows: [
      {
        parameter: "Self-employed social insurance contribution",
        seeded: cy.selfEmployed.socialRate,
        published: 0.166,
        source: "Social Insurance Law 59(I)/2010 — rate for self-employed persons, 2024–2028",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sid.nsf/index_en/index_en",
      },
      {
        parameter: "Self-employed General Healthcare System contribution",
        seeded: cy.selfEmployed.ghsRate,
        published: 0.04,
        source:
          "Health Insurance Organisation, GHS financing — «Self-employed | 2,55% | 4,00%», the full-implementation rate set by the General Healthcare System (Amending) Law of 2017",
        url: "https://www.gesy.org.cy/en-us/hiofinancing",
      },
      {
        parameter: "Income tax bands",
        seeded: cy.brackets.map((b) => b.upTo),
        published: [19500, 28000, 36300, 60000, null],
        source: "s.5 and Second Schedule, Income Tax Law 118(I)/2002",
        url: "https://www.mof.gov.cy/mof/tax/taxdep.nsf/index_en/index_en",
      },
      {
        parameter: "Income tax rates",
        seeded: cy.brackets.map((b) => b.rate),
        published: [0, 0.2, 0.25, 0.3, 0.35],
        source: "s.5 and Second Schedule, Income Tax Law 118(I)/2002",
        url: "https://www.mof.gov.cy/mof/tax/taxdep.nsf/index_en/index_en",
      },
      {
        parameter: "Employee social insurance and GHS contributions",
        seeded: [cy.employeeSocialRate, cy.ghsEmployeeRate],
        published: [0.088, 0.0265],
        source: "Social Insurance Law 59(I)/2010 and GHS Law 89(I)/2001",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sid.nsf/index_en/index_en",
      },
      {
        parameter: "Employer contributions — social insurance, GHS, redundancy, training, cohesion",
        seeded: [
          cy.employer.social,
          cy.employer.ghs,
          cy.employer.redundancy,
          cy.employer.training,
          cy.employer.cohesion,
        ],
        published: [0.088, 0.029, 0.012, 0.005, 0.02],
        source: "Social Insurance Services — employer contribution table 2025",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sid.nsf/index_en/index_en",
      },
      {
        parameter: "Maximum insurable emoluments for 2025",
        seeded: cy.socialCeiling,
        published: 66612,
        source: "Social Insurance Services — maximum insurable earnings, to 31 December 2025",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sid.nsf/index_en/index_en",
      },
      {
        parameter: "Annual income ceiling for GHS contributions",
        seeded: cy.ghsCeiling,
        published: 180000,
        source:
          "Health Insurance Organisation, GHS financing — «the total maximum annual amount on which contributions will be paid is € 180,000»",
        url: "https://www.gesy.org.cy/en-us/hiofinancing",
      },
      {
        parameter: "Cap on the deduction for contributions — one fifth of income",
        seeded: cy.deductionCap,
        published: 0.2,
        source: "s.14 Income Tax Law 118(I)/2002",
        url: "https://www.mof.gov.cy/mof/tax/taxdep.nsf/index_en/index_en",
      },
    ],
  },
  {
    code: "FI",
    section: "selfEmployed",
    covers: ["yelRate", "yelMinimum", "yelMaximum", "dailyAllowanceRate"],
    rows: [
      {
        parameter: "YEL-maksuprosentti alle 53-vuotiaalle ja 63 vuotta täyttäneelle",
        seeded: fi.selfEmployed.yelRate,
        published: 0.241,
        source: "Ilmarinen — sosiaalivakuutusmaksut ja rajamäärät 2025",
        url: "https://www.ilmarinen.fi/media_global/tka-koulutusmateriaalit/sosiaalivakuutusmaksut-ja-rajamaarat-2025--2024.pdf",
      },
      {
        parameter: "YEL-työtulon alaraja vuonna 2025",
        seeded: fi.selfEmployed.yelMinimum,
        published: 9208.43,
        source: "Ilmarinen — sosiaalivakuutusmaksut ja rajamäärät 2025",
        url: "https://www.ilmarinen.fi/media_global/tka-koulutusmateriaalit/sosiaalivakuutusmaksut-ja-rajamaarat-2025--2024.pdf",
      },
      {
        parameter: "YEL-työtulon yläraja vuonna 2025",
        seeded: fi.selfEmployed.yelMaximum,
        published: 209125,
        source: "Ilmarinen — sosiaalivakuutusmaksut ja rajamäärät 2025",
        url: "https://www.ilmarinen.fi/media_global/tka-koulutusmateriaalit/sosiaalivakuutusmaksut-ja-rajamaarat-2025--2024.pdf",
      },
      {
        parameter: "Yrittäjän päivärahamaksu — 0,84% ja 0,20 prosenttiyksikön korotus",
        seeded: fi.selfEmployed.dailyAllowanceRate,
        published: 0.0104,
        source: "Verohallinto — vakuutetun sairausvakuutusmaksu 2025",
        url: "https://www.vero.fi/syventavat-vero-ohjeet/ohje-hakusivu/338472/vakuutetun-sairausvakuutusmaksu2/",
      },
      {
        parameter: "Valtion tuloveroasteikko 2025 — tulorajat",
        seeded: fi.brackets.map((b) => b.upTo),
        published: [21200, 31500, 52100, 88200, 150000, null],
        source: "Laki vuoden 2025 tuloveroasteikosta",
        url: "https://www.veronmaksajat.fi/tutkimus-ja-tilastot/tuloverot/tuloveroasteikot-valtio/valtion-tuloveroasteikko-2025/",
      },
      {
        parameter: "Valtion tuloveroasteikko 2025 — marginaaliprosentit",
        seeded: fi.brackets.map((b) => b.rate),
        published: [0.1264, 0.19, 0.3025, 0.34, 0.4175, 0.4425],
        source: "Laki vuoden 2025 tuloveroasteikosta",
        url: "https://www.veronmaksajat.fi/tutkimus-ja-tilastot/tuloverot/tuloveroasteikot-valtio/valtion-tuloveroasteikko-2025/",
      },
      {
        parameter: "Työtulovähennys — prosentti, enimmäismäärä ja lapsikorotus",
        seeded: [fi.workCredit.rate, fi.workCredit.max, fi.workCredit.perChild],
        published: [0.18, 3225, 50],
        source: "TVL 125 § — vuoden 2025 työtulovähennys",
        url: "https://www.veronmaksajat.fi/neuvot/henkiloverotus/tyo-elake-ja-etuudet/verovahennykset/2025/ansiotulosta-tehtavat-vahennykset-2025/",
      },
      {
        parameter: "Työtulovähennyksen pienenemisrajat ja -prosentit",
        seeded: [
          fi.workCredit.reduceFrom,
          fi.workCredit.reduceRate,
          fi.workCredit.higherFrom,
          fi.workCredit.higherRate,
        ],
        published: [24250, 0.0222, 42550, 0.0344],
        source: "TVL 125 § — 2,22% yli 24 250 euron ja 3,44% yli 42 550 euron",
        url: "https://www.veronmaksajat.fi/neuvot/henkiloverotus/tyo-elake-ja-etuudet/verovahennykset/2025/ansiotulosta-tehtavat-vahennykset-2025/",
      },
      {
        parameter: "Perusvähennyksen enimmäismäärä ja poistumaprosentti",
        seeded: [fi.basicDeduction.max, fi.basicDeduction.taper],
        published: [4115, 0.18],
        source: "TVL 106 § — vuoden 2025 perusvähennys",
        url: "https://www.veronmaksajat.fi/neuvot/henkiloverotus/tyo-elake-ja-etuudet/verovahennykset/2025/ansiotulosta-tehtavat-vahennykset-2025/",
      },
      {
        parameter: "Palkansaajan TyEL-maksu ja työttömyysvakuutusmaksu 2025",
        seeded: [fi.pensionRate, fi.unemploymentRate],
        published: [0.0715, 0.0059],
        source: "EK — vuoden 2025 sosiaalivakuutusmaksut",
        url: "https://ek.fi/wp-content/uploads/2024/12/VUODEN-2025-SOSIAALIVAKUUTUSMAKSUT_final.pdf",
      },
      {
        parameter: "Päivärahamaksu ja sen tuloraja, sekä sairaanhoitomaksu 2025",
        seeded: [fi.dailyAllowance.rate, fi.dailyAllowance.from, fi.medicalCareRate],
        published: [0.0084, 16862, 0.0106],
        source: "EK — vuoden 2025 sosiaalivakuutusmaksut; sairaanhoitomaksu nousi 0,51 %:sta",
        url: "https://ek.fi/wp-content/uploads/2024/12/VUODEN-2025-SOSIAALIVAKUUTUSMAKSUT_final.pdf",
      },
      {
        parameter: "Yle-vero — prosentti, tuloraja ja enimmäismäärä 2025",
        seeded: [fi.broadcastTax.rate, fi.broadcastTax.from, fi.broadcastTax.max],
        published: [0.025, 15150, 160],
        source: "Verohallinto — muutokset veroperusteisiin vuonna 2025",
        url: "https://www.vero.fi/tietoa-verohallinnosta/tilastot/verotulojen-kehitys/muutokset-veroperusteisiin-verovuosittain/2025/",
      },
      {
        parameter: "Keskimääräinen kunnallisveroprosentti ja kirkollisveroprosentti 2025",
        seeded: [fi.regions[0].municipalRate, fi.regions[1].churchRate],
        published: [0.0754, 0.0138],
        source: "Veronmaksajain Keskusliitto — palkansaajan veroprosentit 2025",
        url: "https://www.veronmaksajat.fi/tutkimus-ja-tilastot/tuloverot/palkansaajan-veroprosentit/palkansaajan-veroprosentit-2025/",
      },
    ],
  },
  {
    code: "GR",
    section: "selfEmployed",
    covers: ["contributionMonthly", "unemploymentMonthly"],
    rows: [
      {
        parameter: "1η ασφαλιστική κατηγορία μη μισθωτών — μηνιαία εισφορά 2025",
        // 180.58 pension + 5.82 sickness in cash + 58.25 in kind
        seeded: gr.selfEmployed.contributionMonthly,
        published: 244.65,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 2/2025 — 1η ασφαλιστική κατηγορία, «180,58 5,82 58,25 244,65», εισφορές 2025 προσαυξημένες κατά 2,7%",
        url: "https://www.e-efka.gov.gr/sites/default/files/2025-01/%CE%95%CE%B3%CE%BA%CF%8D%CE%BA%CE%BB%CE%B9%CE%BF%CF%82%202-2025.pdf",
      },
      {
        parameter: "Εισφορά ανεργίας μη μισθωτών, μηνιαίως",
        seeded: gr.selfEmployed.unemploymentMonthly,
        published: 10,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 2/2025 — «συνεισπράττονται επιπλέον εισφορές υπέρ του Κλάδου Ανεργίας (ΟΑΕΔ) ύψους 10€»",
        url: "https://www.e-efka.gov.gr/sites/default/files/2025-01/%CE%95%CE%B3%CE%BA%CF%8D%CE%BA%CE%BB%CE%B9%CE%BF%CF%82%202-2025.pdf",
      },
      {
        parameter: "Κλίμακα φορολογίας εισοδήματος — όρια κλιμακίων",
        seeded: gr.brackets.map((b) => b.upTo),
        published: [10000, 20000, 30000, 40000, null],
        source:
          "ΑΑΔΕ, Εγχειρίδιο ερωτήσεων-απαντήσεων (Μάιος 2026) — κλίμακα φορολογικού έτους 2025, άρθρο 15 παρ. 1 ν. 4172/2013",
        url: "https://www.aade.gr/sites/default/files/2026-05/egxeiridio_erotiseon_apantiseon_forologias_may_2026_0.pdf",
      },
      {
        parameter: "Κλίμακα φορολογίας εισοδήματος — συντελεστές",
        seeded: gr.brackets.map((b) => b.rate),
        published: [0.09, 0.22, 0.28, 0.36, 0.44],
        source:
          "ΑΑΔΕ, Εγχειρίδιο ερωτήσεων-απαντήσεων (Μάιος 2026) — πέντε κλιμάκια με ανώτερο συντελεστή 44% πάνω από 40.000 ευρώ, φορολογικό έτος 2025",
        url: "https://www.aade.gr/sites/default/files/2026-05/egxeiridio_erotiseon_apantiseon_forologias_may_2026_0.pdf",
      },
      {
        parameter: "Μείωση φόρου κατά αριθμό εξαρτώμενων τέκνων",
        seeded: gr.credit.amounts,
        published: [777, 900, 1120, 1340, 1580, 1780],
        source:
          "ΑΑΔΕ, Εγχειρίδιο ερωτήσεων-απαντήσεων (Μάιος 2026) — άρθρο 16 παρ. 1 ν. 4172/2013, από 777 έως 1.780 ευρώ",
        url: "https://www.aade.gr/sites/default/files/2026-05/egxeiridio_erotiseon_apantiseon_forologias_may_2026_0.pdf",
      },
      {
        parameter: "Όριο και ρυθμός περιορισμού της μείωσης φόρου",
        seeded: [gr.credit.reduceFrom, gr.credit.reducePer, gr.credit.reduceBy],
        published: [12000, 1000, 20],
        source:
          "ΑΑΔΕ, Εγχειρίδιο ερωτήσεων-απαντήσεων (Μάιος 2026) — άρθρο 16 παρ. 2 ν. 4172/2013, 20 ευρώ ανά 1.000 ευρώ άνω των 12.000",
        url: "https://www.aade.gr/sites/default/files/2026-05/egxeiridio_erotiseon_apantiseon_forologias_may_2026_0.pdf",
      },
      {
        parameter: "Ποσοστό εισφοράς εργοδότη από 1.1.2025",
        seeded: gr.employerRate,
        published: 0.2179,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 38/2024 — ΚΠΚ 101 (ΜΙΚΤΑ, ΙΚΑ-ΤΕΑΜ), «13,37 21,79 35,16», ισχύς από 1/1/2025",
        url: "https://www.e-efka.gov.gr/sites/default/files/2024-12/%CE%95%CE%93%CE%9A.%2038_2024_%CE%9C%CE%95%CE%99%CE%A9%CE%A3%CE%97%20%CE%91%CE%A3%CE%A6.%20%CE%95%CE%99%CE%A3%CE%A6%CE%9F%CE%A1%CE%A9%CE%9D%20%CE%99%CE%94%CE%99%CE%A9%CE%A4.%20%CE%94%CE%99%CE%9A%CE%91%CE%99%CE%9F%CE%A5%202025%20%28971%CE%A546%CE%9C%CE%91%CE%A0%CE%A3-348%29.pdf",
      },
      {
        parameter: "Ανώτατο όριο ασφαλιστέων αποδοχών, μηνιαίως",
        seeded: gr.socialCeilingMonthly,
        published: 7572.62,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 3/2025 — «διαμορφώνεται … από 01.01.2025, στο ποσό των 7.572,62 ευρώ (€) μηνιαίως»",
        url: "https://www.e-efka.gov.gr/sites/default/files/2025-02/EGK_3_2025.pdf",
      },
    ],
    diverging: [
      {
        parameter: "Ποσοστό εισφοράς μισθωτού από 1.1.2025",
        // η εγκύκλιος τυπώνει 13,37% και οι κλάδοι της το επιβεβαιώνουν στο
        // άθροισμα: 6,67 + 1,65 + 0,40 + 1,20 + 0,10 + 0,35 + 3,00. Τα τρία
        // χιλιοστά που κρατά ο κανόνας μας δεν τα δημοσιεύει κανείς
        seeded: gr.employeeRate,
        published: 0.1337,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 38/2024 — ΚΠΚ 101 (ΜΙΚΤΑ, ΙΚΑ-ΤΕΑΜ), «13,37 21,79 35,16», ισχύς από 1/1/2025",
        url: "https://www.e-efka.gov.gr/sites/default/files/2024-12/%CE%95%CE%93%CE%9A.%2038_2024_%CE%9C%CE%95%CE%99%CE%A9%CE%A3%CE%97%20%CE%91%CE%A3%CE%A6.%20%CE%95%CE%99%CE%A3%CE%A6%CE%9F%CE%A1%CE%A9%CE%9D%20%CE%99%CE%94%CE%99%CE%A9%CE%A4.%20%CE%94%CE%99%CE%9A%CE%91%CE%99%CE%9F%CE%A5%202025%20%28971%CE%A546%CE%9C%CE%91%CE%A0%CE%A3-348%29.pdf",
      },
    ],
  },
  {
    code: "HU",
    section: "selfEmployed",
    covers: ["expenseRate", "exemptMonths", "socialFloorRate", "employerFloorRate"],
    rows: [
      {
        parameter: "Költséghányad átalányadózásnál, általános tevékenységre",
        seeded: hu.selfEmployed.expenseRate,
        published: 0.4,
        source: "1995. évi CXVII. törvény 53. § (1) bekezdés a) pont",
        url: "https://nav.gov.hu/ado/szja",
      },
      {
        parameter: "Adómentes átalányban megállapított jövedelem — az éves minimálbér fele",
        seeded: hu.selfEmployed.exemptMonths,
        published: 6,
        source: "1995. évi CXVII. törvény 1. számú melléklet 4.48. pont",
        url: "https://nav.gov.hu/ado/szja",
      },
      {
        parameter: "Járulékfizetési alsó határ — a minimálbér",
        seeded: hu.selfEmployed.socialFloorRate,
        published: 1,
        source: "2019. évi CXXII. törvény 40. § (2) bekezdés",
        url: "https://nav.gov.hu/ado/jarulek",
      },
      {
        parameter: "Szocho alsó határa — a minimálbér 112,5 százaléka",
        seeded: hu.selfEmployed.employerFloorRate,
        published: 1.125,
        source: "2018. évi LII. törvény 8. § (1) bekezdés",
        url: "https://nav.gov.hu/ado/szocho",
      },
      {
        parameter: "Személyi jövedelemadó kulcsa",
        seeded: hu.rate,
        published: 0.15,
        source: "1995. évi CXVII. törvény 8. § (1) bekezdés",
        url: "https://nav.gov.hu/ado/szja",
      },
      {
        parameter: "Társadalombiztosítási járulék mértéke",
        // 10% pension, 7% health and 1.5% labour market as one rate since 2020
        seeded: hu.employeeSocialRate,
        published: 0.185,
        source: "2019. évi CXXII. törvény 25. §",
        url: "https://nav.gov.hu/ado/jarulek",
      },
      {
        parameter: "Szociális hozzájárulási adó mértéke",
        seeded: hu.employerRate,
        published: 0.13,
        source: "2018. évi LII. törvény 2. § (1) bekezdés",
        url: "https://nav.gov.hu/ado/szocho",
      },
      {
        parameter: "Minimálbér havi összege 2025-ben",
        seeded: hu.minimumWageMonthly,
        published: 290800,
        source: "Kormányrendelet a kötelező legkisebb munkabérről, 2025",
        url: "https://nav.gov.hu/ado/jarulek",
      },
      {
        parameter: "Családi kedvezmény havi összege eltartottanként, 2025. július 1-től",
        seeded: hu.familyAllowance,
        published: [100000, 200000, 330000],
        source: "1995. évi CXVII. törvény 29/A. § — 15 000, 30 000 és 49 500 Ft adómegtakarítás",
        url: "https://nav.gov.hu/ado/szja/emelkedik-a-csaladi-kedvezmeny-osszege",
      },
    ],
  },
  {
    code: "HR",
    section: "selfEmployed",
    covers: ["baseMonthly", "healthRate"],
    rows: [
      {
        parameter: "Mjesečna osnovica za obrtnika koji utvrđuje dohodak — koeficijent 0,65",
        seeded: hr.selfEmployed.baseMonthly,
        published: 1168.7,
        source: "Naredba o iznosima osnovica za obračun doprinosa za 2025. (NN 137/2024)",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2024_11_137_2266.html",
      },
      {
        parameter: "Stopa doprinosa za zdravstveno osiguranje",
        seeded: hr.selfEmployed.healthRate,
        published: 0.165,
        source: "Zakon o doprinosima čl. 14 — stopa za obvezno zdravstveno osiguranje",
        url: "https://www.zakon.hr/z/365/Zakon-o-doprinosima",
      },
      {
        parameter: "Stopa doprinosa za mirovinsko osiguranje, oba stupa",
        seeded: [hr.pensionRate, hr.pillarOneRate],
        published: [0.2, 0.15],
        source: "Zakon o doprinosima — 15% za I. stup i 5% za II. stup",
        url: "https://www.zakon.hr/z/365/Zakon-o-doprinosima",
      },
      {
        parameter: "Najviša mjesečna osnovica — koeficijent 6,00",
        // six times the €1,798 average gross wage of January to August 2024
        seeded: hr.socialCeilingMonthly,
        published: 10788,
        source: "Naredba o iznosima osnovica za obračun doprinosa za 2025. (NN 137/2024)",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2024_11_137_2266.html",
      },
      {
        parameter: "Umanjenje mjesečne osnovice I. stupa — najviši iznos i raspon plaće",
        seeded: [hr.pensionRelief.max, hr.pensionRelief.from, hr.pensionRelief.to],
        published: [300, 700, 1300],
        source: "Zakon o doprinosima čl. 20.a — umanjenje osnovice za niže plaće",
        url: "https://www.zakon.hr/z/365/Zakon-o-doprinosima",
      },
      {
        parameter: "Osnovni osobni odbitak mjesečno",
        seeded: hr.allowanceBase,
        published: 600,
        source: "Zakon o porezu na dohodak čl. 14 — osnovica osobnog odbitka od 1. 1. 2025.",
        url: "https://porezna-uprava.gov.hr/hr/osobni-odbitak/4134",
      },
      {
        parameter: "Koeficijenti osobnog odbitka za uzdržavanu djecu, prvo do peto",
        seeded: hr.childCoefficients,
        published: [0.5, 0.7, 1.0, 1.4, 1.9],
        source: "Zakon o porezu na dohodak čl. 14 st. 4",
        url: "https://porezna-uprava.gov.hr/hr/osobni-odbitak/4134",
      },
      {
        parameter: "Godišnji prag za višu poreznu stopu",
        seeded: hr.threshold,
        published: 60000,
        source: "Zakon o porezu na dohodak čl. 19 — 5.000 € mjesečno od 1. 1. 2025.",
        url: "https://porezna-uprava.gov.hr/hr/porezna-osnovica-i-stope/4775",
      },
      {
        parameter: "Zadane porezne stope kad jedinica ne donese odluku",
        seeded: [hr.regions[0].lowerRate, hr.regions[0].higherRate],
        published: [0.2, 0.3],
        source: "Zakon o porezu na dohodak čl. 19 st. 5",
        url: "https://porezna-uprava.gov.hr/hr/porezne-stope-godisnjeg-poreza-na-dohodak/4764",
      },
      {
        parameter: "Porezne stope Grada Zagreba za 2025.",
        seeded: [hr.regions[1].lowerRate, hr.regions[1].higherRate],
        published: [0.23, 0.33],
        source: "Odluka o visini poreznih stopa godišnjeg poreza na dohodak Grada Zagreba (NN 28/2025)",
        url: "https://porezna-uprava.gov.hr/hr/porezne-stope-godisnjeg-poreza-na-dohodak/4764",
      },
    ],
  },
  {
    code: "SI",
    section: "selfEmployed",
    covers: ["rate", "minimumBaseMonthly", "maximumBaseMonthly"],
    rows: [
      {
        parameter: "Skupna stopnja prispevkov samozaposlene osebe",
        // both halves of every fund, since a sole trader is employer and
        // employee at once; the 2% for long-term care is counted separately
        seeded: si.selfEmployed.rate,
        published: 0.382,
        source: "ZPIZ-2 in ZZVZZ — stopnje prispevkov za samozaposlene, 2025",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Najnižja osnova za prispevke — 60 % povprečne plače",
        seeded: si.selfEmployed.minimumBaseMonthly,
        published: 1436.95,
        source: "Najnižja osnova za izplačila od 1. 3. 2025 do 28. 2. 2026 (povprečna plača 2024: 2.394,92 €)",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Najvišja osnova za prispevke — 3,5-kratnik povprečne plače",
        seeded: si.selfEmployed.maximumBaseMonthly,
        published: 8382.22,
        source: "ZPIZ-2 145. člen — najvišja zavarovalna osnova za leto 2025",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Lestvica za odmero dohodnine 2025 — meje razredov",
        seeded: si.brackets.map((b) => b.upTo),
        published: [9210.26, 27089, 54178, 78016.32, null],
        source: "Pravilnik o določitvi usklajenih zneskov olajšav in lestvice za leto 2025 (Ur. l. RS 108/24)",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Lestvica za odmero dohodnine 2025 — stopnje",
        seeded: si.brackets.map((b) => b.rate),
        published: [0.16, 0.26, 0.33, 0.39, 0.5],
        source: "ZDoh-2 122. člen v povezavi s Pravilnikom za leto 2025",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Splošna olajšava in enačba povečane splošne olajšave",
        seeded: [
          si.generalAllowance.flat,
          si.generalAllowance.threshold,
          si.generalAllowance.extraBase,
          si.generalAllowance.extraSlope,
        ],
        published: [5260, 16832, 19736.99, 1.17259],
        source: "Pravilnik (Ur. l. RS 108/24) — 5.260,00 + (19.736,99 − 1,17259 × skupni dohodek)",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Posebna olajšava za vzdrževane otroke, prvi do peti",
        seeded: si.childAllowance,
        published: [2838.3, 3085.52, 5146.39, 7207.26, 9268.12],
        source: "Pravilnik (Ur. l. RS 108/24) — usklajeni zneski olajšav za leto 2025",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Stopnji prispevkov delojemalca in delodajalca",
        seeded: [si.employeeRate, si.employerRate],
        published: [0.221, 0.161],
        source: "ZPIZ-2, ZZVZZ, ZUTD in ZSDP — skupni stopnji pred prispevkom za dolgotrajno oskrbo",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Prispevek za dolgotrajno oskrbo, vsaka stran",
        seeded: si.longTermCareRate,
        published: 0.01,
        source: "ZDOsk-1 — obvezno plačevanje od 1. julija 2025",
        url: "https://www.zzzs.si/dolgotrajna-oskrba/",
      },
      {
        parameter: "Obvezni zdravstveni prispevek na mesec",
        seeded: si.healthLevyMonthly,
        published: 37.17,
        source: "ZZVZZ — znesek od 1. marca 2025 dalje",
        url: "https://zavezanec.zzzs.si/prispevki-za-obvezno-zdravstveno-zavarovanje/obvezni-zdravstveni-prispevek/",
      },
    ],
  },
  {
    code: "SK",
    section: "selfEmployed",
    covers: [
      "expenseRate",
      "expenseCap",
      "coefficient",
      "socialRate",
      "healthRate",
      "minimumBaseMonthly",
    ],
    rows: [
      {
        parameter: "Paušálne výdavky — 60 % z úhrnu príjmov",
        seeded: sk.selfEmployed.expenseRate,
        published: 0.6,
        source: "§6 ods. 10 zákona č. 595/2003 Z. z. o dani z príjmov",
        url: "https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2003/595/",
      },
      {
        parameter: "Ročný strop paušálnych výdavkov",
        seeded: sk.selfEmployed.expenseCap,
        published: 20000,
        source: "§6 ods. 10 zákona č. 595/2003 Z. z. — najviac 20 000 eur ročne",
        url: "https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2003/595/",
      },
      {
        parameter: "Koeficient na výpočet vymeriavacieho základu SZČO",
        seeded: sk.selfEmployed.coefficient,
        published: 1.486,
        source: "§138 ods. 5 zákona č. 461/2003 Z. z. o sociálnom poistení",
        url: "https://www.socpoist.sk/socialne-poistenie/platenie-poistneho/tabulky-platenia-poistneho/tabulky-platenia-poistneho-od-1-5",
      },
      {
        parameter: "Sadzba poistného na sociálne poistenie SZČO",
        seeded: sk.selfEmployed.socialRate,
        published: 0.3315,
        source: "Sociálna poisťovňa — tabuľky platenia poistného od 1. januára 2025",
        url: "https://www.socpoist.sk/socialne-poistenie/platenie-poistneho/tabulky-platenia-poistneho/tabulky-platenia-poistneho-od-1-5",
      },
      {
        parameter: "Sadzba poistného na zdravotné poistenie SZČO",
        // raised for 2024 to 2027; 7.5% for a trader with a recognised disability
        seeded: sk.selfEmployed.healthRate,
        published: 0.15,
        source: "§12 zákona č. 580/2004 Z. z. — dočasne zvýšená sadzba na roky 2024–2027",
        url: "https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2004/580/",
      },
      {
        parameter: "Minimálny vymeriavací základ SZČO za mesiac",
        seeded: sk.selfEmployed.minimumBaseMonthly,
        published: 715,
        source: "Sociálna poisťovňa — 50 % priemernej mzdy, minimum pre rok 2025",
        url: "https://www.socpoist.sk/socialne-poistenie/platenie-poistneho/tabulky-platenia-poistneho/tabulky-platenia-poistneho-od-1-5",
      },
      {
        parameter: "Nezdaniteľná časť základu dane na daňovníka",
        // 21 times the subsistence minimum of €273.99
        seeded: sk.allowance.max,
        published: 5753.79,
        source: "§11 ods. 2 písm. a) zákona č. 595/2003 Z. z., rok 2025",
        url: "https://podpora.financnasprava.sk/830244-Nezdanite%C4%BEn%C3%A1-%C4%8Das%C5%A5-z%C3%A1kladu-dane-na-da%C5%88ovn%C3%ADka-za-rok-2025",
      },
      {
        parameter: "Hranica, nad ktorou sa nezdaniteľná časť kráti, a konštanta krátenia",
        // 92.8 and 44.2 times the subsistence minimum
        seeded: [sk.allowance.from, sk.allowance.base],
        published: [25426.27, 12110.36],
        source: "§11 ods. 2 písm. b) zákona č. 595/2003 Z. z. — 12 110,36 − (ZD / 4)",
        url: "https://podpora.financnasprava.sk/830244-Nezdanite%C4%BEn%C3%A1-%C4%8Das%C5%A5-z%C3%A1kladu-dane-na-da%C5%88ovn%C3%ADka-za-rok-2025",
      },
      {
        parameter: "Hranica sadzby 25 % — 176,8-násobok životného minima",
        seeded: sk.brackets.map((b) => b.upTo),
        published: [48441.43, null],
        source: "§15 písm. a) zákona č. 595/2003 Z. z., rok 2025",
        url: "https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2003/595/",
      },
      {
        parameter: "Daňový bonus na dieťa do 15 rokov, mesačne",
        seeded: sk.childBonus.perChildMonthly,
        published: 100,
        source: "§33 zákona č. 595/2003 Z. z. v znení od 1. 1. 2025",
        url: "https://podpora.financnasprava.sk/272586-Da%C5%88ov%C3%BD-bonus-na-die%C5%A5a-v-roku-2025",
      },
      {
        parameter: "Percentuálne limity daňového bonusu podľa počtu detí",
        seeded: sk.childBonus.limits,
        published: [0.29, 0.36, 0.43, 0.5, 0.57, 0.64],
        source: "§33 ods. 6 zákona č. 595/2003 Z. z. v znení od 1. 1. 2025",
        url: "https://podpora.financnasprava.sk/272586-Da%C5%88ov%C3%BD-bonus-na-die%C5%A5a-v-roku-2025",
      },
      {
        parameter: "Základ dane, nad ktorým sa daňový bonus kráti",
        // 1.5 times twelve average monthly wages
        seeded: sk.childBonus.reduceFrom,
        published: 25740,
        source: "§33 ods. 8 zákona č. 595/2003 Z. z. v znení od 1. 1. 2025",
        url: "https://podpora.financnasprava.sk/272586-Da%C5%88ov%C3%BD-bonus-na-die%C5%A5a-v-roku-2025",
      },
      {
        parameter: "Odvody zamestnanca — sociálne a zdravotné poistenie",
        seeded: [sk.employeeSocialRate, sk.healthRate],
        published: [0.094, 0.04],
        source: "Sociálna poisťovňa a §12 zákona č. 580/2004 Z. z. — sadzby pre rok 2025",
        url: "https://www.socpoist.sk/socialne-poistenie/platenie-poistneho/tabulky-platenia-poistneho/tabulky-platenia-poistneho-od-1-5",
      },
      {
        parameter: "Odvody zamestnávateľa — sociálne, úrazové a zdravotné",
        seeded: [sk.employer.social, sk.employer.accident, sk.employer.health],
        published: [0.244, 0.008, 0.11],
        source: "Sociálna poisťovňa 2025; zdravotné zvýšené z 10 % na 11 % od 1. 1. 2025",
        url: "https://www.socpoist.sk/socialne-poistenie/platenie-poistneho/tabulky-platenia-poistneho/tabulky-platenia-poistneho-od-1-5",
      },
      {
        parameter: "Maximálny mesačný vymeriavací základ na sociálne poistenie",
        seeded: sk.socialCeilingMonthly,
        published: 15730,
        source: "Sociálna poisťovňa — 11-násobok priemernej mzdy, platný od 1. 1. 2025",
        url: "https://www.socpoist.sk/news/v-roku-2025-sa-zvysi-hranica-maximalneho-mesacneho-vymeriavacieho-zakladu-pre-platby-poistneho",
      },
    ],
  },
  {
    code: "LV",
    section: "selfEmployed",
    covers: ["rate", "pensionRate", "minimumBaseMonthly"],
    rows: [
      {
        parameter: "Pašnodarbinātā VSAOI likme no obligāto iemaksu objekta minimālā apmēra",
        seeded: lv.selfEmployed.rate,
        published: 0.3107,
        source: "Likums „Par valsts sociālo apdrošināšanu“ 18. p. — 2025. gada likme",
        url: "https://www.vid.gov.lv/lv/pasnodarbinata-socialas-apdrosinasanas-iemaksas",
      },
      {
        parameter: "VSAOI pensiju apdrošināšanai no ienākuma virs minimālā objekta",
        seeded: lv.selfEmployed.pensionRate,
        published: 0.1,
        source: "Likums „Par valsts sociālo apdrošināšanu“ 14. p. — 10 % pensiju apdrošināšanai",
        url: "https://www.vid.gov.lv/lv/pasnodarbinata-socialas-apdrosinasanas-iemaksas",
      },
      {
        parameter: "Obligāto iemaksu objekta minimālais apmērs mēnesī",
        seeded: lv.selfEmployed.minimumBaseMonthly,
        published: 740,
        source: "MK noteikumi par minimālo mēneša darba algu 2025. gadā",
        url: "https://www.vid.gov.lv/lv/pasnodarbinata-socialas-apdrosinasanas-iemaksas",
      },
      {
        parameter: "IIN likmes un slieksnis 2025. gadā",
        seeded: lv.brackets.map((b) => b.rate),
        published: [0.255, 0.33, 0.36],
        source: "Likums „Par iedzīvotāju ienākuma nodokli“ 15. p. — 25,5 %, 33 % un papildu 3 %",
        url: "https://www.vid.gov.lv/lv/iedzivotaju-ienakuma-nodoklis",
      },
      {
        parameter: "Ar nodokli neapliekamais minimums mēnesī",
        seeded: flatMonthlyOrNull(lv.nonTaxable),
        published: 510,
        source: "MK noteikumi Nr. 676 — fiksētais neapliekamais minimums no 2025. gada",
        url: "https://www.vid.gov.lv/lv/neapliekamais-minimums",
      },
      {
        parameter: "Atvieglojums par apgādājamo mēnesī",
        seeded: lv.dependantMonthly,
        published: 250,
        source: "Likums „Par iedzīvotāju ienākuma nodokli“ 13. p. — 3 000 EUR gadā",
        url: "https://www.vid.gov.lv/lv/iedzivotaju-ienakuma-nodoklis-atvieglojumi-un-neapliekamais-minimums",
      },
      {
        parameter: "Darba ņēmēja un darba devēja VSAOI likmes",
        seeded: [lv.employeeRate, lv.employerRate],
        published: [0.105, 0.2359],
        source: "MK noteikumi par valsts sociālās apdrošināšanas obligāto iemaksu likmi 2025. gadā",
        url: "https://www.vid.gov.lv/lv/valsts-socialas-apdrosinasanas-obligatas-iemaksas",
      },
      {
        parameter: "Obligāto iemaksu objekta maksimālais apmērs gadā",
        seeded: lv.socialCeiling,
        published: 105300,
        source: "MK noteikumi — obligāto iemaksu objekta maksimālais apmērs 2025.–2027. gadam",
        url: "https://www.vid.gov.lv/lv/valsts-socialas-apdrosinasanas-obligatas-iemaksas",
      },
      {
        parameter: "Solidaritātes nodokļa likme",
        seeded: lv.solidarityRate,
        published: 0.25,
        source: "Solidaritātes nodokļa likums 6. pants",
        url: "https://www.vid.gov.lv/lv/solidaritates-nodokla-likmes",
      },
    ],
  },
  {
    code: "LT",
    section: "selfEmployed",
    covers: [
      "expenseRate",
      "rate",
      "contributionShare",
      "socialCeiling",
      "minimumHealthBaseMonthly",
      "creditRate",
      "creditFrom",
      "creditTo",
    ],
    rows: [
      {
        parameter: "Leidžiamų atskaitymų suma — 30 procentų gautų pajamų",
        seeded: lt.selfEmployed.expenseRate,
        published: 0.3,
        source: "GPMĮ 18 str. 12 d.",
        url: "https://www.vmi.lt/evmi/pajamu-apmokestinimas-deklaravimas",
      },
      {
        parameter: "Individualios veiklos pajamų mokesčio tarifas",
        seeded: lt.selfEmployed.rate,
        published: 0.15,
        source: "GPMĮ 6 str. 1 d., 2025 m. redakcija",
        url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokestis2",
      },
      {
        parameter: "Pajamų mokesčio kredito dydis iki 20 000 Eur pelno",
        // the credit is 10 points of the 15, which is what makes the effective
        // rate 5% rather than the 15% the rate table shows
        seeded: lt.selfEmployed.creditRate,
        published: 0.1,
        source: "GPMĮ 18-2 str. 1 d.",
        url: "https://www.vmi.lt/evmi/pajamu-apmokestinimas-deklaravimas",
      },
      {
        parameter: "Riba, nuo kurios kreditas pradeda mažėti",
        seeded: lt.selfEmployed.creditFrom,
        published: 20000,
        source: "GPMĮ 18-2 str. 2 d.",
        url: "https://www.vmi.lt/evmi/pajamu-apmokestinimas-deklaravimas",
      },
      {
        parameter: "Riba, ties kuria kreditas lygus nuliui",
        // 2/300 000 for each euro over 20,000 spends ten points in exactly
        // 15,000 euros, which is where the statute's coefficient is checked
        seeded: lt.selfEmployed.creditTo,
        published: 35000,
        source: "GPMĮ 18-2 str. 2 d. — koeficientas 2/300 000",
        url: "https://www.vmi.lt/evmi/pajamu-apmokestinimas-deklaravimas",
      },
      {
        parameter: "Įmokų bazė — 90 procentų apmokestinamųjų pajamų",
        seeded: lt.selfEmployed.contributionShare,
        published: 0.9,
        source: "Valstybinio socialinio draudimo įstatymas — individualios veiklos įmokų bazė",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Metinė VSD įmokų bazės riba — 43 VDU",
        seeded: lt.selfEmployed.socialCeiling,
        published: 90681.84,
        source: "Sodra — 43 × 2 108,88 Eur VDU, 2025 m.",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Minimali mėnesinė alga, nuo kurios PSD mokama bet kokiu atveju",
        seeded: lt.selfEmployed.minimumHealthBaseMonthly,
        published: 1038,
        source:
          "LRV 2024-08-28 nutarimas Nr. 709 — «Patvirtinti 2025 metais taikomą … minimaliąją mėnesinę algą – 1038 eurus»",
        url: "https://e-seimas.lrs.lt/portal/legalAct/lt/TAD/0eccee1365fc11efad96fef38de4d94a",
      },
      {
        parameter: "Valstybinio socialinio draudimo įmoka (VSD)",
        // the same rate the employee pays, which is why it sits here once
        seeded: lt.pensionRate,
        published: 0.1252,
        source: "Sodra — 2025 m. įmokų tarifai",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Privalomojo sveikatos draudimo įmoka (PSD)",
        seeded: lt.healthRate,
        published: 0.0698,
        source: "Sveikatos draudimo įstatymas 17 str. — 6,98 proc.",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Darbuotojo VSD įmokų „lubos“ — 60 VDU",
        seeded: lt.socialCeiling,
        published: 126532.8,
        source: "VMI, GPM ir Sodros lentelė 2025 m. — «2025 m. 1 VDU – 2 108,88 Eur; 60 VDU – 126 532,80 Eur»",
        url: "https://www.vmi.lt/evmi/documents/20142/391008/Lentel%C4%97_GPM_Sodra_2025m.pdf",
      },
      {
        parameter: "Darbdavio įmokos pagal neterminuotą sutartį",
        // 1,77% yra I nelaimingų atsitikimų grupės suma: nedarbo 1,31 +
        // nelaimingų atsitikimų 0,14 + garantinis 0,16 + ilgalaikio darbo 0,16
        seeded: lt.employerRate,
        published: 0.0177,
        source: "Sodra — 2025 m. įmokų tarifai draudėjams, neterminuota darbo sutartis, I grupė",
        url: "https://sodra.lt/imoku-tarifai/imoku-tarifai-taikomi-uz-samdomus-darbuotojus",
      },
      {
        parameter: "Neapmokestinamasis pajamų dydis — didžiausias mėnesio dydis",
        seeded: lt.exemption.max,
        published: 747,
        source: "GPMĮ 20 str. 1 d., 2025 m.",
        url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokestis2",
      },
      {
        parameter: "NPD formulės koeficientai — 0,49 nuo MMA ir 0,18 nuo 642 Eur",
        seeded: [lt.exemption.taper, lt.exemption.upperTaper, lt.exemption.upperOffset],
        published: [0.49, 0.18, 642],
        source: "GPMĮ 20 str. 2–3 d., 2025 m. redakcija",
        url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokestis2",
      },
    ],
  },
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
      {
        parameter: "Tipo empresarial 2025, sin la tarifa de accidentes de trabajo",
        // 23.60 comunes + 5.50 desempleo + 0.60 formación + 0.20 FOGASA +
        // 0.67 MEI. AT/EP se cotiza por la tarifa de la disposición adicional
        // cuarta de la Ley 42/2006 y no tiene un tipo nacional, de modo que la
        // cifra publicada aquí lo excluye en vez de estimarlo
        seeded: es.employerRate,
        published: 0.3057,
        source: "Orden PJC/178/2025, art. 9 — cuotas a cargo de la empresa",
        url: "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-3780",
      },
    ],
  },
  {
    code: "IT",
    section: "selfEmployed",
    covers: ["socialRate", "contributionCeiling"],
    rows: [
      {
        parameter: "Aliquota gestione separata 2025, professionista senza altra copertura",
        seeded: it25.selfEmployed.socialRate,
        published: 0.2607,
        source: "INPS, circolare 27/2025 — 25% IVS, 0,72% di aliquote aggiuntive e 0,35% di ISCRO",
        url: "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2025.01.gestione-separata-le-aliquote-contributive-per-il-2025.html",
      },
      {
        parameter: "Massimale annuo di reddito 2025",
        seeded: it25.selfEmployed.contributionCeiling,
        published: 120607,
        source: "INPS, circolare 27/2025 — massimale 2025, con minimale di 18.555 €",
        url: "https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2025.01.gestione-separata-le-aliquote-contributive-per-il-2025.html",
      },
      {
        parameter: "Scaglioni IRPEF 2025 e aliquote",
        seeded: [...it25.brackets.map((b) => b.upTo), ...it25.brackets.map((b) => b.rate)],
        published: [28000, 50000, null, 0.23, 0.35, 0.43],
        source: "art. 11 TUIR, come sostituito dall'art. 1, comma 2, della l. 207/2024",
        url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2024-12-30;207",
      },
      {
        parameter: "Detrazione per lavoro dipendente 2025 — i tre scaglioni dell'art. 13",
        // 1.955 € fino a 15.000; poi 1.910 aumentati di 1.190 × (28.000 − R) /
        // 13.000; poi 1.910 × (50.000 − R) / 22.000, che si annulla a 50.000
        seeded: [
          it25.employmentCredit[0].fixed,
          it25.employmentCredit[1].fixed,
          it25.employmentCredit[1].extra ?? null,
          it25.employmentCredit[1].from ?? null,
          it25.employmentCredit[1].over ?? null,
          it25.employmentCredit[2].extra ?? null,
          it25.employmentCredit[2].from ?? null,
          it25.employmentCredit[2].over ?? null,
        ],
        published: [1955, 1910, 1190, 28000, 13000, 1910, 50000, 22000],
        source:
          "art. 13, comma 1, TUIR — 1.880 € portati a 1.955 € dall'art. 1, comma 3, della l. 207/2024",
        url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2024-12-30;207",
      },
      {
        parameter: "Ulteriore detrazione 2025 — importo, soglia e tratto di riduzione",
        seeded: [
          it25.furtherCredit.amount,
          it25.furtherCredit.from,
          it25.furtherCredit.taperFrom,
          it25.furtherCredit.taperTo,
        ],
        published: [1000, 20000, 32000, 40000],
        source:
          "art. 1, comma 6, della l. 207/2024 — 1.000 € oltre 20.000 € e fino a 32.000 €, poi 1.000 × (40.000 − reddito) / 8.000",
        url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2024-12-30;207",
      },
      {
        parameter: "Nessun esonero sulla quota IVS del lavoratore nel 2025",
        // la l. 207/2024 non ha prorogato l'esonero del 2024: al suo posto la
        // somma sotto i 20.000 € e l'ulteriore detrazione sopra, entrambe
        // attraverso la dichiarazione e non la busta paga
        seeded: it25.contributionRelief?.bands[0].points ?? null,
        published: null,
        source: "l. 207/2024, art. 1, commi 4-6 — misura sostitutiva, nessuna proroga dell'esonero",
        url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2024-12-30;207",
      },
      {
        parameter: "Aliquota IVS a carico del lavoratore dipendente, 2025",
        // l'aliquota del FPLD non si rinnova ogni anno: si legge dove l'INPS
        // la scrive per esteso, e nessuna norma del 2025 l'ha toccata — la
        // l. 207/2024 ha soppresso l'esonero, non la quota su cui si applicava
        seeded: it25.employeeSocialRate,
        published: 0.0919,
        source:
          "INPS, circolare 82/2022 — IVS del FPLD al 33%, «di cui il 23,81% a carico del datore di lavoro e il 9,19% a carico del lavoratore»",
        url: "https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2022.07.circolare-numero-82-del-14-07-2022_13885.html",
      },
      {
        parameter: "Addizionale regionale 2025 — Lombardia",
        seeded: itScale(it25, "LOM"),
        published: [15000, 28000, 50000, null, 0.0123, 0.0158, 0.0172, 0.0173],
        source: "Dipartimento delle Finanze, anno d'imposta 2025 — art. 72, comma 1, l.r. 10/2003",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/addregirpef.php?reg=10&anno=2025",
      },
      {
        parameter: "Addizionale regionale 2025 — Lazio, con la maggiorazione disapplicata",
        // la tabella porta il 3,33% da 15.000 in su, ma la maggiorazione
        // dell'1,60% non si applica fino a 28.000 €, dove resta l'1,73% su tutto
        seeded: [
          ...itScale(it25, "LAZ"),
          itRegion(it25, "LAZ").flatBelow?.upTo ?? null,
          itRegion(it25, "LAZ").flatBelow?.rate ?? null,
        ],
        published: [15000, 28000, 50000, null, 0.0173, 0.0333, 0.0333, 0.0333, 28000, 0.0173],
        source:
          "Dipartimento delle Finanze, anno d'imposta 2025 — art. 2, comma 2, l.r. Lazio 22/2024",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/addregirpef.php?reg=08&anno=2025",
      },
      {
        parameter: "Addizionale regionale 2025 — Campania",
        seeded: itScale(it25, "CAM"),
        published: [15000, 28000, 50000, null, 0.0173, 0.0296, 0.032, 0.0333],
        source: "Dipartimento delle Finanze, anno d'imposta 2025 — l.r. Campania 7/2022",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/addregirpef.php?reg=05&anno=2025",
      },
      {
        parameter: "Addizionale comunale 2025 — Roma, Milano e Napoli, con le soglie di esenzione",
        seeded: [
          itRegion(it25, "LAZ").municipalRate,
          itRegion(it25, "LAZ").municipalExemptBelow ?? null,
          itRegion(it25, "LOM").municipalRate,
          itRegion(it25, "LOM").municipalExemptBelow ?? null,
          itRegion(it25, "CAM").municipalRate,
          itRegion(it25, "CAM").municipalExemptBelow ?? null,
        ],
        published: [0.009, 14000, 0.008, 23000, 0.01, 12000],
        source:
          "Dipartimento delle Finanze, elenco annuale delle aliquote dell'addizionale comunale, anno d'imposta 2025",
        url: "https://www.finanze.gov.it/it/fiscalita/fiscalita-regionale-e-locale/Addizionale-comunale-allIRPEF/aliquote-applicabili/elenco-aliquote-2025/",
      },
      // Le due righe che seguono non trascrivono una cifra pubblicata: nessuno
      // pubblica una media italiana, e questa è calcolata sulle tabelle che
      // sono pubblicate. La fonte dice l'aritmetica e il link porta all'insieme
      // su cui è fatta, che è quanto serve a un lettore per rifarla.
      {
        parameter: "Media nazionale 2025 dell'addizionale regionale, fascia per fascia",
        // 1,3962, 1,7162, 2,1405 e 2,2881 % sulle 21 tabelle regionali,
        // arrotondate ai due decimali in cui l'Italia pubblica le aliquote
        seeded: itScale(it25, "AVG"),
        published: [15000, 28000, 50000, null, 0.014, 0.0172, 0.0214, 0.0229],
        source:
          "media aritmetica, fascia per fascia, delle 21 tabelle regionali per il 2025 raggiungibili da questa pagina",
        url: "https://www1.finanze.gov.it/finanze2/dipartimentopolitichefiscali/fiscalitalocale/addregirpef/sceltaregione.htm",
      },
      {
        parameter: "Media nazionale 2025 dell'addizionale comunale",
        seeded: itRegion(it25, "AVG").municipalRate,
        published: 0.0059,
        source:
          "media aritmetica delle 6.725 aliquote uniche dell'elenco annuale 2025, esclusi i 1.171 comuni che pubblicano una scala",
        url: "https://www.finanze.gov.it/it/fiscalita/fiscalita-regionale-e-locale/Addizionale-comunale-allIRPEF/aliquote-applicabili/elenco-aliquote-2025/",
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
        parameter: "Employer PRSI threshold 2025, the figure in force for the first nine months",
        // €496 from January to September and €527 after it; a weekly threshold
        // between two published figures is a rule nobody applies, so the year
        // carries the earlier one rather than a blend
        seeded: ie.employerPrsi.weeklyThreshold,
        published: 496,
        source: "PRSI advance notice of 2025 changes — higher employer rate above €496, €527 from 1 October",
        url: "https://www.gov.ie/en/department-of-social-protection/publications/prsi-class-a-rates/",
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
        source:
          "FOD Financiën — «1 kind ten laste Maximum 550 euro», bedragen «van toepassing op de inkomsten van 2025 en 2026 vanwege de bevriezing van de indexering»",
        url: "https://fin.belgium.be/nl/particulieren/belastingaangifte/persoonlijke-situatie/personen-ten-laste/kinderen",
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
        source:
          "НАП, свободни професии — «Нормативно признатите разходи са 25%, за доходи от упражняване на свободна професия» (чл. 29, ал. 1, т. 3 ЗДДФЛ)",
        url: "https://nra.bg/wps/portal/nra/taxes/godishen-danak-varhu-dohdite/svobodni-profesii",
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
        source:
          "НАП, свободни професии — «Размерът на данъка върху общата годишна данъчна основа е 10%» (чл. 48, ал. 1 ЗДДФЛ)",
        url: "https://nra.bg/wps/portal/nra/taxes/godishen-danak-varhu-dohdite/svobodni-profesii",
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
        source:
          "ZUS — składka zdrowotna ryczałtowca w 2025 r.: 461,66 zł, 769,43 zł i 1.384,97 zł, po 9% od 60%, 100% i 180% kwoty 8.549,18 zł",
        url: "https://www.zus.pl/-/informacja-w-sprawie-podstawy-wymiaru-sk%C5%82adki-oraz-kwoty-sk%C5%82adki-na-ubezpieczenie-zdrowotne-w-2025-r.-dla-niekt%C3%B3rych-grup-ubezpieczonych",
      },
      {
        parameter: "Progi przychodu dla składki zdrowotnej",
        seeded: ryczalt.healthTiers.map((t) => t.upToRevenue),
        published: [60000, 300000, null],
        source:
          "art. 81 ust. 2e ustawy o świadczeniach opieki zdrowotnej, tekst jednolity Dz.U. 2024 poz. 146",
        url: "https://dziennikustaw.gov.pl/D2024000014601.pdf",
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
        // contributions do not depend on which income tax was chosen —
        // twelve months of 1,773.96 zł, 34.09% of the 5,203.80 zł base
        seeded: ryczalt.zusAnnual,
        published: 21287.52,
        source: "ZUS — podstawa 5 203,80 zł miesięcznie w 2025 r. (60% prognozowanego wynagrodzenia)",
        url: "https://www.zus.pl/-/nowe-wysoko%C5%9Bci-sk%C5%82adek-na-ubezpieczenia-spo%C5%82eczne-w-2025-r.",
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
        source: "ZUS — podstawa 5 203,80 zł miesięcznie w 2025 r. (60% prognozowanego wynagrodzenia)",
        url: "https://www.zus.pl/-/nowe-wysoko%C5%9Bci-sk%C5%82adek-na-ubezpieczenia-spo%C5%82eczne-w-2025-r.",
      },
      {
        parameter: "Stawka składki zdrowotnej na podatku liniowym",
        seeded: pl.linear.healthRate,
        published: 0.049,
        source:
          "art. 79a ust. 1 ustawy o świadczeniach opieki zdrowotnej, tekst jednolity Dz.U. 2024 poz. 146",
        url: "https://dziennikustaw.gov.pl/D2024000014601.pdf",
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
  {
    code: "GB",
    section: "selfEmployed",
    covers: ["lowerLimit", "upperLimit", "mainRate", "upperRate"],
    rows: [
      {
        parameter: "Class 4 lower and upper profits limits",
        seeded: [gb.selfEmployed.lowerLimit, gb.selfEmployed.upperLimit],
        published: [12570, 50270],
        source: "HMRC — Rates and allowances: National Insurance contributions, 2025 to 2026",
        url: "https://www.gov.uk/self-employed-national-insurance-rates",
      },
      {
        parameter: "Class 4 main and additional rates",
        seeded: [gb.selfEmployed.mainRate, gb.selfEmployed.upperRate],
        published: [0.06, 0.02],
        source: "HMRC — Rates and allowances: National Insurance contributions, 2025 to 2026",
        url: "https://www.gov.uk/self-employed-national-insurance-rates",
      },
      {
        parameter: "Personal allowance and the withdrawal limit",
        seeded: [gb.personalAllowance, gb.taperFrom],
        published: [12570, 100000],
        source: "ITA 2007 s.35 as amended; allowance frozen at £12,570 to 2027/28",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past",
      },
      {
        parameter: "rUK rate limits — basic and higher",
        seeded: gb.regions[0].brackets.map((b) => b.upTo),
        published: [37700, 125140, null],
        source: "ITA 2007 s.10; limits frozen at £37,700 and £125,140 for 2025/26",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past",
      },
      {
        parameter: "rUK rates — basic, higher, additional",
        seeded: gb.regions[0].brackets.map((b) => b.rate),
        published: [0.2, 0.4, 0.45],
        source: "ITA 2007 s.6(2)",
        url: "https://www.gov.uk/income-tax-rates",
      },
      {
        parameter: "Scottish rate limits 2025/26, in taxable income",
        seeded: gb.regions[1].brackets.map((b) => b.upTo),
        published: [2827, 14921, 31092, 62430, 112570, null],
        source: "Scottish Rate Resolution for 2025/26 — starter and basic bands up 3.5%, the rest frozen",
        url: "https://www.gov.scot/publications/scottish-income-tax-rates-and-bands/",
      },
      {
        parameter: "Scottish rates — starter to top",
        seeded: gb.regions[1].brackets.map((b) => b.rate),
        published: [0.19, 0.2, 0.21, 0.42, 0.45, 0.48],
        source: "Scottish Rate Resolution for 2025/26",
        url: "https://www.gov.scot/publications/scottish-income-tax-rates-and-bands/",
      },
      {
        parameter: "Class 1 primary threshold, upper earnings limit and rates",
        seeded: [
          gb.nationalInsurance.lowerLimit,
          gb.nationalInsurance.upperLimit,
          gb.nationalInsurance.mainRate,
          gb.nationalInsurance.upperRate,
        ],
        published: [12570, 50270, 0.08, 0.02],
        source: "HMRC — Rates and allowances: National Insurance contributions, 2025 to 2026",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions",
      },
      {
        parameter: "Class 1 secondary threshold and employer rate",
        // £96 a week; the annual figure the legislation names is £5,000
        seeded: [gb.employer.threshold, gb.employer.rate],
        published: [5000, 0.15],
        source: "National Insurance Contributions (Secondary Class 1 Contributions) Act 2025",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions",
      },
    ],
  },
  {
    code: "NO",
    section: "selfEmployed",
    covers: ["contributionRate"],
    rows: [
      {
        parameter: "Trygdeavgift på næringsinntekt",
        seeded: no.selfEmployed.contributionRate,
        published: 0.109,
        source: "Stortingets vedtak om avgifter til folketrygden 2025 §8",
        url: "https://www.skatteetaten.no/en/rates/national-insurance-contributions/",
      },
      {
        parameter: "Skatt på alminnelig inntekt og personfradrag",
        seeded: [no.generalRate, no.personalAllowance],
        published: [0.22, 108550],
        source: "Stortingets skattevedtak 2025 §3-2 og §6-3",
        url: "https://www.skatteetaten.no/en/rates/personal-allowance/",
      },
      {
        parameter: "Minstefradrag — sats og øvre grense",
        seeded: [no.standardDeduction.rate, no.standardDeduction.max],
        published: [0.46, 92000],
        source: "skatteloven §6-32; øvre grense i skattevedtaket 2025 §6-1",
        url: "https://www.skatteetaten.no/en/rates/minimum-standard-deduction/",
      },
      {
        parameter: "Trinnskatt — innslagspunkter",
        seeded: no.bracketTax.map((b) => b.upTo),
        published: [217400, 306050, 697150, 942400, 1410750, null],
        source: "Stortingets skattevedtak 2025 §3-1",
        url: "https://www.skatteetaten.no/en/rates/bracket-tax/",
      },
      {
        parameter: "Trinnskatt — satser",
        seeded: no.bracketTax.map((b) => b.rate),
        published: [0, 0.017, 0.04, 0.137, 0.167, 0.177],
        source: "Stortingets skattevedtak 2025 §3-1",
        url: "https://www.skatteetaten.no/en/rates/bracket-tax/",
      },
      {
        parameter: "Trygdeavgift på lønn, nedre grense og opptrappingssats",
        seeded: [
          no.nationalInsurance.employeeRate,
          no.nationalInsurance.threshold,
          no.nationalInsurance.levellingRate,
        ],
        published: [0.077, 99650, 0.25],
        source: "Stortingets vedtak om avgifter til folketrygden 2025 §§6-8",
        url: "https://www.skatteetaten.no/en/rates/national-insurance-contributions/",
      },
      {
        parameter: "Arbeidsgiveravgift, sone 1",
        seeded: no.employerRate,
        published: 0.141,
        source: "Stortingets vedtak om avgifter til folketrygden 2025 §1",
        url: "https://www.skatteetaten.no/en/rates/employers-national-insurance-contributions/",
      },
    ],
  },
  {
    code: "CH",
    section: "selfEmployed",
    covers: ["scale", "minimumIncome", "minimumContribution"],
    rows: [
      {
        parameter: "AHV/IV/EO for the self-employed: the full rate and the profit it starts at",
        seeded: [
          ch.selfEmployed.scale[ch.selfEmployed.scale.length - 1].rate,
          ch.selfEmployed.scale[ch.selfEmployed.scale.length - 1].from,
        ],
        published: [0.1, 60500],
        source: "Merkblatt 2.02, Beiträge der Selbstständigerwerbenden, Stand 1. Januar 2025",
        url: "https://www.ahv-iv.ch/p/2.02.d",
      },
      {
        parameter: "The declining scale, from its lowest step to its last",
        seeded: ch.selfEmployed.scale.map((s) => s.rate),
        published: [
          0.05371, 0.05494, 0.05617, 0.05741, 0.05864, 0.05987, 0.06235, 0.06481, 0.06728,
          0.06976, 0.07222, 0.07469, 0.0784, 0.08209, 0.0858, 0.08951, 0.09321, 0.1,
        ],
        source: "Merkblatt 2.02, sinkende Beitragsskala, Stand 1. Januar 2025",
        url: "https://www.ahv-iv.ch/p/2.02.d",
      },
      {
        parameter: "The incomes that scale steps at",
        seeded: ch.selfEmployed.scale.map((s) => s.from),
        published: [
          10100, 17600, 23000, 25500, 28000, 30500, 33000, 35500, 38000, 40500, 43000, 45500,
          48000, 50500, 53000, 55500, 58000, 60500,
        ],
        source: "Merkblatt 2.02, sinkende Beitragsskala, Stand 1. Januar 2025",
        url: "https://www.ahv-iv.ch/p/2.02.d",
      },
      {
        parameter: "Minimum contribution, and the profit below which it is charged",
        seeded: [ch.selfEmployed.minimumContribution, ch.selfEmployed.minimumIncome],
        published: [530, 10100],
        source: "Merkblatt 2.02 — Mindestbeitrag CHF 530 unter CHF 10 100",
        url: "https://www.ahv-iv.ch/p/2.02.d",
      },
      {
        parameter: "Employee contributions: AHV/IV/EO, ALV and the ALV ceiling",
        seeded: [ch.social.ahvRate, ch.social.alvRate, ch.social.alvCeiling],
        published: [0.053, 0.011, 148200],
        source: "Merkblatt 2.08, Beiträge an die Arbeitslosenversicherung, Stand 1. Januar 2025",
        url: "https://www.ahv-iv.ch/p/2.08.d",
      },
      {
        parameter: "Federal tariff 2025, basic rate: the incomes the statute anchors on",
        seeded: ch.federal.single.map((s) => s.from),
        published: [15200, 33200, 43500, 58000, 76100, 82000, 108800, 141500, 184900, 793400],
        source: "Art. 36 Abs. 1 DBG, as adjusted by the EFD ordinance for tax year 2025",
        url: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
      },
      {
        parameter: "Federal tariff 2025, basic rate: the tax at each anchor",
        seeded: ch.federal.single.map((s) => s.tax),
        published: [0, 138.6, 229.2, 612, 1149.55, 1500, 3268.8, 6146.4, 10920.4, 91241],
        source: "Art. 36 Abs. 1 DBG, as adjusted by the EFD ordinance for tax year 2025",
        url: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
      },
      {
        parameter: "Federal tariff 2025, basic rate: what each further CHF 100 costs",
        seeded: ch.federal.single.map((s) => s.per100),
        published: [0.77, 0.88, 2.64, 2.97, 5.94, 6.6, 8.8, 11, 13.2, 11.5],
        source: "Art. 36 Abs. 1 DBG, as adjusted by the EFD ordinance for tax year 2025",
        url: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
      },
      {
        parameter: "Federal tariff 2025, married rate: the incomes it anchors on",
        seeded: ch.federal.married.map((s) => s.from),
        published: [
          29700, 53400, 61300, 79100, 94900, 108600, 120500, 130500, 138300, 144200, 148200,
          150300, 152300, 940900,
        ],
        source: "Art. 36 Abs. 2 DBG, as adjusted by the EFD ordinance for tax year 2025",
        url: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
      },
      {
        parameter: "Federal tariff 2025, married rate: the tax at each anchor",
        seeded: ch.federal.married.map((s) => s.tax),
        published: [
          0, 237, 395, 929, 1561, 2246, 2960, 3660, 4284, 4815, 5215, 5446, 5686, 108203.5,
        ],
        source: "Art. 36 Abs. 2 DBG, as adjusted by the EFD ordinance for tax year 2025",
        url: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
      },
      {
        parameter: "Federal tariff 2025, married rate: what each further CHF 100 costs",
        seeded: ch.federal.married.map((s) => s.per100),
        published: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 11.5],
        source: "Art. 36 Abs. 2 DBG, as adjusted by the EFD ordinance for tax year 2025",
        url: "https://www.estv.admin.ch/de/steuertarife-zur-direkten-bundessteuer",
      },
      {
        parameter: "Federal deductions: per child, for a married couple, and off the tax itself",
        seeded: [
          ch.federal.childDeduction,
          ch.federal.marriedDeduction,
          ch.federal.childTaxRelief,
        ],
        published: [6800, 2800, 263],
        source:
          "ESTV Rundschreiben 2-210-D-2024-d, Ausgleich der kalten Progression für das Steuerjahr 2025",
        url: "https://www.estv2.admin.ch/dvs/rundschreiben/dbst-rs-2-210-d-2024-de.pdf",
      },
      {
        parameter: "The general deductions: insurance premiums, and the lump sum for other professional costs",
        seeded: [
          ch.deductions.insurance.single,
          ch.deductions.insurance.married,
          ch.deductions.insurance.perChild,
          ch.deductions.professional.rate,
          ch.deductions.professional.min,
          ch.deductions.professional.max,
        ],
        published: [1800, 3700, 700, 0.03, 2000, 4000],
        source:
          "ESTV Rundschreiben 2-210-D-2024-d (Versicherungsabzug) + Ziff. I/3 VPBU ZH, 3% of the salary between CHF 2,000 and CHF 4,000",
        url: "https://www.estv2.admin.ch/dvs/rundschreiben/dbst-rs-2-210-d-2024-de.pdf",
      },
      {
        parameter: "Zurich: the bands of the basic rate, cumulated",
        seeded: tariffs(ch, "ZH").single.map((b) => b.upTo),
        published: [
          6900, 11800, 16600, 24500, 34100, 45100, 58000, 75400, 109000, 142200, 194900, 263300,
          null,
        ],
        source:
          "§ 35 Abs. 1 StG ZH, as indexed on 1 January 2024 and unchanged for 2025 (RRB 2025-0833, column «teuerungsausgeglichen»)",
        url: "https://www.estv2.admin.ch/stp/kb/zh-de.pdf",
      },
      {
        parameter: "Zurich: the rates those bands carry",
        seeded: tariffs(ch, "ZH").single.map((b) => b.rate),
        published: [0, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13],
        source: "§ 35 Abs. 1 StG ZH — the rates the indexation leaves alone",
        url: "https://www.estv2.admin.ch/stp/kb/zh-de.pdf",
      },
      {
        parameter: "Zurich: the bands of the married rate, cumulated",
        seeded: tariffs(ch, "ZH").married.map((b) => b.upTo),
        published: [
          13900, 20200, 28200, 37900, 49000, 63300, 95100, 127000, 174900, 232100, 294200, 365800,
          null,
        ],
        source:
          "§ 35 Abs. 2 StG ZH, as indexed on 1 January 2024 (RRB 2025-0833, column «teuerungsausgeglichen»)",
        url: "https://www.estv2.admin.ch/stp/kb/zh-de.pdf",
      },
      {
        parameter: "Zurich: the social deductions it does not have",
        seeded: [cantonOf(ch, "ZH").deductions.personal, cantonOf(ch, "ZH").deductions.personalWithFamily],
        published: [0, 0],
        source: "§ 34 StG ZH knows a child deduction and a support deduction, and no personal one",
        url: "https://www.estv2.admin.ch/stp/kb/zh-de.pdf",
      },
      {
        parameter: "Zurich: the multipliers and the child deduction",
        seeded: [cantonOf(ch, "ZH").canton.rate, cantonOf(ch, "ZH").commune.rate, cantonOf(ch, "ZH").deductions.child],
        published: [0.98, 1.19, 9300],
        source:
          "KRB 5931 (Steuerfuss 98% für 2024 und 2025), Budget 2025 der Stadt Zürich (119%), § 34 Abs. 1 lit. a StG ZH",
        url: "https://www.zh.ch/bin/zhweb/publish/regierungsratsbeschluss-unterlagen./2023/1020/5931_Steuerfuss_2024_2025.pdf",
      },
      {
        parameter: "Zug: the bands of the basic rate, cumulated",
        seeded: tariffs(ch, "ZG").single.map((b) => b.upTo),
        published: [
          1100, 3300, 6100, 10100, 15300, 21100, 26900, 34900, 46400, 59700, 74700, 94800, 120100,
          149900, null,
        ],
        source: "§ 35 Abs. 1 StG ZG — Grundtarif gültig Steuerperiode 2025",
        url: "https://cdn.zg.ch/dam/jcr:96c7eef4-eb2f-4f8a-a4c4-dad209249598/Grundtarif%202001%20bis%202026.pdf",
      },
      {
        parameter: "Zug: the rates those bands carry, falling back at the top",
        seeded: tariffs(ch, "ZG").single.map((b) => b.rate),
        published: [
          0.005, 0.01, 0.02, 0.03, 0.0325, 0.035, 0.04, 0.045, 0.055, 0.055, 0.065, 0.08, 0.1,
          0.09, 0.08,
        ],
        source: "§ 35 Abs. 1 StG ZG — Grundtarif gültig Steuerperiode 2025",
        url: "https://cdn.zg.ch/dam/jcr:96c7eef4-eb2f-4f8a-a4c4-dad209249598/Grundtarif%202001%20bis%202026.pdf",
      },
      {
        parameter: "Zug: the bands of the Mehrpersonentarif, cumulated",
        seeded: tariffs(ch, "ZG").married.map((b) => b.upTo),
        published: [
          2200, 6600, 12200, 20200, 30600, 42200, 53800, 69800, 92800, 119400, 149400, 189600,
          240200, 299800, null,
        ],
        source: "§ 35 Abs. 2 StG ZG — Mehrpersonentarif gültig Steuerperiode 2025",
        url: "https://cdn.zg.ch/dam/jcr:88fe7bb7-e1c0-4cf5-bf67-b2ccc633caae/Mehrpersonentarif%202001%20bis%202026.pdf",
      },
      {
        parameter: "Zug: the multipliers and the social deductions",
        seeded: [
          cantonOf(ch, "ZG").canton.rate,
          cantonOf(ch, "ZG").commune.rate,
          cantonOf(ch, "ZG").deductions.personal,
          cantonOf(ch, "ZG").deductions.personalWithFamily,
          cantonOf(ch, "ZG").deductions.child,
        ],
        published: [0.82, 0.5211, 12000, 24000, 12600],
        source:
          "§ 2 Abs. 2 StG ZG (82%), Steuerfüsse der Gemeinden 2022–2025 (Zug 52.11%), Sozialabzüge Kantonssteuern 2025",
        url: "https://zg.ch/dam/jcr:a881ee10-cd3e-4194-ac51-b418aea50329/Steuerfuesse%202025.pdf",
      },
      {
        parameter: "Geneva: the tranches of the 2025 barème",
        seeded: bareme(ch, "GE").brackets.map((b) => b.upTo),
        published: [
          18649, 22469, 24716, 26962, 29210, 34827, 39320, 43815, 48309, 77518, 126950, 170764,
          193234, 276369, 294345, 414554, 649355, null,
        ],
        source: "AFC-GE, Barèmes 2025 pour les impôts sur le revenu et la fortune (indice 109.7)",
        url: "https://www.ge.ch/document/baremes-icc-impots-revenu-fortune-avec-exemples-calcul-2025",
      },
      {
        parameter: "Geneva: the rates those tranches carry",
        seeded: bareme(ch, "GE").brackets.map((b) => b.rate),
        published: [
          0, 0.073, 0.082, 0.091, 0.1, 0.109, 0.113, 0.123, 0.128, 0.132, 0.142, 0.15, 0.156,
          0.158, 0.16, 0.168, 0.176, 0.18,
        ],
        source: "AFC-GE, Barèmes 2025 — after the rate cut voted on 24 November 2024",
        url: "https://www.ge.ch/document/baremes-icc-impots-revenu-fortune-avec-exemples-calcul-2025",
      },
      {
        parameter: "Geneva: cantonal centimes, the 12% reduction, the home-care centime and the communal centimes",
        seeded: [
          cantonOf(ch, "GE").canton.rate,
          cantonOf(ch, "GE").canton.reduction,
          cantonOf(ch, "GE").canton.surcharge,
          cantonOf(ch, "GE").commune.rate,
        ],
        published: [1.475, 0.12, 0.01, 0.4549],
        source:
          "AFC-GE, Barèmes 2025 (nota bene) + Centimes additionnels communaux et part privilégiée 2020–2025, Genève 45.49",
        url: "https://www.ge.ch/document/centimes-additionnels-communaux-part-privilegiee",
      },
      {
        parameter: "Geneva: the share of income its rate is read at, and the deductions it lacks",
        seeded: [
          bareme(ch, "GE").splitRate,
          cantonOf(ch, "GE").deductions.personal,
          cantonOf(ch, "GE").deductions.personalWithFamily,
        ],
        published: [0.5, 0, 0],
        source:
          "art. 41 al. 2 LIPP — the rate is that of 50% of the income; art. 39 knows only the charge de famille",
        url: "https://silgeneve.ch/legis/data/rsg_d3_08.htm",
      },
      {
        parameter: "Geneva: the deduction for each charge de famille",
        seeded: cantonOf(ch, "GE").deductions.child,
        published: 13660,
        source: "AFC-GE, Guide déclaration 2025 personnes physiques — charge de famille",
        url: "https://www.ge.ch/document/baremes-icc-impots-revenu-fortune-avec-exemples-calcul-2025",
      },
    ],
  },
  {
    code: "IS",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["contributionRate"],
    rows: [
      {
        parameter: "Reiknað endurgjald: lífeyrir og tryggingagjald sjálfstætt starfandi, óbreytt",
        seeded: is24.selfEmployed.contributionRate,
        published: 0.2185,
        source: "Lög nr. 129/1997 (11,5% mótframlag og 4% iðgjald) og tryggingagjald 6,35%",
        url: "https://www.skatturinn.is/atvinnurekstur/stadgreidsla/tryggingagjald/",
      },
      {
        parameter: "Skattþrep 2024, ársmörk",
        seeded: is24.stateBands.map((b) => b.upTo),
        published: [5353632, 15030012, null],
        source:
          "Skatturinn — skattþrep í staðgreiðslu 2024: 446.136 kr. og 1.252.501 kr. á mánuði",
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2024/",
      },
      {
        parameter: "Tekjuskattshlutföll ríkisins 2024, óbreytt frá 2025",
        seeded: is24.stateBands.map((b) => b.rate),
        published: [0.1655, 0.2305, 0.3135],
        source:
          "Skatturinn — 31,48%, 37,98% og 46,28% að meðtöldu 14,93% útsvari, sem gefur ríkishlutann",
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2024/",
      },
      {
        parameter: "Persónuafsláttur 2024",
        seeded: is24.personalCredit,
        published: 779112,
        source: "Skatturinn — persónuafsláttur 64.926 kr. á mánuði, 779.112 kr. á ári",
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/personuafslattur/",
      },
      {
        parameter: "Vegið meðaltal útsvars 2024",
        seeded: is24.regions[0].municipalRate,
        published: 0.1493,
        source:
          "Skatturinn — 14,93%, sem gefur birtu staðgreiðsluhlutföllin 31,48%, 37,98% og 46,28%",
        url: "https://www.skatturinn.is/einstaklingar/stadgreidsla/skattthrep/2024/",
      },
    ],
  },
  {
    code: "PL",
    taxYear: 2024,
    section: "linear",
    covers: ["rate", "zusAnnual", "healthRate", "healthDeductibleLimit"],
    rows: [
      {
        parameter: "Stawka podatku liniowego, niezmieniona",
        seeded: pl24.linear.rate,
        published: 0.19,
        source: "Ustawa o PIT art. 30c ust. 1",
        url: "https://www.podatki.gov.pl/pit/",
      },
      {
        parameter: "Stawka składki zdrowotnej na liniowym, niezmieniona",
        seeded: pl24.linear.healthRate,
        published: 0.049,
        source:
          "art. 79a ust. 1 ustawy o świadczeniach opieki zdrowotnej, tekst jednolity Dz.U. 2024 poz. 146 — 4,9% w obu latach",
        url: "https://dziennikustaw.gov.pl/D2024000014601.pdf",
      },
      {
        parameter: "Roczne składki ZUS przedsiębiorcy w 2024 r.",
        // 12 × 1 600,32 zł, czyli 34,09% podstawy 4 694,40 zł
        seeded: pl24.linear.zusAnnual,
        published: 19203.84,
        source: "ZUS — podstawa 4 694,40 zł miesięcznie w 2024 r. (60% prognozowanego wynagrodzenia)",
        url: "https://www.zus.pl/-/nowe-wysoko%C5%9Bci-sk%C5%82adek-na-ubezpieczenia-spo%C5%82eczne-w-2024-r.",
      },
      {
        parameter: "Limit odliczenia składki zdrowotnej na podatku liniowym, 2024",
        seeded: pl24.linear.healthDeductibleLimit,
        published: 11600,
        source: "Obwieszczenie Ministra Finansów — limit 11 600 zł na 2024 r., 12 900 zł na 2025",
        url: "https://www.podatki.gov.pl/pit/",
      },
      {
        parameter: "Roczna podstawa wymiaru składek emerytalnych i rentowych, 2024",
        seeded: pl24.employee.zusPensionDisabilityCeiling,
        published: 234720,
        source: "ZUS — trzydziestokrotność prognozowanego wynagrodzenia 7 824 zł na 2024 r.",
        url: "https://www.zus.pl/-/nowe-wysoko%C5%9Bci-sk%C5%82adek-na-ubezpieczenia-spo%C5%82eczne-w-2024-r.",
      },
    ],
  },
  {
    code: "PL",
    regime: "ryczalt",
    taxYear: 2024,
    covers: ["rate", "zusAnnual", "healthDeductibleShare", "healthTiers"],
    rows: [
      {
        parameter: "Stawka ryczałtu dla usług IT i połowa składki zdrowotnej do odliczenia",
        seeded: [plRyczalt24.rate, plRyczalt24.healthDeductibleShare],
        published: [0.12, 0.5],
        source: "Ustawa o ryczałcie art. 12 ust. 1 pkt 2b lit. b i art. 11 ust. 1a",
        url: "https://www.podatki.gov.pl/pit/ryczalt-ewidencjonowany/",
      },
      {
        parameter: "Miesięczna składka zdrowotna w trzech progach przychodu, 2024",
        seeded: plRyczalt24.healthTiers.map((t) => t.monthly),
        published: [419.46, 699.11, 1258.39],
        source:
          "ZUS — składka zdrowotna ryczałtowca w 2024 r.: 419,46 zł, 699,11 zł i 1.258,39 zł, po 9% od 60%, 100% i 180% kwoty 7.767,85 zł",
        url: "https://www.zus.pl/-/informacja-w-sprawie-podstawy-wymiaru-sk%C5%82adki-oraz-kwoty-sk%C5%82adki-na-ubezpieczenie-zdrowotne-w-2024-r.-dla-niekt%C3%B3rych-grup-ubezpieczonych",
      },
      {
        parameter: "Progi przychodu, niezmienione",
        seeded: plRyczalt24.healthTiers.map((t) => t.upToRevenue),
        published: [60000, 300000, null],
        source: "Ustawa o świadczeniach zdrowotnych art. 81 ust. 2e",
        url: "https://www.podatki.gov.pl/pit/ryczalt-ewidencjonowany/",
      },
      {
        parameter: "Roczne składki ZUS, te same co na liniowym",
        seeded: plRyczalt24.zusAnnual,
        published: 19203.84,
        source: "ZUS — podstawa 4 694,40 zł miesięcznie w 2024 r.",
        url: "https://www.zus.pl/-/nowe-wysoko%C5%9Bci-sk%C5%82adek-na-ubezpieczenia-spo%C5%82eczne-w-2024-r.",
      },
    ],
  },
  {
    code: "CZ",
    taxYear: 2024,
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
        parameter: "Paušální výdaje a jejich strop, nezměněné",
        seeded: [cz24.selfEmployed.expenseRate, cz24.selfEmployed.expenseCap],
        published: [0.6, 1200000],
        source: "§7 odst. 7 písm. b) ZDP — 60% z příjmů, nejvýše 1 200 000 Kč",
        url: "https://www.zakonyprolidi.cz/cs/1992-586",
      },
      {
        parameter: "Vyměřovací základ a sazba sociálního pojištění OSVČ, nezměněné",
        seeded: [cz24.selfEmployed.socialBaseShare, cz24.selfEmployed.socialRate],
        published: [0.55, 0.292],
        source: "§5b odst. 1 a §7 odst. 1 zákona 589/1992 Sb.",
        url: "https://www.cssz.gov.cz/osvc",
      },
      {
        parameter: "Vyměřovací základ a sazba zdravotního pojištění OSVČ, nezměněné",
        seeded: [cz24.selfEmployed.healthBaseShare, cz24.selfEmployed.healthRate],
        published: [0.5, 0.135],
        source: "§3a odst. 1 a §2 odst. 1 zákona 592/1992 Sb.",
        url: "https://www.vzp.cz/platci/informace/osvc",
      },
      {
        parameter: "Minimální roční vyměřovací základ OSVČ pro sociální pojištění, 2024",
        seeded: cz24.selfEmployed.socialFloor,
        published: 158292,
        source:
          "ČSSZ — minimální měsíční základ 13 191 Kč pro rok 2024, tedy 30% průměrné mzdy 43 967 Kč",
        url: "https://www.cssz.gov.cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-pro-rok-2024",
      },
      {
        parameter: "Minimální roční vyměřovací základ pro zdravotní pojištění, 2024",
        seeded: cz24.selfEmployed.healthFloor,
        published: 263802,
        source: "Polovina průměrné mzdy, 21 983,50 Kč měsíčně pro rok 2024",
        url: "https://www.vzp.cz/platci/informace/osvc",
      },
      {
        parameter: "Hranice 23% sazby a maximální vyměřovací základ, 2024",
        seeded: [cz24.brackets[0].upTo, cz24.socialCeiling],
        published: [1582812, 2110416],
        source: "36 a 48 násobek průměrné mzdy 43 967 Kč pro rok 2024",
        url: "https://www.cssz.gov.cz/-/prehled-nejdulezitejsich-udaju-pro-socialni-zabezpeceni-pro-rok-2024",
      },
      {
        parameter: "Minimální příjem pro daňový bonus, 2024",
        seeded: cz24.bonusIncomeFloor,
        published: 113400,
        source: "§35c odst. 4 ZDP — šestinásobek minimální mzdy 18 900 Kč pro rok 2024",
        url: "https://www.zakonyprolidi.cz/cs/1992-586",
      },
    ],
  },
  {
    code: "RO",
    taxYear: 2024,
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
        parameter: "Cota CAS, neschimbată în 2024",
        seeded: ro24.selfEmployed.casRate,
        published: 0.25,
        source: "Codul fiscal art. 138",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
      {
        parameter: "Cota CASS, neschimbată în 2024",
        seeded: ro24.selfEmployed.cassRate,
        published: 0.1,
        source: "Codul fiscal art. 156",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
      {
        parameter: "Pragurile de venit ale CAS, în salarii minime",
        seeded: ro24.selfEmployed.casThresholdMonths,
        published: [12, 24],
        source: "Codul fiscal art. 148 alin. (4) — 12 și 24 de salarii minime brute",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
      {
        parameter: "Bazele CAS la fiecare prag, în salarii minime",
        seeded: ro24.selfEmployed.casBaseMonths,
        published: [12, 24],
        source: "Codul fiscal art. 148 alin. (4)",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
      {
        parameter: "Plafoanele CASS, în salarii minime",
        seeded: [ro24.selfEmployed.cassFloorMonths, ro24.selfEmployed.cassCeilingMonths],
        published: [6, 60],
        source: "Codul fiscal art. 170 — baza între 6 și 60 de salarii minime",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
      {
        parameter: "Salariul minim brut la 1 ianuarie 2024, care fixează toate plafoanele",
        seeded: ro24.minimumWageMonthly,
        published: 3300,
        source:
          "HG 900/2023 — RON 3.300 de la 1 ianuarie 2024; RON 3.700 de la 1 iulie, dar plafoanele anului sunt fixate la 1 ianuarie",
        url: "https://legislatie.just.ro/Public/DetaliiDocument/274618",
      },
      {
        parameter: "Suma scutită la salariul minim, în vigoare din 1 iulie 2024",
        seeded: ro24.minimumWageRelief.monthly,
        published: 300,
        source:
          "Codul fiscal art. 62^1 — 200 lei până la 30 iunie 2024 și 300 lei după, deci 300 pentru ultimele nouă luni",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
      {
        parameter: "Plafonul de venit pentru scutire",
        seeded: ro24.minimumWageRelief.grossCeilingMonthly,
        published: 4000,
        source: "Codul fiscal art. 62^1 — salarii brute de cel mult 4.000 lei pe lună",
        url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod_fiscal_norme_2024.htm",
      },
    ],
  },
  {
    code: "HU",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["expenseRate", "exemptMonths", "socialFloorRate", "employerFloorRate"],
    rows: [
      {
        parameter: "Átalányadó költséghányad és adómentes rész, változatlan",
        seeded: [hu24.selfEmployed.expenseRate, hu24.selfEmployed.exemptMonths],
        published: [0.4, 6],
        source: "Szja tv. 50–53 § — 40% költséghányad, az éves minimálbér fele adómentes",
        url: "https://nav.gov.hu/ado/szja",
      },
      {
        parameter: "Járulék- és szocho-alap minimumai, a minimálbér többszöröseként",
        seeded: [hu24.selfEmployed.socialFloorRate, hu24.selfEmployed.employerFloorRate],
        published: [1, 1.125],
        source: "Tbj. 39 § és Szocho tv. 8 § — a minimálbér, illetve annak 112,5%-a",
        url: "https://nav.gov.hu/ado/jarulek",
      },
      {
        parameter: "Minimálbér 2024",
        seeded: hu24.minimumWageMonthly,
        published: 266800,
        source: "508/2023. (XI. 20.) Korm. rendelet — havi 266 800 forint 2024-re",
        url: "https://njt.hu/jogszabaly/2023-508-20-22",
      },
      {
        parameter: "Családi kedvezmény havi összege egy, két és három gyermek esetén, 2024",
        seeded: hu24.familyAllowance,
        published: [66670, 133330, 220000],
        source:
          "Szja tv. 29/A § (2) — az összegek 2016 óta változatlanok, 2025 júliusáig",
        url: "https://nav.gov.hu/ado/szja/csaladi-kedvezmeny",
      },
      {
        parameter: "Az szja kulcsa 2024-ben",
        seeded: hu24.rate,
        published: 0.15,
        source: "Szja tv. 8 § (1) — 15%",
        url: "https://nav.gov.hu/ado/szja",
      },
      {
        parameter: "A társadalombiztosítási járulék mértéke 2024-ben",
        seeded: hu24.employeeSocialRate,
        published: 0.185,
        source: "Tbj. 25 § — 18,5%",
        url: "https://nav.gov.hu/ado/jarulek",
      },
      {
        parameter: "A szociális hozzájárulási adó mértéke 2024-ben",
        seeded: hu24.employerRate,
        published: 0.13,
        source: "Szocho tv. 2 § (1) — 13%",
        url: "https://nav.gov.hu/ado/szocho",
      },
    ],
  },
  {
    code: "CY",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate", "ghsRate"],
    rows: [
      {
        parameter: "Self-employed social insurance for 2024, a point up on 2023",
        seeded: cy24.selfEmployed.socialRate,
        published: 0.166,
        source:
          "Social Insurance Services — the contribution rose from 15.6% to 16.6% on 1 January 2024",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sidv2.nsf/index_en/index_en",
      },
      {
        parameter: "GHS contribution for the self-employed",
        seeded: cy24.selfEmployed.ghsRate,
        published: 0.04,
        source: "Health Insurance Organisation — GHS contribution table, unchanged since 2020",
        url: "https://www.gesy.org.cy/en-us/",
      },
      {
        parameter: "Maximum insurable emoluments for 2024",
        seeded: cy24.socialCeiling,
        published: 62868,
        source:
          "Social Insurance Services announcement of 27 November 2023 — €1,209 a week, €5,239 a month, €62,868 a year",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sidv2.nsf/index_en/index_en",
      },
      {
        parameter: "Employee contributions for 2024: social insurance and GHS",
        seeded: [cy24.employeeSocialRate, cy24.ghsEmployeeRate],
        published: [0.088, 0.0265],
        source:
          "Social Insurance Services — the employee's share rose from 8.3% to 8.8% on 1 January 2024; the GHS rate was unchanged",
        url: "https://www.mlsi.gov.cy/mlsi/sid/sidv2.nsf/index_en/index_en",
      },
      {
        parameter: "The income tax bands, unmoved since 2018",
        seeded: cy24.brackets.map((b) => b.upTo),
        published: [19500, 28000, 36300, 60000, null],
        source: "Income Tax Law N.118(I)/2002, article 5 — the bands as they stood for 2024",
        url: "https://www.mof.gov.cy/mof/tax/taxdep.nsf/index_en/index_en",
      },
    ],
  },
  {
    code: "BG",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate", "expenseRate", "minimumBaseMonthly"],
    rows: [
      {
        parameter: "Осигурителни вноски за самоосигуряващо се лице, непроменени",
        seeded: bg24.selfEmployed.socialRate,
        published: 0.278,
        source: "КСО чл. 4а и ЗЗО — 14,8% ДОО, 5% УПФ и 8% здравно осигуряване",
        url: "https://nra.bg/wps/portal/nra/osiguryavane",
      },
      {
        parameter: "Нормативно признати разходи за свободни професии",
        seeded: bg24.selfEmployed.expenseRate,
        published: 0.25,
        source: "ЗДДФЛ чл. 29, ал. 1, т. 3",
        url: "https://nra.bg/wps/portal/nra/taxes",
      },
      {
        parameter: "Минимален месечен осигурителен доход за самоосигуряващи се, 2024",
        seeded: bg24.selfEmployed.minimumBaseMonthly,
        published: 933,
        source: "Закон за бюджета на държавното обществено осигуряване за 2024 г., чл. 9",
        url: "https://nssi.bg/wp-content/uploads/zbdoo-2024.pdf",
      },
      {
        parameter: "Максимален месечен осигурителен доход, 2024",
        seeded: bg24.socialCeilingMonthly,
        published: 3750,
        source:
          "Закон за бюджета на държавното обществено осигуряване за 2024 г. — 3 750 лв. за цялата година, вдигнат на 4 130 лв. от 1 април 2025",
        url: "https://nssi.bg/wp-content/uploads/zbdoo-2024.pdf",
      },
      {
        parameter: "Ставка на данъка върху доходите, 2024",
        seeded: bg24.rate,
        published: 0.1,
        source: "ЗДДФЛ чл. 48 ал. 1 — 10%",
        url: "https://nra.bg/wps/portal/nra/taxes",
      },
      {
        parameter: "Осигурителни вноски за наетите лица, 2024",
        seeded: [bg24.employeeSocialRate, bg24.employerRate],
        published: [0.1378, 0.1892],
        source: "КСО и ЗЗО — 13,78% за работника и 18,92% за работодателя, разпределението по фондове",
        url: "https://nra.bg/wps/portal/nra/osiguryavane",
      },
    ],
  },
  {
    code: "EE",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["socialRate", "minimumBaseAnnual", "maximumBaseAnnual"],
    rows: [
      {
        parameter: "Sotsiaalmaksu määr, unchanged",
        seeded: ee24.selfEmployed.socialRate,
        published: 0.33,
        source: "Sotsiaalmaksuseadus § 7",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/social-tax",
      },
      {
        parameter: "FIE miinimumkohustuse aastane baas 2024, kuumäär 725 €",
        seeded: ee24.selfEmployed.minimumBaseAnnual,
        published: 8700,
        source:
          "EMTA — sotsiaalmaksu kuumäär 725 € for 2024, twelve times; the minimum monthly obligation of €239.25 is a third of it",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/tax-rates",
      },
      {
        parameter: "FIE maksimaalne aastane baas 2024, kümnekordne miinimumpalk 820 €",
        seeded: ee24.selfEmployed.maximumBaseAnnual,
        published: 98400,
        source: "Sotsiaalmaksuseadus § 2 lg 4 — 10 × 12 × the 2024 minimum wage of €820",
        url: "https://www.fin.ee/uudised/2024-aastal-joustuvad-seadusemuudatused",
      },
      {
        parameter: "Tulumaksumäär 2024, the last year at 20%",
        seeded: ee24.rate,
        published: 0.2,
        source: "EMTA — income tax rates, 20% for 2024 and 22% from 2025",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/tax-rates",
      },
      {
        parameter: "Maksuvaba tulu 2024 and the income at which it is gone",
        seeded: [ee24.basicExemption.max, ee24.basicExemption.phaseOutFrom, ee24.basicExemption.phaseOutTo],
        published: [7848, 14400, 25200],
        source: "EMTA — basic exemption up to €7,848 a year, nil above €25,200 of annual income",
        url: "https://www.emta.ee/en/private-client/taxes-and-payment/tax-incentives/calculation-basic-exemption",
      },
      {
        parameter: "Töötuskindlustusmakse 2024",
        seeded: ee24.unemploymentRate,
        published: 0.016,
        source: "EMTA — unemployment insurance 1.6% for the employee, unchanged for 2024",
        url: "https://www.emta.ee/en/business-client/taxes-and-payment/income-and-social-taxes/tax-rates",
      },
      {
        parameter: "Kogumispensioni makse, vaikimisi määr",
        seeded: ee24.pensionRate,
        published: 0.02,
        source:
          "Kogumispensionide seadus § 9 — 2% by default; the 4% and 6% options a person may elect are not modeled",
        url: "https://www.riigiteataja.ee/akt/KoPS",
      },
    ],
  },
  {
    code: "GB",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["lowerLimit", "upperLimit", "mainRate", "upperRate"],
    rows: [
      {
        parameter: "Class 4 rates for 2024/25, after the Spring Budget cut them from 9%",
        seeded: [gb24.selfEmployed.mainRate, gb24.selfEmployed.upperRate],
        published: [0.06, 0.02],
        source: "HMRC — Rates and allowances: National Insurance contributions, 2024 to 2025",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions",
      },
      {
        parameter: "Class 4 profits limits, unmoved from 2025/26",
        seeded: [gb24.selfEmployed.lowerLimit, gb24.selfEmployed.upperLimit],
        published: [12570, 50270],
        source: "HMRC — Rates and allowances: National Insurance contributions, 2024 to 2025",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions",
      },
      {
        parameter: "Personal allowance and its withdrawal limit, both frozen",
        seeded: [gb24.personalAllowance, gb24.taperFrom],
        published: [12570, 100000],
        source: "HMRC — Income Tax rates and allowances, 2024 to 2025",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past",
      },
      {
        parameter: "rUK rate limits for 2024/25",
        seeded: gb24.regions[0].brackets.map((b) => b.upTo),
        published: [37700, 125140, null],
        source: "HMRC — Income Tax rates and allowances, 2024 to 2025",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past",
      },
      {
        parameter: "Employer's secondary threshold and rate, before 2025/26 moved both",
        seeded: [gb24.employer.threshold, gb24.employer.rate],
        published: [9100, 0.138],
        source: "HMRC — Class 1 secondary threshold £175 a week and 13.8% for 2024 to 2025",
        url: "https://www.gov.uk/government/publications/rates-and-allowances-national-insurance-contributions/rates-and-allowances-national-insurance-contributions",
      },
      {
        parameter: "Scottish rate limits 2024/25, in taxable income",
        seeded: gb24.regions[1].brackets.map((b) => b.upTo),
        published: [2306, 13991, 31092, 62430, 112570, null],
        source:
          "Scottish Income Tax 2024 to 2025: rates and bands — £14,876, £26,561, £43,662, £75,000 and £125,140 of income, less the £12,570 allowance",
        url: "https://www.gov.scot/publications/scottish-income-tax-2024-2025-rates-and-bands/",
      },
      {
        parameter: "Scottish rates 2024/25, the year the advanced rate arrived",
        seeded: gb24.regions[1].brackets.map((b) => b.rate),
        published: [0.19, 0.2, 0.21, 0.42, 0.45, 0.48],
        source: "Scottish Income Tax 2024 to 2025: rates and bands — 45p advanced rate, top rate up to 48p",
        url: "https://www.gov.scot/publications/scottish-income-tax-2024-2025-rates-and-bands/",
      },
    ],
  },
  {
    code: "NO",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["contributionRate"],
    rows: [
      {
        parameter: "Trygdeavgift on business income for 2024",
        seeded: no24.selfEmployed.contributionRate,
        published: 0.11,
        source: "Skatteetaten — national insurance contributions, income year 2024",
        url: "https://www.skatteetaten.no/en/rates/national-insurance-contributions/?year=2024",
      },
      {
        parameter: "Trygdeavgift on salary, its threshold and the levelling rate",
        seeded: [
          no24.nationalInsurance.employeeRate,
          no24.nationalInsurance.threshold,
          no24.nationalInsurance.levellingRate,
        ],
        published: [0.078, 69650, 0.25],
        source: "Skatteetaten — national insurance contributions, income year 2024",
        url: "https://www.skatteetaten.no/en/rates/national-insurance-contributions/?year=2024",
      },
      {
        parameter: "Trinnskatt steps for 2024",
        seeded: no24.bracketTax.map((b) => b.upTo),
        published: [208050, 292850, 670000, 937900, 1350000, null],
        source: "Skatteetaten — bracket tax, income year 2024",
        url: "https://www.skatteetaten.no/en/rates/bracket-tax/?year=2024",
      },
      {
        parameter: "Trinnskatt rates for 2024, each a tenth of a point below 2025's top three",
        seeded: no24.bracketTax.map((b) => b.rate),
        published: [0, 0.017, 0.04, 0.136, 0.166, 0.176],
        source: "Skatteetaten — bracket tax, income year 2024",
        url: "https://www.skatteetaten.no/en/rates/bracket-tax/?year=2024",
      },
      {
        parameter: "Personfradrag and the minimum standard deduction for 2024",
        seeded: [
          no24.personalAllowance,
          no24.standardDeduction.rate,
          no24.standardDeduction.max,
        ],
        published: [88250, 0.46, 104450],
        source: "Skatteetaten — personal allowance and minimum standard deduction, income year 2024",
        url: "https://www.skatteetaten.no/en/rates/minimum-standard-deduction/?year=2024",
      },
      {
        parameter: "Tax on ordinary income and the zone 1 employer's contribution",
        seeded: [no24.generalRate, no24.employerRate],
        published: [0.22, 0.141],
        source:
          "Skatteetaten — employer's national insurance contributions 2024, zone I; the additional 5% above NOK 850,000 that year is disclosed as unmodeled",
        url: "https://www.skatteetaten.no/en/rates/employers-national-insurance-contributions/?year=2024",
      },
    ],
  },
  {
    code: "CH",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["scale", "minimumIncome", "minimumContribution"],
    rows: [
      {
        parameter: "The declining scale's bounds and the minimum contribution for 2024",
        seeded: [
          ch24.selfEmployed.minimumIncome,
          ch24.selfEmployed.scale[ch24.selfEmployed.scale.length - 1].from,
          ch24.selfEmployed.minimumContribution,
        ],
        published: [9800, 58800, 514],
        source: "BSV — Beträge gültig ab dem 1. Januar 2024 (sinkende Beitragsskala, Mindestbeiträge)",
        url: "https://www.bsv.admin.ch/dam/bsv/de/dokumente/ahv/uebersichten/renten-und-beitraege-01012024.pdf.download.pdf/renten-und-beitraege-01012024.pdf",
      },
      {
        parameter: "The incomes that scale stepped at in 2024",
        seeded: ch24.selfEmployed.scale.map((s) => s.from),
        published: [
          9800, 17500, 21300, 23800, 26300, 28800, 31300, 33800, 36300, 38800, 41300, 43800,
          46300, 48800, 51300, 53800, 56300, 58800,
        ],
        source:
          "Merkblatt 2.02, Stand 1. Januar 2023 — the scale the BSV's 2024 sheet carries unchanged, its bounds being the same",
        url: "https://www.ahv-iv.ch/p/2.02.d",
      },
      {
        parameter: "Federal tariff 2024, basic rate: the incomes the statute anchors on",
        seeded: ch24.federal.single.map((s) => s.from),
        published: [15000, 32800, 42900, 57200, 75200, 81000, 107400, 139600, 182600, 783300],
        source: "Art. 36 Abs. 1 DBG, EFD ordinance for tax year 2024 (Form. 58c 2024)",
        url: "https://www.estv.admin.ch/dam/de/sd-web/WjAyOH-ZcT5b/dbst-tairfe-58c-2024-de.pdf",
      },
      {
        parameter: "Federal tariff 2024, basic rate: the tax at each anchor",
        seeded: ch24.federal.single.map((s) => s.tax),
        published: [0, 137.05, 225.9, 603.4, 1138, 1482.5, 3224.9, 6058.5, 10788.5, 90079.5],
        source: "Art. 36 Abs. 1 DBG, EFD ordinance for tax year 2024 (Form. 58c 2024)",
        url: "https://www.estv.admin.ch/dam/de/sd-web/WjAyOH-ZcT5b/dbst-tairfe-58c-2024-de.pdf",
      },
      {
        parameter: "Federal tariff 2024, married rate: the incomes it anchors on",
        seeded: ch24.federal.married.map((s) => s.from),
        published: [
          29300, 52700, 60500, 78100, 93600, 107200, 119000, 128800, 136600, 142300, 146300,
          148300, 150300, 928700,
        ],
        source: "Art. 36 Abs. 2 DBG, EFD ordinance for tax year 2024 (Form. 58c 2024)",
        url: "https://www.estv.admin.ch/dam/de/sd-web/WjAyOH-ZcT5b/dbst-tairfe-58c-2024-de.pdf",
      },
      {
        parameter: "Federal deductions for 2024, one indexation behind 2025's",
        seeded: [
          ch24.federal.childDeduction,
          ch24.federal.marriedDeduction,
          ch24.federal.childTaxRelief,
          ch24.deductions.insurance.married,
        ],
        published: [6700, 2800, 259, 3600],
        source: "ESTV Rundschreiben 2-210-D-2024-d, the 2024 column of its table of deductions",
        url: "https://www.estv2.admin.ch/dvs/rundschreiben/dbst-rs-2-210-d-2024-de.pdf",
      },
      {
        parameter: "Zug: the bands of the 2024 basic rate, cumulated",
        seeded: tariffs(ch24, "ZG").single.map((b) => b.upTo),
        published: [
          1100, 3300, 6100, 10000, 15100, 20800, 26500, 34400, 45700, 58800, 73600, 93400, 118300,
          147700, null,
        ],
        source: "§ 35 Abs. 1 StG ZG — Grundtarif gültig Steuerperiode 2024 (Indexstand Juni 2023)",
        url: "https://cdn.zg.ch/dam/jcr:96c7eef4-eb2f-4f8a-a4c4-dad209249598/Grundtarif%202001%20bis%202026.pdf",
      },
      {
        parameter: "Zug: the social deductions for 2024",
        seeded: [
          cantonOf(ch24, "ZG").deductions.personal,
          cantonOf(ch24, "ZG").deductions.personalWithFamily,
          cantonOf(ch24, "ZG").deductions.child,
        ],
        published: [11800, 23600, 12500],
        source: "Sozialabzüge Kantonssteuern gültig Steuerperiode 2024",
        url: "https://zg.ch/dam/jcr:736ef31a-f3e3-48f3-ad5d-9870761a47c1/Sozialabz%C3%BCge%20ab%202001-2026.pdf",
      },
      {
        parameter: "Geneva: the tranches of the 2024 barème, before the rate cut",
        seeded: bareme(ch24, "GE").brackets.map((b) => b.upTo),
        published: [
          18479, 22264, 24491, 26717, 28943, 34509, 38962, 43416, 47868, 76811, 125793, 169208,
          191473, 273850, 291661, 410775, 643435, null,
        ],
        source: "AFC-GE, Barèmes 2024 pour les impôts sur le revenu et la fortune (indice 108.7)",
        url: "https://www.ge.ch/document/baremes-icc-impots-revenu-fortune-avec-exemples-calcul-2024",
      },
      {
        parameter: "Geneva: the rates those tranches carried, topping out at 19%",
        seeded: bareme(ch24, "GE").brackets.map((b) => b.rate),
        published: [
          0, 0.08, 0.09, 0.1, 0.11, 0.12, 0.13, 0.14, 0.145, 0.15, 0.155, 0.16, 0.165, 0.17,
          0.175, 0.18, 0.185, 0.19,
        ],
        source: "AFC-GE, Barèmes 2024 — the scale the November 2024 vote replaced",
        url: "https://www.ge.ch/document/baremes-icc-impots-revenu-fortune-avec-exemples-calcul-2024",
      },
      {
        parameter: "Geneva: the charge de famille for 2024",
        seeded: cantonOf(ch24, "GE").deductions.child,
        published: 13536,
        source: "AFC-GE, Guide déclaration 2024 personnes physiques — charge de famille",
        url: "https://www.ge.ch/document/guide-fiscal-2024-particuliers",
      },
      {
        parameter: "Zurich: unchanged through 2024 and 2025, multipliers and all",
        seeded: [
          cantonOf(ch24, "ZH").canton.rate,
          cantonOf(ch24, "ZH").commune.rate,
          cantonOf(ch24, "ZH").deductions.child,
        ],
        published: [0.98, 1.19, 9300],
        source:
          "KRB 5931 sets 98% for both 2024 and 2025; the city held 119%; § 34 StG ZH as indexed on 1 January 2024",
        url: "https://www.zh.ch/bin/zhweb/publish/regierungsratsbeschluss-unterlagen./2023/1020/5931_Steuerfuss_2024_2025.pdf",
      },
    ],
  },
  {
    code: "MT",
    taxYear: 2024,
    section: "classTwo",
    covers: ["rate", "maximumIncome"],
    rows: [
      {
        parameter: "Class 2 contribution rate, unchanged",
        seeded: mt24.classTwo.rate,
        published: 0.15,
        source: "Social Security Act (Cap. 318), Class 2 contributions",
        url: "https://mtca.gov.mt/personal-tax/fss/social-security-contribution-rates/class-2---social-security-contribution-rates/2024",
      },
      {
        parameter: "Maximum annual income on which Class 2 is charged in 2024",
        // 15% of it is €4,151.90, or the €79.84 a week the SC category charges
        seeded: mt24.classTwo.maximumIncome,
        published: 27679.35,
        source: "MTCA Class 2 contribution rates 2024 — SC from €27,679.36 for those born after 1961",
        url: "https://mtca.gov.mt/personal-tax/fss/social-security-contribution-rates/class-2---social-security-contribution-rates/2024",
      },
      {
        parameter: "Class 1 rate and annual maximum for those born after 1961, 2024",
        seeded: [mt24.classOne.rate, mt24.classOne.maximum],
        published: [0.1, 2767.96],
        source: "MTCA Class 1 contribution rates 2024 — Category D, €53.23 a week",
        url: "https://mtca.gov.mt/personal-tax/fss/social-security-contribution-rates/class-1---social-security-contribution-rates/2024",
      },
      {
        parameter: "Employer Class 1 rate, unchanged",
        seeded: mt24.employerRate,
        published: 0.1,
        source: "Social Security Act (Cap. 318), employer share of Class 1",
        url: "https://mtca.gov.mt/personal-tax/fss/social-security-contribution-rates/class-1---social-security-contribution-rates/2024",
      },
      {
        parameter: "Single rates 2024 — band ceilings",
        // five rows, not four: the 25% band is cut at €19,500
        seeded: mt24.single.map((b) => b.upTo),
        published: [9100, 14500, 19500, 60000, null],
        source: "MTCA tax rates, basis year 2024 — single computation",
        url: "https://mtca.gov.mt/personal-tax/tax-rates/tax-ratesindividuals/2024",
      },
      {
        parameter: "Single rates 2024 — rates and subtractions",
        seeded: [...mt24.single.map((b) => b.rate), ...mt24.single.map((b) => b.subtract)],
        published: [0, 0.15, 0.25, 0.25, 0.35, 0, 1365, 2815, 2725, 8725],
        source: "MTCA tax rates, basis year 2024 — single computation",
        url: "https://mtca.gov.mt/personal-tax/tax-rates/tax-ratesindividuals/2024",
      },
      {
        parameter: "Married rates 2024 — band ceilings and subtractions",
        seeded: [...mt24.married.map((b) => b.upTo), ...mt24.married.map((b) => b.subtract)],
        published: [12700, 21200, 28700, 60000, null, 0, 1905, 4025, 3905, 9905],
        source: "MTCA tax rates, basis year 2024 — married computation",
        url: "https://mtca.gov.mt/personal-tax/tax-rates/tax-ratesindividuals/2024",
      },
      {
        parameter: "Parent rates 2024 — band ceilings and subtractions",
        seeded: [...mt24.parent.map((b) => b.upTo), ...mt24.parent.map((b) => b.subtract)],
        published: [10500, 15800, 21200, 60000, null, 0, 1575, 3155, 3050, 9050],
        source: "MTCA tax rates, basis year 2024 — parent computation",
        url: "https://mtca.gov.mt/personal-tax/tax-rates/tax-ratesindividuals/2024",
      },
    ],
  },
  {
    code: "SK",
    taxYear: 2024,
    section: "selfEmployed",
    covers: [
      "expenseRate",
      "expenseCap",
      "coefficient",
      "socialRate",
      "healthRate",
      "minimumBaseMonthly",
    ],
    rows: [
      {
        parameter: "Paušálne výdavky a ich strop, nezmenené",
        seeded: [sk24.selfEmployed.expenseRate, sk24.selfEmployed.expenseCap],
        published: [0.6, 20000],
        source: "§6 ods. 10 zákona č. 595/2003 Z. z. — 60 %, najviac 20 000 € ročne",
        url: "https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2003/595/",
      },
      {
        parameter: "Koeficient na určenie vymeriavacieho základu SZČO, nezmenený",
        seeded: sk24.selfEmployed.coefficient,
        published: 1.486,
        source: "§138 ods. 5 zákona č. 461/2003 Z. z. o sociálnom poistení",
        url: "https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2003/461/",
      },
      {
        parameter: "Sadzba sociálneho poistenia SZČO v roku 2024, nezmenená",
        seeded: sk24.selfEmployed.socialRate,
        published: 0.3315,
        source: "Sociálna poisťovňa — sadzby poistného SZČO od 1. januára 2024",
        url: "https://www.socpoist.sk/news/nove-vymeriavacie-zaklady-pre-platenie-poistneho-od-1-januara-2024-su-zname-prvykrat-ich-treba",
      },
      {
        parameter: "Sadzba zdravotného poistenia SZČO od 1. 1. 2024",
        // raised from 14% with the consolidation package, and unchanged since
        seeded: sk24.selfEmployed.healthRate,
        published: 0.15,
        source: "Zákon č. 530/2023 Z. z. — sadzby zdravotného poistenia od 1. 1. 2024 do 31. 12. 2027",
        url: "https://www.vszp.sk/platitelia/platenie-poistneho/oznamenia-zmeny/zmeny-od-01-01.2024/",
      },
      {
        parameter: "Minimálny vymeriavací základ SZČO v roku 2024",
        // half the 2022 average wage of €1,304
        seeded: sk24.selfEmployed.minimumBaseMonthly,
        published: 652,
        source: "Sociálna poisťovňa — minimálny vymeriavací základ 652 € od 1. januára 2024",
        url: "https://www.socpoist.sk/news/nove-vymeriavacie-zaklady-pre-platenie-poistneho-od-1-januara-2024-su-zname-prvykrat-ich-treba",
      },
      {
        parameter: "Hranica 25 % sadzby v roku 2024",
        // 176.8 times the subsistence minimum of €268.88
        seeded: sk24.brackets.map((b) => b.upTo),
        published: [47537.98, null],
        source:
          "§15 zákona č. 595/2003 Z. z. — 176,8-násobok životného minima, ktoré opatrenie č. 220/2023 Z. z. určilo na 268,88 €",
        url: "https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2003/595/",
      },
      {
        parameter: "Nezdaniteľná časť základu dane v roku 2024",
        // 21×, 92.8× and 44.2× the same subsistence minimum
        seeded: [sk24.allowance.max, sk24.allowance.from, sk24.allowance.base],
        published: [5646.48, 24952.06, 11884.5],
        source: "§11 zákona č. 595/2003 Z. z. — 21-, 92,8- a 44,2-násobok životného minima 268,88 €",
        url: "https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2003/595/",
      },
      {
        parameter: "Maximálny vymeriavací základ sociálneho poistenia v roku 2024",
        // seven times the 2022 average wage, not the eleven times of 2025
        seeded: sk24.socialCeilingMonthly,
        published: 9128,
        source: "Sociálna poisťovňa — maximálny vymeriavací základ 9 128 € mesačne v roku 2024",
        url: "https://www.socpoist.sk/news/nove-vymeriavacie-zaklady-pre-platenie-poistneho-od-1-januara-2024-su-zname-prvykrat-ich-treba",
      },
      {
        parameter: "Odvody zamestnanca v roku 2024, nezmenené",
        seeded: [sk24.employeeSocialRate, sk24.healthRate],
        published: [0.094, 0.04],
        source: "Zákon č. 461/2003 Z. z. (9,4 %) a zákon č. 580/2004 Z. z. (4 %) — sadzby zamestnanca",
        url: "https://www.slov-lex.sk/ezbierky/pravne-predpisy/SK/ZZ/2003/461/",
      },
      {
        parameter: "Sadzby poistného zamestnávateľa v roku 2024",
        // the health rate rose to 11% on 1 January 2024, a year earlier than
        // the reconstruction had it
        seeded: [sk24.employer.social, sk24.employer.accident, sk24.employer.health],
        published: [0.244, 0.008, 0.11],
        source: "Zákon č. 530/2023 Z. z. — zdravotné zamestnávateľa z 10 % na 11 % od 1. 1. 2024",
        url: "https://www.vszp.sk/platitelia/platenie-poistneho/oznamenia-zmeny/zmeny-od-01-01.2024/",
      },
      {
        parameter: "Daňový bonus na dieťa v roku 2024 a jeho percentuálne limity",
        seeded: [sk24.childBonus.perChildMonthly, ...sk24.childBonus.limits],
        published: [140, 0.2, 0.27, 0.34, 0.41, 0.48, 0.55],
        source: "§33 zákona č. 595/2003 Z. z. — 140 € na dieťa do 18 rokov, limit 20 % až 55 %",
        url: "https://podpora.financnasprava.sk/763429-N%C3%A1rok-na-da%C5%88ov%C3%BD-bonus-v-roku-2024",
      },
      {
        parameter: "Zníženie bonusu podľa základu dane — v roku 2024 žiadne",
        seeded: sk24.childBonus.reduceFrom,
        published: null,
        source: "§33 zákona č. 595/2003 Z. z. — zníženie podľa príjmu platí až od roku 2025",
        url: "https://podpora.financnasprava.sk/763429-N%C3%A1rok-na-da%C5%88ov%C3%BD-bonus-v-roku-2024",
      },
    ],
  },
  {
    code: "SI",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["rate", "minimumBaseMonthly", "maximumBaseMonthly"],
    rows: [
      {
        parameter: "Skupna stopnja prispevkov samozaposlene osebe, nespremenjena",
        seeded: si24.selfEmployed.rate,
        published: 0.382,
        source: "ZPIZ-2 in ZZVZZ — 15,50 % zavarovanca in 22,70 % delodajalca",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Najnižja osnova za prispevke samozaposlenih v letu 2024",
        // 60% of the €2,220.95 average gross wage of 2023
        seeded: si24.selfEmployed.minimumBaseMonthly,
        published: 1332.57,
        source: "FURS — osnove za plačilo prispevkov 2024, 60 % povprečne plače 2023",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/osnove_za_placilo_ter_zneski_prispevkov_za_socialno_varnost/",
      },
      {
        parameter: "Najvišja osnova za prispevke samozaposlenih v letu 2024",
        // three and a half times the same average
        seeded: si24.selfEmployed.maximumBaseMonthly,
        published: 7773.33,
        source: "FURS — osnove za plačilo prispevkov 2024, 3,5-kratnik povprečne plače 2023",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/osnove_za_placilo_ter_zneski_prispevkov_za_socialno_varnost/",
      },
      {
        parameter: "Dohodninska lestvica 2024 — meje",
        seeded: si24.brackets.map((b) => b.upTo),
        published: [8755, 25750, 51500, 74160, null],
        source: "ZDoh-2 122. člen — lestvica za odmerno leto 2024, pred 5,2 % uskladitvijo",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Splošna olajšava 2024",
        seeded: [
          si24.generalAllowance.flat,
          si24.generalAllowance.threshold,
          si24.generalAllowance.extraBase,
          si24.generalAllowance.extraSlope,
        ],
        published: [5000, 16000, 18761.4, 1.17259],
        source: "ZDoh-2 111. člen — splošna olajšava 5.000 € in povečana olajšava za leto 2024",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Dohodninska lestvica 2024 — stopnje, nespremenjene",
        seeded: si24.brackets.map((b) => b.rate),
        published: [0.16, 0.26, 0.33, 0.39, 0.5],
        source: "ZDoh-2 122. člen — stopnje 16 %, 26 %, 33 %, 39 % in 50 %",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Olajšave za vzdrževane otroke 2024",
        // the 2024 amounts, before the same 5.2% uprating the scale got
        seeded: si24.childAllowance,
        published: [2698.86, 2934.11, 4894.35, 6854.6, 8814.83],
        source: "ZDoh-2 114. člen — olajšave za prvega do petega otroka za leto 2024",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/dohodnina/letna_odmera_dohodnine/",
      },
      {
        parameter: "Stopnji prispevkov zaposlenega in delodajalca 2024, nespremenjeni",
        seeded: [si24.employeeRate, si24.employerRate],
        published: [0.221, 0.161],
        source: "ZPIZ-2, ZZVZZ in ZUTD — 22,10 % zavarovanca in 16,10 % delodajalca",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Obvezni zdravstveni prispevek v letu 2024",
        // its first year, at a flat €35 a month for the whole of it
        seeded: si24.healthLevyMonthly,
        published: 35,
        source: "ZZVZZ-T — obvezni zdravstveni prispevek 35 € mesečno od 1. januara 2024",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
      {
        parameter: "Prispevek za dolgotrajno oskrbo v letu 2024 — še ni obstajal",
        seeded: si24.longTermCareRate,
        published: 0,
        source: "ZDOsk-1 — prispevek za dolgotrajno oskrbo velja šele od 1. julija 2025",
        url: "https://www.fu.gov.si/davki_in_druge_dajatve/podrocja/prispevki_za_socialno_varnost/",
      },
    ],
  },
  {
    code: "HR",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["baseMonthly", "healthRate"],
    rows: [
      {
        parameter: "Mjesečna osnovica obrtnika koji plaća porez na dohodak, 2024.",
        // 0.65 of the €1,560 average gross wage of January to August 2023
        seeded: hr24.selfEmployed.baseMonthly,
        published: 1014,
        source: "NN 150/2023, Naredba o iznosima osnovica za 2024. — koeficijent 0,65",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_150_2163.html",
      },
      {
        parameter: "Stopa doprinosa za zdravstveno osiguranje, nepromijenjena",
        seeded: hr24.selfEmployed.healthRate,
        published: 0.165,
        source: "Zakon o doprinosima čl. 14 — 16,5 % za obvezno zdravstveno osiguranje",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_150_2163.html",
      },
      {
        parameter: "Najviša mjesečna osnovica za obračun doprinosa, 2024.",
        // six times the same average
        seeded: hr24.socialCeilingMonthly,
        published: 9360,
        source: "NN 150/2023, Naredba o iznosima osnovica za 2024. — koeficijent 6,00",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_150_2163.html",
      },
      {
        parameter: "Prag više porezne stope i osobni odbitak, 2024.",
        seeded: [hr24.threshold, hr24.allowanceBase],
        published: [50400, 560],
        source: "Porezna uprava — porezne promjene 2024.: prag 50.400 € i odbitak 560 €",
        url: "https://porezna-uprava.gov.hr/hr/porezne-promjene-2023-2024/4751",
      },
      {
        parameter: "Porezne stope Grada Zagreba za 2024.",
        seeded: [hr24.regions[1].lowerRate, hr24.regions[1].higherRate],
        published: [0.236, 0.354],
        source: "NN 155/2023, Odluka o visini poreznih stopa Grada Zagreba — 23,60 % i 35,40 %",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_155_2381.html",
      },
      {
        parameter: "Stope mirovinskog osiguranja i prvog stupa, nepromijenjene",
        seeded: [hr24.pensionRate, hr24.pillarOneRate],
        published: [0.2, 0.15],
        source: "Zakon o doprinosima čl. 14 — 20 % ukupno, od čega 15 % za prvi stup",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_150_2163.html",
      },
      {
        parameter: "Olakšica za niske plaće 2024. — iznos i raspon",
        seeded: [hr24.pensionRelief.max, hr24.pensionRelief.from, hr24.pensionRelief.to],
        published: [300, 700, 1300],
        source: "Zakon o doprinosima čl. 20.a — umanjenje osnovice do 300 € između 700 i 1.300 €",
        url: "https://porezna-uprava.gov.hr/hr/porezne-promjene-2023-2024/4751",
      },
      {
        parameter: "Koeficijenti osobnog odbitka za djecu, nepromijenjeni",
        seeded: hr24.childCoefficients,
        published: [0.5, 0.7, 1.0, 1.4, 1.9],
        source: "Zakon o porezu na dohodak čl. 14 — koeficijenti za prvo do peto dijete",
        url: "https://porezna-uprava.gov.hr/hr/porezne-promjene-2023-2024/4751",
      },
      {
        parameter: "Stopa zdravstvenog osiguranja na teret poslodavca, nepromijenjena",
        seeded: hr24.employerHealthRate,
        published: 0.165,
        source: "Zakon o doprinosima čl. 14 — 16,5 % na osnovicu, u cijelosti na teret poslodavca",
        url: "https://narodne-novine.nn.hr/clanci/sluzbeni/2023_12_150_2163.html",
      },
      {
        parameter: "Zakonske stope tamo gdje jedinica nije donijela odluku, nepromijenjene",
        seeded: [hr24.regions[0].lowerRate, hr24.regions[0].higherRate],
        published: [0.2, 0.3],
        source: "Zakon o porezu na dohodak čl. 19 — 20 % i 30 % ako odluka nije donesena",
        url: "https://porezna-uprava.gov.hr/hr/porezne-promjene-2023-2024/4751",
      },
    ],
  },
  {
    code: "LV",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["rate", "pensionRate", "minimumBaseMonthly"],
    rows: [
      {
        parameter: "Pašnodarbinātā VSAOI likme, nemainīta",
        seeded: lv24.selfEmployed.rate,
        published: 0.3107,
        source: "Likums „Par valsts sociālo apdrošināšanu“ 18. p. — 2024. gada likme",
        url: "https://likumi.lv/ta/id/45466",
      },
      {
        parameter: "VSAOI pensiju apdrošināšanai virs minimālā objekta, nemainīta",
        seeded: lv24.selfEmployed.pensionRate,
        published: 0.1,
        source: "Likums „Par valsts sociālo apdrošināšanu“ 14. p. — 10 % pensiju apdrošināšanai",
        url: "https://likumi.lv/ta/id/45466",
      },
      {
        parameter: "Minimālā mēneša darba alga 2024. gadā",
        seeded: lv24.selfEmployed.minimumBaseMonthly,
        published: 700,
        source: "MK noteikumi Nr. 656 — minimālā mēneša darba alga 700 EUR no 2024. gada 1. janvāra",
        url: "https://likumi.lv/ta/id/278067",
      },
      {
        parameter: "IIN likmes un sliekšņi 2024. gadā",
        seeded: [...lv24.brackets.map((b) => b.rate), ...lv24.brackets.map((b) => b.upTo)],
        published: [0.2, 0.23, 0.31, 20004, 78100, null],
        source: "Likums „Par iedzīvotāju ienākuma nodokli“ 15. p. — 20 %, 23 % un 31 % 2024. gadā",
        url: "https://likumi.lv/ta/id/56880",
      },
      {
        parameter: "Gada diferencētā neapliekamā minimuma parametri 2024. gadā",
        // the maximum, the income it survives whole to, the income it is gone
        // at, and the Cabinet's own withdrawal coefficient
        seeded: lv24Withdrawal && [
          lv24Withdrawal.maxAnnual,
          lv24Withdrawal.fullTo,
          lv24Withdrawal.zeroAt,
          lv24Withdrawal.k,
        ],
        published: [6000, 6000, 21600, 0.38462],
        source:
          "MK noteikumi Nr. 676, 2.-3. p. — GNMmax 6000, AImin 6000, AImax 21600, K 0,38462; AI ir gada apliekamais ienākums, nevis bruto alga",
        url: "https://likumi.lv/ta/id/295500",
      },
      {
        parameter: "Atvieglojums par apgādājamo mēnesī 2024. gadā, nemainīts",
        seeded: lv24.dependantMonthly,
        published: 250,
        source: "Likums „Par iedzīvotāju ienākuma nodokli“ 13. p. — 250 EUR mēnesī",
        url: "https://www.fm.gov.lv/lv/neapliekamais-minimums-un-nodokla-atvieglojumi-0",
      },
      {
        parameter: "Darba ņēmēja un darba devēja VSAOI likmes 2024. gadā, nemainītas",
        seeded: [lv24.employeeRate, lv24.employerRate],
        published: [0.105, 0.2359],
        source: "Likums „Par valsts sociālo apdrošināšanu“ 18. p. — 10,50 % un 23,59 %",
        url: "https://likumi.lv/ta/id/45466",
      },
      {
        parameter: "Obligāto iemaksu objekta maksimālais apmērs 2024. gadā",
        seeded: lv24.socialCeiling,
        published: 78100,
        source: "MK noteikumi Nr. 786 — obligāto iemaksu objekta maksimālais apmērs 2024. gadā",
        url: "https://likumi.lv/ta/id/325468",
      },
      {
        parameter: "Solidaritātes nodokļa likme, nemainīta",
        seeded: lv24.solidarityRate,
        published: 0.25,
        source: "Solidaritātes nodokļa likums 6. pants",
        url: "https://likumi.lv/ta/id/287716",
      },
    ],
  },
  {
    code: "LT",
    taxYear: 2024,
    section: "selfEmployed",
    covers: [
      "expenseRate",
      "rate",
      "contributionShare",
      "socialCeiling",
      "minimumHealthBaseMonthly",
      "creditRate",
      "creditFrom",
      "creditTo",
    ],
    rows: [
      {
        parameter: "Individualios veiklos išlaidų norma ir GPM tarifas, nepakitę",
        seeded: [lt24.selfEmployed.expenseRate, lt24.selfEmployed.rate],
        published: [0.3, 0.15],
        source: "GPMĮ 18 str. 12 d. (30 % išlaidų) ir 6 str. 1 d. (15 %)",
        url: "https://www.e-tar.lt/portal/lt/legalAct/TAR.C677663D2202",
      },
      {
        parameter: "Įmokų bazė — 90 % apmokestinamųjų pajamų, nepakitusi",
        seeded: lt24.selfEmployed.contributionShare,
        published: 0.9,
        source: "Sodra — VSD ir PSD nuo 90 % individualios veiklos apmokestinamųjų pajamų",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Metinė VSD įmokų riba 2024 m. — 43 VDU",
        // 43 times the €1,902.70 average wage announced for 2024
        seeded: lt24.selfEmployed.socialCeiling,
        published: 81816.1,
        source: "Sodra — 2024 m. VDU 1 902,70 €, riba 43 VDU individualiai veiklai",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Minimali PSD bazė 2024 m. — MMA",
        seeded: lt24.selfEmployed.minimumHealthBaseMonthly,
        published: 924,
        source: "LR Vyriausybės nutarimas — MMA 924 € nuo 2024 m. sausio 1 d.",
        url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokescio-pakeitimai-nuo-2024-m.",
      },
      {
        parameter: "GPM kredito parametrai, nepakitę",
        seeded: [
          lt24.selfEmployed.creditRate,
          lt24.selfEmployed.creditFrom,
          lt24.selfEmployed.creditTo,
        ],
        published: [0.1, 20000, 35000],
        source: "GPMĮ 18-1 str. — kreditas iki 20 000 €, išnyksta ties 35 000 €",
        url: "https://www.e-tar.lt/portal/lt/legalAct/TAR.C677663D2202",
      },
      {
        parameter: "GPM tarifai ir 32 % riba 2024 m. — 60 VDU",
        seeded: [...lt24.brackets.map((b) => b.rate), ...lt24.brackets.map((b) => b.upTo)],
        published: [0.2, 0.32, 114162, null],
        source: "GPMĮ 6 str. — 32 % virš 60 VDU, 2024 m. 114 162 €",
        url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokescio-pakeitimai-nuo-2024-m.",
      },
      {
        parameter: "NPD formulė 2024 m.",
        // €747 to the minimum wage, then half a euro per euro to €2,167, then
        // the second formula: 400 − 0.18 × (pay − 642)
        seeded: [
          lt24.exemption.max,
          lt24.exemption.mma,
          lt24.exemption.taper,
          lt24.exemption.upperFrom,
          lt24.exemption.upperBase,
          lt24.exemption.upperOffset,
          lt24.exemption.upperTaper,
        ],
        published: [747, 924, 0.5, 2167, 400, 642, 0.18],
        source: "GPMĮ 20 str. 2024 m. redakcija — NPD 747 €, 0,5 ir 0,18 koeficientai",
        url: "https://www.vmi.lt/evmi/gyventoju-pajamu-mokescio-pakeitimai-nuo-2024-m.",
      },
      {
        parameter: "VSD ir PSD tarifai bei darbdavio įmoka 2024 m., nepakitę",
        seeded: [lt24.pensionRate, lt24.healthRate, lt24.employerRate],
        published: [0.1252, 0.0698, 0.0177],
        source: "Sodra — 12,52 % VSD, 6,98 % PSD, 1,77 % darbdavio įmoka",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
      {
        parameter: "Darbuotojo VSD riba 2024 m. — 60 VDU",
        seeded: lt24.socialCeiling,
        published: 114162,
        source: "Sodra — 2024 m. VDU 1 902,70 €, riba 60 VDU",
        url: "https://sodra.lt/imokos/vykdau-individualia-veikla",
      },
    ],
  },
  {
    code: "GR",
    taxYear: 2024,
    section: "selfEmployed",
    covers: ["contributionMonthly", "unemploymentMonthly"],
    rows: [
      {
        parameter: "1η ασφαλιστική κατηγορία μη μισθωτών, 2024",
        // 2023's €230.25 raised by the 3.46% price index the circular applies
        seeded: gr24.selfEmployed.contributionMonthly,
        published: 238.22,
        source: "e-ΕΦΚΑ εγκύκλιος 4/2024 — 1η κατηγορία, αύξηση 3,46 %",
        url: "https://www.e-efka.gov.gr/el/egkyklioi-kai-genika-eggrafa/egkyklios-4-30012024",
      },
      {
        parameter: "Εισφορά υπέρ ανεργίας μη μισθωτών, αμετάβλητη",
        seeded: gr24.selfEmployed.unemploymentMonthly,
        published: 10,
        source: "e-ΕΦΚΑ εγκύκλιος 4/2024 — εισφορά υπέρ του κλάδου ανεργίας 10 € μηνιαίως",
        url: "https://www.e-efka.gov.gr/el/egkyklioi-kai-genika-eggrafa/egkyklios-4-30012024",
      },
      {
        parameter: "Εισφορά εργοδότη, 2024",
        // μισό μονάδας πάνω από το 2025 σε κάθε πλευρά: τόσο έκοψε ο κλάδος
        // υγείας από 1/1/2025. Ο πίνακας ΚΠΚ της 7/2023 ίσχυε «επ' αόριστον»
        // και είναι εκείνος που κυβέρνησε ολόκληρο το 2024
        seeded: gr24.employerRate,
        published: 0.2229,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 7/2023 — ΚΠΚ 101 (ΜΙΚΤΑ, ΙΚΑ-ΤΕΑΜ), «13,87 22,29 36,16», ενεργοί ΚΠΚ από 1.1.2023",
        url: "https://www.e-efka.gov.gr/sites/default/files/2023-01/EGK_7_2023.pdf",
      },
      {
        parameter: "Ανώτατο όριο ασφαλιστέων αποδοχών, 2024",
        seeded: gr24.socialCeilingMonthly,
        published: 7373.53,
        source: "e-ΕΦΚΑ εγκύκλιος 5/2024 — πλαφόν 7.373,53 € μηνιαίως από 01.01.2024",
        url: "https://www.e-efka.gov.gr/el/egkyklioi-kai-genika-eggrapha/egkyklios-5-31012024",
      },
      {
        parameter: "Κλίμακα φορολογίας εισοδήματος 2024, αμετάβλητη",
        seeded: [...gr24.brackets.map((b) => b.upTo), ...gr24.brackets.map((b) => b.rate)],
        published: [10000, 20000, 30000, 40000, null, 0.09, 0.22, 0.28, 0.36, 0.44],
        source:
          "ΑΑΔΕ, Εγχειρίδιο ερωτήσεων-απαντήσεων (Μάιος 2025) — κλίμακα φορολογικού έτους 2024, άρθρο 15 παρ. 1 ν. 4172/2013",
        url: "https://www.aade.gr/sites/default/files/2025-05/egxeiridio_forologika_themata_2025.pdf",
      },
      {
        parameter: "Μείωση φόρου κατά αριθμό τέκνων και η απομείωσή της, 2024",
        seeded: [
          ...gr24.credit.amounts,
          gr24.credit.reduceFrom,
          gr24.credit.reducePer,
          gr24.credit.reduceBy,
          gr24.credit.exemptFromChildren,
        ],
        published: [777, 900, 1120, 1340, 1580, 1780, 12000, 1000, 20, 5],
        // τα ποσά της παρ. 1 είναι εκείνα που άλλαξε το άρθρο 43 ν. 5045/2023
        // από το φορολογικό έτος 2024· η εξαίρεση των πέντε τέκνων στέκει στην
        // παρ. 2 και είναι παλαιότερη — δύο διατάξεις, όχι μία
        source:
          "ΑΑΔΕ, Εγχειρίδιο ερωτήσεων-απαντήσεων (Μάιος 2025) — άρθρο 16 παρ. 1 ν. 4172/2013 όπως αντικαταστάθηκε με το άρθρο 43 ν. 5045/2023, και παρ. 2 για την απομείωση",
        url: "https://www.aade.gr/sites/default/files/2025-05/egxeiridio_forologika_themata_2025.pdf",
      },
    ],
    diverging: [
      {
        parameter: "Ποσοστό εισφοράς μισθωτού, 2024",
        // τα ίδια τρία χιλιοστά με το 2025: ο πίνακας γράφει 13,87 και στα
        // δύο έτη, ο κανόνας μας μισή μονάδα πιο πάνω κάθε φορά
        seeded: gr24.employeeRate,
        published: 0.1387,
        source:
          "Εγκύκλιος e-ΕΦΚΑ 7/2023 — ΚΠΚ 101 (ΜΙΚΤΑ, ΙΚΑ-ΤΕΑΜ), «13,87 22,29 36,16», ενεργοί ΚΠΚ από 1.1.2023",
        url: "https://www.e-efka.gov.gr/sites/default/files/2023-01/EGK_7_2023.pdf",
      },
    ],
  },
];

/** how a check names itself: the country, the regime where it has one, the year */
const label = (check: CountryCheck) =>
  `${check.code}${check.regime ? `:${check.regime}` : ""} ${check.taxYear ?? 2025}`;

describe("the self-employed rules, countersigned against primary sources", () => {
  for (const check of checks) {
    describe(label(check), () => {
      for (const row of check.rows) {
        it(`${row.parameter} is what ${row.source} publishes`, () => {
          expect(row.seeded, row.url).toEqual(row.published);
        });
      }

      // A figure we could not sign is still a claim, only the other way round:
      // the rule and its authority disagree, and here is by how much. Written
      // as a row rather than a comment so that the day somebody reconciles the
      // two, this fails and asks for its countersignature back.
      for (const row of check.diverging ?? []) {
        it(`${row.parameter} still differs from what ${row.source} publishes`, () => {
          expect(row.seeded, row.url).not.toEqual(row.published);
        });
      }

      // A rate nobody countersigned is the failure this whole file exists to
      // prevent, and the quiet way to get one is to add a parameter rather than
      // change one. This holds the country's self-employed section to the rows
      // above; the scale and the allowances it shares with the employee rule
      // are that rule's evidence to carry, not this file's.
      it("has a countersignature for every parameter in its self-employed section", () => {
        const rule = selfEmployedRule(check.code, check.regime, check.taxYear);
        const params = rule.params as Record<string, object>;
        const section = check.section ? params[check.section] : params;
        expect(Object.keys(section).sort()).toEqual([...check.covers].sort());
      });
    });
  }

  // A row is only worth the document it points at, and a homepage is not a
  // document: it publishes nothing, so it can never be found wrong, which is
  // exactly what makes it useless as evidence. Italy's employee IVS rate stood
  // on inps.it's front door for a year and read as checked. This is a shape
  // check, not a reachability one — link rot is another file's problem — but a
  // URL with nothing after the origin cannot be publishing a figure.
  it("cites a document, never a front door", () => {
    const homepages = checks.flatMap((check) =>
      [...check.rows, ...(check.diverging ?? [])]
        .filter((row) => new URL(row.url).pathname === "/")
        .map((row) => `${label(check)} — ${row.parameter}: ${row.url}`),
    );
    expect(homepages).toEqual([]);
  });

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
    expect(verified).toEqual(checks.map(label).sort());
  });
});
