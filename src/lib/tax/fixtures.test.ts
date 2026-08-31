import { describe, expect, it } from "vitest";
import { calculate } from "./engine";
import { rules, type RuleSeed } from "./data";
import type { EmploymentType, HouseholdInput, TaxRuleDoc } from "./types";

// What the engine is allowed to compute, in money. The six launch countries
// throughout, and any country since whose arithmetic has been worked out by
// hand rather than only countersigned parameter by parameter — Austria among
// them, and against its own ministry's calculator rather than by hand;
// Czechia too, against the best third party that takes a tax year, because
// the Czech state publishes no calculator of its own. Three sets, in descending order of how independent their evidence
// is: values read off a national calculator, then employee households worked
// from the statute, then the self-employed regimes. Each set says where its
// numbers came from, because that is what a reader needs to know before
// trusting one — and every fixture names its own source and tolerance.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-17",
  status: r.status ?? "draft",
});

const ruleFor = (
  code: string,
  employmentType: EmploymentType,
  regime?: string,
  taxYear = 2025,
) =>
  asDoc(
    rules.find(
      (r) =>
        r.countryCode === code &&
        r.employmentType === employmentType &&
        r.taxYear === taxYear &&
        (r.regime ?? undefined) === regime,
    )!,
  );

/** how a fixture's household differs from one earner with no children */
type HouseholdShape = Partial<
  Pick<HouseholdInput, "maritalStatus" | "children" | "region" | "spouseGrossAnnual">
>;

const householdOf = (
  grossAnnual: number,
  employmentType: EmploymentType,
  shape: HouseholdShape = {},
): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType,
  ...shape,
});

/** the shape in words, for the test name — read off the shape so the two cannot disagree */
const inWords = (shape: HouseholdShape = {}) => {
  const parts = [];
  if (shape.maritalStatus === "married")
    parts.push(
      shape.spouseGrossAnnual ? `married, spouse on ${shape.spouseGrossAnnual}` : "married single earner",
    );
  if (shape.children) parts.push(`${shape.children} children`);
  if (shape.region) parts.push(`region ${shape.region}`);
  return parts.length ? `${parts.join(", ")}, ` : "";
};

interface Fixture {
  code: string;
  /** the special regime this figure is under, where it is not the general one */
  regime?: string;
  /** the year this figure is published for; the current one unless said otherwise */
  taxYear?: number;
  gross: number;
  household?: HouseholdShape;
  expectedNet: number;
  /** both asserted where the fixture was derived and every component is known */
  expectedTax?: number;
  expectedContributions?: number;
  /** what an employer pays all in, where the fixture was derived that far */
  expectedEmployerCost?: number;
  tolerance: number;
  source: string;
}

const employeeFixtures: Fixture[] = [
  {
    code: "DE",
    gross: 60000,
    // BMF 2025 PAP logic, Steuerklasse I with child-rate care insurance
    expectedNet: 37806,
    tolerance: 450,
    source: "§32a EStG 2025 + official 2025 social insurance parameters",
  },
  {
    code: "FR",
    gross: 60000,
    // URSSAF mon-entreprise API: net before tax €47,291, IR €6,401
    expectedNet: 40890,
    tolerance: 500,
    source: "URSSAF mon-entreprise calculation API, 2025-income barème",
  },
  {
    code: "ES",
    gross: 60000,
    // Agencia Tributaria 2025 parameters, state-doubled scale
    expectedNet: 41488,
    tolerance: 300,
    source: "AEAT 2025 scale + SS bases (state-average proxy)",
  },
  {
    code: "PT",
    gross: 60000,
    // Computed from Lei 55-A/2025 table with SS-substituted deduction
    expectedNet: 37678,
    tolerance: 300,
    source: "Diário da República, Lei 55-A/2025",
  },
  {
    code: "NL",
    gross: 60000,
    // Official 2025 box-1 rates and credits, annual method
    expectedNet: 43713,
    tolerance: 300,
    source: "Belastingdienst 2025 parameters",
  },
  // Austria's whole curve rather than one point on it: the calculator takes a
  // tax year, so each of these is the BMF's own answer for 2025. They bracket
  // the Freigrenze on the 13th salary, both contribution ceilings, and three of
  // the four bands §67(1) taxes a special payment on.
  {
    code: "AT",
    gross: 17990,
    // Jahressechstel exactly €2,570, so the 13th and 14th salaries are not
    // taxed at all and this household owes nothing
    expectedNet: 15296,
    expectedTax: 0,
    expectedContributions: 2694,
    tolerance: 0.6,
    source: "BMF Brutto-Netto-Rechner 2025, Angestellter Wien",
  },
  {
    code: "AT",
    gross: 18000,
    // €10 further on, the Freigrenze is passed and the whole of the special
    // payments is charged — €95.30 of tax for €10 of gross, which is what a
    // Freigrenze is and an allowance is not
    expectedNet: 15209,
    expectedTax: 95,
    expectedContributions: 2696,
    tolerance: 0.6,
    source: "BMF Brutto-Netto-Rechner 2025, Angestellter Wien",
  },
  {
    code: "AT",
    gross: 60000,
    // both bases under the ceiling, so the employer pays the whole 29.57%
    expectedNet: 40947,
    expectedTax: 8297,
    expectedContributions: 10756,
    expectedEmployerCost: 77699,
    tolerance: 0.6,
    source: "BMF Brutto-Netto-Rechner 2025, Angestellter Wien (Dienstnehmer und Dienstgeber)",
  },
  {
    code: "AT",
    gross: 200000,
    // the 13th and 14th salaries come to 26,240.40 after their own
    // contributions, so 1,240.40 of them is past the 6% band and meets 27%;
    // on the other side the employer's social share has stopped at the ceiling
    // while the four levies beside it have not
    expectedNet: 119813,
    expectedTax: 63999,
    expectedContributions: 16188,
    expectedEmployerCost: 236060,
    tolerance: 0.6,
    source: "BMF Brutto-Netto-Rechner 2025, Angestellter Wien (Dienstnehmer und Dienstgeber)",
  },
  {
    code: "AT",
    gross: 400000,
    // and here into the fourth band at 35.75%
    expectedNet: 225952,
    expectedTax: 157860,
    expectedContributions: 16188,
    tolerance: 0.6,
    source: "BMF Brutto-Netto-Rechner 2025, Angestellter Wien",
  },
  {
    code: "AT",
    gross: 700000,
    // past §67(2)'s ceiling: 14,335.97 of the special payments falls out of the
    // fixed rates altogether and is taxed at the ordinary tariff instead
    expectedNet: 379998,
    expectedTax: 303814,
    expectedContributions: 16188,
    tolerance: 0.6,
    source: "BMF Brutto-Netto-Rechner 2025, Angestellter Wien",
  },
  // Czechia publishes no state calculator, so this is the best-attested third
  // party that takes a tax year. It agrees to the koruna wherever an annual
  // model and a monthly payroll can agree; where they cannot is §16(2), which
  // rounds a base down to whole hundreds once a year here and twelve times
  // there. That is worth a few koruna, and is the whole of the tolerance.
  {
    code: "CZ",
    gross: 240000,
    household: { children: 2 },
    // 5,160 Kč of tax survives the personal credit and meets 37,524 Kč of child
    // credit. The 32,364 Kč that does not fit is not lost — §35c(3) pays it
    // out, so the tax owed is negative and the net is above the gross.
    expectedNet: 244524,
    expectedTax: -32364,
    expectedContributions: 27840,
    expectedEmployerCost: 321120,
    tolerance: 15,
    source: "kalkulackacistemzdy.cz 2025, HPP (daňový bonus)",
  },
  {
    code: "CZ",
    gross: 360000,
    household: { children: 1 },
    // one child, and the credit still fits inside the tax — the other side of
    // the same threshold, which is what pins where the bonus starts
    expectedNet: 310284,
    expectedTax: 7956,
    expectedContributions: 41760,
    expectedEmployerCost: 481680,
    tolerance: 15,
    source: "kalkulackacistemzdy.cz 2025, HPP",
  },
  {
    code: "CZ",
    gross: 600000,
    expectedNet: 471240,
    expectedTax: 59160,
    expectedContributions: 69600,
    expectedEmployerCost: 802800,
    tolerance: 15,
    source: "kalkulackacistemzdy.cz 2025, HPP",
  },
  {
    code: "CZ",
    gross: 1800000,
    // past 36× the average wage, so the top 123,948 Kč meets 23% — and still
    // under the contribution ceiling, so both sides pay on the whole of it
    expectedNet: 1342116,
    expectedTax: 249084,
    expectedContributions: 208800,
    expectedEmployerCost: 2408400,
    tolerance: 15,
    source: "kalkulackacistemzdy.cz 2025, HPP (23% band)",
  },
  // Romania has no state calculator either, so this is Czechia's arrangement
  // again: the best third party that takes a tax year, with the statute kept
  // as the authority over it. It agrees to a few lei, and the few lei are a
  // monthly payroll rounding a tax to the leu twelve times where an annual
  // model rounds it once.
  {
    code: "RO",
    gross: 48600,
    // 4,050 a month, which is the minimum wage exactly: art. 62^1 takes 300 of
    // it out of the tax base and out of every contribution, and the personal
    // deduction is at the top of its table at 20% of the minimum wage
    expectedNet: 30888,
    expectedTax: 1956,
    expectedContributions: 15756,
    expectedEmployerCost: 49608,
    tolerance: 12,
    source: "calculator-salarii.ro 2025, salariu minim 4.050 lei",
  },
  {
    code: "RO",
    gross: 60000,
    // 5,000 a month is 950 above the minimum wage, so nineteen 50-lei bands
    // have taken 9.5 points off the 20% and the deduction is 425.25 a month
    expectedNet: 35604,
    expectedTax: 3396,
    expectedContributions: 21000,
    expectedEmployerCost: 61356,
    tolerance: 12,
    source: "calculator-salarii.ro 2025",
  },
  {
    code: "RO",
    gross: 120000,
    // past the minimum wage plus 2,000 the deduction is gone entirely, and
    // Romania becomes the flat 10% its headline advertises
    expectedNet: 70200,
    expectedTax: 7800,
    expectedContributions: 42000,
    expectedEmployerCost: 122700,
    tolerance: 12,
    source: "calculator-salarii.ro 2025",
  },
  {
    code: "PL",
    gross: 255600,
    // wynagrodzenia.pl full-year run, umowa o pracę 2025
    expectedNet: 158683,
    tolerance: 100,
    source: "wynagrodzenia.pl calculator",
  },
];

const checkAgainstSources = (
  title: string,
  employmentType: EmploymentType,
  set: Fixture[],
) =>
  describe(title, () => {
    for (const f of set) {
      const who = inWords(f.household);
      const named = `${f.regime ? `${f.code}:${f.regime}` : f.code}${f.taxYear ? ` ${f.taxYear}` : ""}`;
      it(`${named}: ${who}net on gross ${f.gross} within ±${f.tolerance} of ${f.expectedNet} (${f.source})`, () => {
        const r = calculate(
          ruleFor(f.code, employmentType, f.regime, f.taxYear),
          householdOf(f.gross, employmentType, f.household),
        );
        expect(Math.abs(r.netAnnual - f.expectedNet), "net").toBeLessThanOrEqual(f.tolerance);
        if (f.expectedTax !== undefined) {
          expect(Math.abs(r.incomeTax - f.expectedTax), "income tax").toBeLessThanOrEqual(
            f.tolerance,
          );
        }
        if (f.expectedContributions !== undefined) {
          const total = r.contributions.reduce((a, c) => a + c.amount, 0);
          expect(
            Math.abs(total - f.expectedContributions),
            "contributions",
          ).toBeLessThanOrEqual(f.tolerance);
        }
        if (f.expectedEmployerCost !== undefined) {
          expect(
            Math.abs((r.employerCostAnnual ?? 0) - f.expectedEmployerCost),
            "employer cost",
          ).toBeLessThanOrEqual(f.tolerance);
        }
      });
    }
  });

checkAgainstSources(
  "official calculator fixtures — single employee, no children",
  "employee",
  employeeFixtures,
);

// The set above pins one household at one income against a third party. These
// widen it to the shapes spec 001 asks for — a second and third income level,
// a married single-earner couple, and a household with children — and assert
// income tax and contributions alongside net, so a compensating pair of errors
// cannot hide inside a net that still looks right.
//
// Their expected values are worked from the statute rather than run through a
// national calculator, with the same caveat the self-employed set carries
// below. Calibration, though, is encouraging: at €60,000 single the same
// derivations land within €6 of the externally sourced nets for Spain,
// Portugal, the Netherlands and Poland, and the two that drift — Germany by
// €256, France by €216 — drift exactly where those rules already declare an
// approximation (the Vorsorgepauschale, the aggregate contribution rate). So
// treat a euro of movement here as a real change in behaviour, but not as
// evidence about the last euro of a real payslip.

const MARRIED: HouseholdShape = { maritalStatus: "married" };
const TWO_CHILDREN: HouseholdShape = { children: 2 };

const derivedEmployeeFixtures: Fixture[] = [
  // --- several income levels: the brackets either side of the reference case
  {
    code: "DE",
    gross: 30000,
    expectedNet: 21447,
    expectedTax: 2268,
    expectedContributions: 6285,
    tolerance: 0.6,
    source: "§32a EStG 2025 zone 2",
  },
  {
    code: "DE",
    gross: 100000,
    // above both contribution ceilings, so the marginal euro carries income tax only
    expectedNet: 59519,
    expectedTax: 23395,
    expectedContributions: 17086,
    tolerance: 0.6,
    source: "§32a EStG 2025 zone 4 + 2025 ceilings",
  },
  {
    code: "FR",
    gross: 30000,
    expectedNet: 22588,
    expectedTax: 1160,
    expectedContributions: 6252,
    tolerance: 0.6,
    source: "barème 2025, tranche à 11%",
  },
  {
    code: "FR",
    gross: 100000,
    expectedNet: 63913,
    expectedTax: 15247,
    expectedContributions: 20840,
    tolerance: 0.6,
    source: "barème 2025, tranche à 30%",
  },
  {
    code: "ES",
    gross: 30000,
    expectedNet: 23128,
    expectedTax: 4928,
    expectedContributions: 1944,
    tolerance: 0.6,
    source: "AEAT 2025 scale + average autonomic scale",
  },
  {
    code: "ES",
    gross: 100000,
    // past the €58,914 contribution ceiling, which is why contributions barely move
    expectedNet: 63953,
    expectedTax: 32229,
    expectedContributions: 3818,
    tolerance: 0.6,
    source: "AEAT 2025 scale + SS ceiling",
  },
  {
    code: "PT",
    gross: 30000,
    expectedNet: 21693,
    expectedTax: 5007,
    expectedContributions: 3300,
    tolerance: 0.6,
    source: "Lei 55-A/2025 scale",
  },
  {
    code: "PT",
    gross: 100000,
    expectedNet: 57220,
    expectedTax: 31780,
    expectedContributions: 11000,
    tolerance: 0.6,
    source: "Lei 55-A/2025 scale, top brackets",
  },
  {
    code: "NL",
    gross: 30000,
    // arbeidskorting is still building here; above ~€43k it starts withdrawing
    expectedNet: 27525,
    expectedTax: 2475,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "Belastingdienst 2025 box 1 + heffingskortingen",
  },
  {
    code: "NL",
    gross: 100000,
    expectedNet: 62264,
    expectedTax: 37736,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "Belastingdienst 2025 box 1, top rate",
  },
  {
    code: "PL",
    gross: 127800,
    expectedNet: 91080,
    expectedTax: 9273,
    expectedContributions: 27446,
    tolerance: 0.6,
    source: "skala podatkowa 2025, first bracket",
  },
  {
    code: "PL",
    gross: 426000,
    // over the 120,000 zł threshold and the ZUS pension ceiling both
    expectedNet: 256457,
    expectedTax: 95045,
    expectedContributions: 74498,
    tolerance: 0.6,
    source: "skala podatkowa 2025, 32% bracket + ZUS ceiling",
  },

  // --- Italy's two employment credits, which overlap between €20k and €40k.
  // The first country outside the launch six to be pinned here, because the
  // further credit the 2025 budget law added is a band of income where a wrong
  // model is wrong by a round thousand euro.
  //
  // An Italian fixture with no region named carries the surcharges at the
  // national mean, which is arithmetic over the Dipartimento delle Finanze's
  // tables rather than anything the statute says — countersign.test.ts states
  // that arithmetic. Everything else in these nets comes from the statute.
  {
    code: "IT",
    gross: 30000,
    // taxable 27,243.00 after 9.19% INPS; the further credit is flat here
    expectedNet: 23375.09,
    expectedTax: 3867.91,
    expectedContributions: 2757,
    tolerance: 0.6,
    source: "art. 11 + art. 13 TUIR, L. 207/2024 comma 6 (flat band)",
  },
  {
    code: "IT",
    gross: 22000,
    // taxable 19,978.20 — twenty-two euro short of the €20,000 the further
    // credit starts above, so it is the art. 13 credit alone down here
    expectedNet: 17614.02,
    expectedTax: 2364.18,
    expectedContributions: 2021.8,
    tolerance: 0.6,
    source: "L. 207/2024 comma 6 — nessuna ulteriore detrazione fino a 20.000 €",
  },
  {
    code: "IT",
    gross: 36000,
    // taxable 32,691.60, where both credits are tapering at once: art. 13 on
    // (50,000 − R)/22,000 and the further credit on (40,000 − R)/8,000
    expectedNet: 26298.89,
    expectedTax: 6392.71,
    expectedContributions: 3308.4,
    tolerance: 0.6,
    source: "art. 13 TUIR third band + L. 207/2024 comma 6 (taper)",
  },
  {
    code: "IT",
    gross: 44000,
    // taxable 39,956.40, forty-four euro short of where the further credit
    // runs out — €5.45 of the thousand is still standing
    expectedNet: 29283.87,
    expectedTax: 10672.53,
    expectedContributions: 4043.6,
    tolerance: 0.6,
    source: "L. 207/2024 comma 6 — 1.000 € × (40.000 − reddito) / 8.000",
  },
  {
    code: "IT",
    gross: 60000,
    // past €50,000 taxable, so neither credit is worth anything
    expectedNet: 37088.42,
    expectedTax: 17397.58,
    expectedContributions: 5514,
    tolerance: 0.6,
    source: "art. 11 TUIR three-band scale, no credits",
  },

  {
    code: "IT",
    gross: 60000,
    household: { region: "LOM" },
    // the addizionale regionale is a scale, not a rate: 1.23% to 15,000, then
    // 1.58%, 1.72% and 1.73%, which on a taxable 54,486 is 845.91 rather than
    // the 670.18 a flat bottom-band rate would charge
    expectedNet: 37135,
    expectedTax: 17351,
    expectedContributions: 5514,
    tolerance: 0.6,
    source: "Dipartimento delle Finanze, addizionale regionale Lombardia 2025",
  },
  {
    code: "IT",
    gross: 30000,
    household: { region: "LAZ" },
    // Lazio charges 1.73% on the whole of a taxable income at or under 28,000
    // rather than reading its own scale, which is worth €208 at the threshold
    expectedNet: 23240,
    expectedTax: 4003,
    expectedContributions: 2757,
    tolerance: 0.6,
    source: "Dipartimento delle Finanze, addizionale regionale Lazio 2025 (disposizioni particolari)",
  },

  {
    code: "IT",
    gross: 60000,
    household: { region: "CAM" },
    // Naples charges 1%, not the 0.8% that had been transcribed for it
    expectedNet: 36374,
    expectedTax: 18112,
    expectedContributions: 5514,
    tolerance: 0.6,
    source: "Dipartimento delle Finanze, addizionale comunale 2025 (Napoli)",
  },
  {
    code: "IT",
    gross: 25000,
    household: { region: "LOM" },
    // taxable 22,702.50, under Milan's €23,000 soglia di esenzione, so the
    // comunale is not charged at all — a cliff, not a threshold
    expectedNet: 20570,
    expectedTax: 2133,
    expectedContributions: 2298,
    tolerance: 0.6,
    source: "Dipartimento delle Finanze, addizionale comunale 2025 (Milano, esenzione)",
  },

  {
    code: "AT",
    gross: 30000,
    // assessed income 21,437.15, so the €790 Zuschlag has been withdrawn to
    // €635.83 — two points on the same line are what pin a linear taper, and
    // the second is the fixture below. The BMF calculator shows €1,319.86 of
    // tax here, higher by exactly that Zuschlag: an employer cannot apply it
    // month by month, so it comes back at the assessment, which is the year
    // this page is answering about.
    expectedNet: 24523,
    expectedTax: 684,
    expectedContributions: 4793,
    tolerance: 0.6,
    source: "§33(5) Z 3 EStG, Zuschlag zum Verkehrsabsetzbetrag (taper)",
  },
  {
    code: "AT",
    gross: 40000,
    // assessed income 27,958.28 — still inside the withdrawal band, because
    // what §33(5) measures is income after contributions and without the
    // 13th and 14th salaries, which reaches further up the gross than it looks.
    // Against the BMF's €3,324.30 this is short by €136.62, the Zuschlag again.
    expectedNet: 29641,
    expectedTax: 3188,
    expectedContributions: 7171,
    tolerance: 0.6,
    source: "§33(5) Z 3 EStG, Zuschlag zum Verkehrsabsetzbetrag (late taper)",
  },

  // §16(2) rounds a base down to whole hundreds before the rates touch it, so
  // 50 Kč of this salary is taxed at nothing at all. Worth 7.50 Kč, and here
  // because a rule nothing can fail is a rule nobody can rely on.
  {
    code: "CZ",
    gross: 600050,
    expectedNet: 471284,
    expectedTax: 59160,
    expectedContributions: 69606,
    expectedEmployerCost: 802867,
    tolerance: 0.6,
    source: "§16(2) ZDP (základ zaokrouhlený na celá sta Kč dolů)",
  },

  // Czechia above the maximum assessment base, which is the one thing the
  // third-party calculator above cannot show: it charges 7.1% on every koruna
  // however large, where §15a stops the base at 48× the average wage. On this
  // salary that is worth 54,333.74 Kč to the worker and 189,785.47 Kč to the
  // employer, and the ceiling is reached at 2,234,736 Kč — inside the range
  // this product answers about, not off at the edge of it.
  {
    code: "CZ",
    gross: 3000000,
    expectedNet: 2181258,
    expectedTax: 525076,
    expectedContributions: 293666,
    expectedEmployerCost: 3824215,
    tolerance: 0.6,
    source: "§15a zákona 589/1992 Sb. (maximální vyměřovací základ) + §16 ZDP",
  },

  // Ireland has no state calculator to check against, so these are worked from
  // the statute and from Revenue's own published rate charts. The two low
  // incomes are here because that is where PRSI stops being a flat rate: it is
  // charged by the week, nothing at all up to €352 of it, and only tapered back
  // over the €72 above that.
  {
    code: "IE",
    gross: 15000,
    // €288.46 a week, under the threshold, so no PRSI at all — where a flat
    // 4.125% on the year would have taken €618.75
    expectedNet: 14880,
    expectedTax: 0,
    expectedContributions: 120,
    expectedEmployerCost: 16339,
    tolerance: 0.6,
    source: "PRSI Class A0 2025 (no employee PRSI to €352 a week) + USC bands",
  },
  {
    code: "IE",
    gross: 20000,
    // €384.62 a week is inside subclass AX, where the €12 weekly credit is
    // two thirds spent — €6.56 of it left, and the charge is on the whole pay
    expectedNet: 19297,
    expectedTax: 0,
    expectedContributions: 703,
    expectedEmployerCost: 21785,
    tolerance: 0.6,
    source: "PRSI Class AX 2025 (tapered credit) + USC bands",
  },
  {
    code: "IE",
    gross: 60000,
    // the reference case: €44,000 at 20% and the rest at 40%, less €4,000 of
    // credits, with the employer over the €527 weekly threshold
    expectedNet: 44979,
    expectedTax: 11200,
    expectedContributions: 3821,
    expectedEmployerCost: 66705,
    tolerance: 0.6,
    source: "Revenue tax rate charts 2025 + PRSI Class A1",
  },
  // Belgium is derived rather than run through Tax-Calc, which is behind a
  // form this cannot drive. Every parameter is the aanslagjaar 2026 indexed
  // amount the FOD publishes, and the arithmetic is art. 130 and art. 134.
  {
    code: "BE",
    gross: 60000,
    // the lump-sum professional expenses are capped long before this, so
    // €46,228 meets the scale and the €10,910 tax-free sum is relieved at 25%
    expectedNet: 36907,
    expectedTax: 15251,
    expectedContributions: 7842,
    expectedEmployerCost: 75000,
    tolerance: 0.6,
    source: "Geïndexeerde bedragen aj. 2026 + art. 130 WIB92, 7.5% average surcharge",
  },
  {
    code: "BE",
    gross: 18000,
    household: { children: 2 },
    // the tax is too small to use the allowance the children put there, and
    // art. 134 §3 hands the unused part back — €550 a child, which is the cap
    // rather than the €1,267 that went unused
    expectedNet: 16747,
    expectedTax: -1100,
    expectedContributions: 2353,
    tolerance: 0.6,
    source: "art. 134 §3 WIB92 (terugbetaalbaar belastingkrediet, €550 per kind)",
  },
  // Sweden's two big reliefs are piecewise-linear functions of the price base
  // amount, and the model now runs them as the statute writes them. Four
  // published figures fall out of that and are pinned by these fixtures: the
  // grundavdrag at 24,900 low, 45,300 at its plateau and 17,300 high, and the
  // brytpunkt at 643,100 — which is the skiktgräns plus the high-income
  // grundavdrag, and is why the state tax has to be charged after it.
  {
    code: "SE",
    gross: 50000,
    // under 0.91 price base amounts the jobbskatteavdrag is the whole municipal
    // tax by construction — 67 kap. 7 § makes its first band literally income
    // less the grundavdrag, times the rate — so Sweden charges nothing at all
    expectedNet: 50000,
    expectedTax: 0,
    expectedContributions: 0,
    expectedEmployerCost: 65710,
    tolerance: 0.6,
    source: "67 kap. 7 § IL, första bandet (skattereduktionen är hela kommunalskatten)",
  },
  {
    code: "SE",
    gross: 100000,
    // the grundavdrag here is 33,300, not the 45,300 plateau: it is still
    // climbing a fifth of every krona between 0.99 and 2.72 price base amounts
    expectedNet: 90970,
    expectedTax: 9030,
    expectedContributions: 0,
    expectedEmployerCost: 131420,
    tolerance: 0.6,
    source: "63 kap. 3 § och 67 kap. 7 § IL, prisbasbelopp 58 800",
  },
  {
    code: "SE",
    gross: 250000,
    expectedNet: 208648,
    expectedTax: 41352,
    expectedContributions: 0,
    expectedEmployerCost: 328550,
    tolerance: 0.6,
    source: "63 kap. 3 § och 67 kap. 7 § IL (avtrappat grundavdrag)",
  },
  {
    code: "SE",
    gross: 500000,
    // past 8.08 price base amounts, so the jobbskatteavdrag has reached its
    // ceiling of 47,296 at the average municipal rate — and no longer falls
    // away again, the withdrawal having been abolished for 2025
    expectedNet: 392352,
    expectedTax: 107648,
    expectedContributions: 0,
    expectedEmployerCost: 657100,
    tolerance: 0.6,
    source: "67 kap. 7 § IL (avtrappningen avskaffad från 2025)",
  },
  {
    code: "SE",
    gross: 800000,
    // over the brytpunkt: taxable income is 782,700 and the 20% state tax is
    // charged on the 156,900 of it above the skiktgräns, not on gross
    expectedNet: 563742,
    expectedTax: 236258,
    expectedContributions: 0,
    expectedEmployerCost: 1051360,
    tolerance: 0.6,
    source: "65 kap. 5 § IL (statlig skatt på beskattningsbar förvärvsinkomst)",
  },
  // Denmark, worked from personskatteloven and the Skattestyrelsen rate table.
  // The ligningsmæssige fradrag — employment, job and lone parent — reach the
  // municipality's base and stop there; the bottom and top-bracket taxes are
  // charged on personal income, which is why the two bases differ.
  {
    code: "DK",
    gross: 500000,
    // employment allowance at its 55,600 ceiling, job allowance at its 2,900
    expectedNet: 323238,
    expectedTax: 136762,
    expectedContributions: 40000,
    expectedEmployerCost: 502376,
    tolerance: 0.6,
    source: "Skattestyrelsen satser 2025 + §§6-7 personskatteloven",
  },
  {
    code: "DK",
    gross: 800000,
    // over the top-bracket threshold, and the skatteloft bites: 25.068 + 12.01
    // + 15 comes to 52.078%, so the top rate gives way by 0.008 points
    expectedNet: 478283,
    expectedTax: 257717,
    expectedContributions: 64000,
    tolerance: 0.6,
    source: "§19 personskatteloven (nedslag for skatteloft, 52,07 %)",
  },
  // Bulgaria: one rate, and everything that matters is in the bounds around the
  // insurable income the contributions are charged on.
  {
    code: "BG",
    gross: 24000,
    // under the ceiling, so the flat picture holds: 13.78% off, 10% of what is
    // left, and the employer's 18.92% on the whole of it
    expectedNet: 18624,
    expectedTax: 2069,
    expectedContributions: 3307,
    expectedEmployerCost: 28541,
    tolerance: 0.6,
    source: "НАП осигурителни вноски 2025 + чл. 48 ЗДДФЛ",
  },
  {
    code: "BG",
    gross: 60000,
    // over the 49,560 maximum insurable income — which stops the employer's
    // contribution as well as the employee's, and was not stopping it before
    expectedNet: 47854,
    expectedTax: 5317,
    expectedContributions: 6829,
    expectedEmployerCost: 69377,
    tolerance: 0.6,
    source: "Максимален осигурителен доход 4 130 лв./месец от 1 април 2025",
  },
  // Estonia's one interesting band is the taper, which is read off the salary
  // itself rather than off the salary after contributions — aastatulu is the
  // income, and the unemployment premium and pension contribution are
  // deductions from it rather than exclusions.
  {
    code: "EE",
    gross: 12000,
    // under €14,400, so the whole €7,848 exemption stands
    expectedNet: 10750,
    expectedTax: 818,
    expectedContributions: 432,
    expectedEmployerCost: 16056,
    tolerance: 0.6,
    source: "TuMS § 23 (maksuvaba tulu 7 848 €) + 22% määr",
  },
  {
    code: "EE",
    gross: 20000,
    // inside the taper: €3,779 of exemption left, not the €4,302 a reading
    // taken after the 3.6% of contributions would have given
    expectedNet: 15870,
    expectedTax: 3410,
    expectedContributions: 720,
    expectedEmployerCost: 26760,
    tolerance: 0.6,
    source: "TuMS § 23 lg 2 (7 848 – 7 848 ÷ 10 800 × (aastatulu – 14 400))",
  },
  {
    code: "EE",
    gross: 60000,
    // past €25,200 the exemption is gone and Estonia is the flat 22% it says
    expectedNet: 45115,
    expectedTax: 12725,
    expectedContributions: 2160,
    expectedEmployerCost: 80280,
    tolerance: 0.6,
    source: "TuMS § 4 (22%) + töötuskindlustus 1,6% ja kogumispension 2%",
  },
  // Iceland, worked from lög nr. 90/2003 § 66 and the Skatturinn rate table.
  // The published withholding percentages — 31.49%, 37.99%, 46.29% — are the
  // state band plus the average útsvar, so these fixtures check the split as
  // well as the total.
  {
    code: "IS",
    gross: 2000000,
    // the persónuafsláttur is larger than the whole computed tax, so an
    // Icelandic salary at this level pays nothing but the 4% pension
    expectedNet: 1920000,
    expectedTax: 0,
    expectedContributions: 80000,
    expectedEmployerCost: 2357000,
    tolerance: 0.6,
    source: "Skatturinn — persónuafsláttur 824.288 kr. 2025",
  },
  {
    code: "IS",
    gross: 6000000,
    // just into the second band: 95,940 kr of the base meets 23.05% + útsvar
    expectedNet: 4764228,
    expectedTax: 995772,
    expectedContributions: 240000,
    expectedEmployerCost: 7071000,
    tolerance: 0.6,
    source: "Skatturinn — skattþrep í staðgreiðslu 2025",
  },
  {
    code: "IS",
    gross: 12000000,
    expectedNet: 8336004,
    expectedTax: 3183996,
    expectedContributions: 480000,
    expectedEmployerCost: 14142000,
    tolerance: 0.6,
    source: "Skatturinn — skattþrep í staðgreiðslu 2025 + meðalútsvar 14,94%",
  },
  {
    code: "IS",
    gross: 20000000,
    // and into the third band, where the combined rate is 46.29%
    expectedNet: 12824598,
    expectedTax: 6375402,
    expectedContributions: 800000,
    expectedEmployerCost: 23570000,
    tolerance: 0.6,
    source: "lög nr. 90/2003 § 66 (þriðja þrep) + meðalútsvar 14,94%",
  },
  // --- married single-earner: each country's joint mechanism, or its absence
  {
    code: "DE",
    gross: 60000,
    household: MARRIED,
    // Ehegattensplitting: twice the tax on half, so the tax is always even
    expectedNet: 42576,
    expectedTax: 4854,
    expectedContributions: 12570,
    tolerance: 0.6,
    source: "§32a Abs. 5 EStG (Splittingverfahren)",
  },
  {
    code: "FR",
    gross: 60000,
    household: MARRIED,
    // quotient familial: 2 parts, and the 10% abatement cap doubles
    expectedNet: 45177,
    expectedTax: 2319,
    expectedContributions: 12504,
    tolerance: 0.6,
    source: "quotient familial, 2 parts",
  },
  {
    code: "ES",
    gross: 60000,
    household: MARRIED,
    // joint filing: the €3,400 reduction and a doubled personal minimum
    expectedNet: 43800,
    expectedTax: 12382,
    expectedContributions: 3818,
    tolerance: 0.6,
    source: "tributación conjunta, reducción 3.400 €",
  },
  {
    code: "PT",
    gross: 60000,
    household: MARRIED,
    // quociente conjugal: taxable income halved, taxed, doubled
    expectedNet: 42656,
    expectedTax: 10744,
    expectedContributions: 6600,
    tolerance: 0.6,
    source: "quociente conjugal, art. 69.º CIRS",
  },
  {
    code: "NL",
    gross: 60000,
    household: MARRIED,
    // box 1 is individual — marrying a non-earner changes nothing at all
    expectedNet: 43713,
    expectedTax: 16287,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "Belastingdienst 2025 — individual taxation",
  },
  {
    code: "PL",
    gross: 255600,
    household: MARRIED,
    // wspólne rozliczenie: half the base taxed twice, so the free amount counts twice
    expectedNet: 181800,
    expectedTax: 18907,
    expectedContributions: 54893,
    tolerance: 0.6,
    source: "wspólne rozliczenie małżonków",
  },

  {
    code: "RO",
    gross: 60000,
    household: MARRIED,
    // A spouse of no income of their own is a dependant under art. 77(3), and a
    // dependant moves the whole deduction table up one column: 25% at the
    // minimum wage instead of 20%, less the same 9.5 points this income has
    // already spent, so 627.75 a month rather than 425.25.
    expectedNet: 35853,
    expectedTax: 3147,
    expectedContributions: 21000,
    tolerance: 0.6,
    source: "art. 77 alin. (2)-(3) Cod fiscal (persoană în întreținere)",
  },

  {
    code: "IE",
    gross: 60000,
    household: MARRIED,
    // joint assessment: the band goes from €44,000 to €53,000 and the personal
    // credit doubles, with no home carer credit because there is no child
    expectedNet: 48779,
    expectedTax: 7400,
    expectedContributions: 3821,
    tolerance: 0.6,
    source: "Revenue tax rate charts 2025 — married, one income",
  },
  {
    code: "IE",
    gross: 60000,
    household: { maritalStatus: "married", spouseGrossAnnual: 6000 },
    // s.472(4): the second earner's PAYE credit is a fifth of €6,000 rather
    // than the full €2,000 — the only household shape where that cap bites,
    // since below €10,000 the personal credit has already cancelled the tax
    expectedNet: 54779,
    expectedTax: 7400,
    expectedContributions: 3821,
    tolerance: 0.6,
    source: "s.472(4) TCA 1997 (employee credit capped at 20% of emoluments)",
  },

  {
    code: "BE",
    gross: 60000,
    household: MARRIED,
    // quotient conjugal: 30% of €46,228 is more than the aj. 2026 cap, so
    // €13,460 crosses to the spouse and is taxed from the bottom of the scale
    // in their hands, with their own €10,910 allowance over it
    expectedNet: 42733,
    expectedTax: 9425,
    expectedContributions: 7842,
    tolerance: 0.6,
    source: "art. 88 WIB92 (huwelijksquotiënt, maximaal €13.460 aj. 2026)",
  },

  {
    code: "DK",
    gross: 500000,
    household: MARRIED,
    // §5A kildeskatteloven: the spouse's whole 51,600 personfradrag is unused
    // and passes over, worth the municipal and bottom rates together
    expectedNet: 342370,
    expectedTax: 117630,
    expectedContributions: 40000,
    tolerance: 0.6,
    source: "§5A kildeskatteloven (overførsel af uudnyttet personfradrag)",
  },

  {
    code: "IS",
    gross: 12000000,
    household: MARRIED,
    // the spouse's whole 824,288 kr credit transfers, which is the only thing
    // marriage changes about an Icelandic assessment
    expectedNet: 9160292,
    expectedTax: 2359708,
    expectedContributions: 480000,
    tolerance: 0.6,
    source: "lög nr. 90/2003 § 67 (millifærsla persónuafsláttar)",
  },

  // --- two children: allowances, credits, parts and quotients
  {
    code: "DE",
    gross: 60000,
    household: TWO_CHILDREN,
    // Kinderfreibetrag: €9,600 per child between two parents, so €4,800 each.
    // A single filer takes that half — the transfer of the other parent's
    // share, and the Günstigerprüfung against Kindergeld, are not modeled.
    expectedNet: 41175,
    expectedTax: 6255,
    expectedContributions: 12570,
    tolerance: 0.6,
    source: "Kinderfreibetrag 2025, half share (§32 Abs. 6 EStG)",
  },
  {
    code: "FR",
    gross: 60000,
    household: TWO_CHILDREN,
    // two half-parts take a single parent to 2 parts — the same quotient a
    // childless couple gets, which is why this matches the married case above.
    // The plafonnement that would claw part of this back is not modeled.
    expectedNet: 45177,
    expectedTax: 2319,
    expectedContributions: 12504,
    tolerance: 0.6,
    source: "quotient familial, 2 parts (plafonnement not modeled)",
  },
  {
    code: "ES",
    gross: 60000,
    household: TWO_CHILDREN,
    // mínimo por descendientes: €2,400 then €2,700, relieved at scale rates
    expectedNet: 42457,
    expectedTax: 13725,
    expectedContributions: 3818,
    tolerance: 0.6,
    source: "mínimo por descendientes, art. 58 LIRPF",
  },
  {
    code: "PT",
    gross: 60000,
    household: TWO_CHILDREN,
    // a flat €600 credit per child against the tax, not the base
    expectedNet: 38878,
    expectedTax: 14522,
    expectedContributions: 6600,
    tolerance: 0.6,
    source: "dedução por dependente, 600 € each",
  },
  {
    code: "NL",
    gross: 60000,
    household: TWO_CHILDREN,
    // children reach Dutch households through benefits, not income tax
    expectedNet: 43713,
    expectedTax: 16287,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "Belastingdienst 2025 — no child effect in box 1",
  },
  {
    code: "PL",
    gross: 255600,
    household: TWO_CHILDREN,
    // ulga na dzieci: 1,112.04 zł each, capped at the tax due
    expectedNet: 160913,
    expectedTax: 39794,
    expectedContributions: 54893,
    tolerance: 0.6,
    source: "ulga prorodzinna 2025",
  },
  {
    code: "RO",
    gross: 60000,
    household: TWO_CHILDREN,
    // Romania counts children twice over: two dependants take the base
    // percentage to 30%, and art. 77(6)(b) adds a flat 100 lei a month for each
    // child at school on top of the table — 830.25 plus 200.
    expectedNet: 36336,
    expectedTax: 2664,
    expectedContributions: 21000,
    tolerance: 0.6,
    source: "art. 77 alin. (2) și (6) lit. b) Cod fiscal",
  },
  {
    code: "IE",
    gross: 60000,
    household: TWO_CHILDREN,
    // a lone parent gets the Single Person Child Carer Credit and, with it, a
    // band €4,000 wider — two halves of one relief, and worth €2,700 together
    expectedNet: 47679,
    expectedTax: 8500,
    expectedContributions: 3821,
    tolerance: 0.6,
    source: "s.462B TCA 1997 (SPCCC €1,900 and the €4,000 band increase)",
  },
  {
    code: "IE",
    gross: 60000,
    household: { maritalStatus: "married", children: 2 },
    // the Home Carer Credit, which a couple may take instead of the band their
    // second income buys and not as well as it. With no second income there is
    // no band to weigh it against, so it is simply worth €1,950.
    expectedNet: 50729,
    expectedTax: 5450,
    expectedContributions: 3821,
    tolerance: 0.6,
    source: "s.466A TCA 1997 (Home Carer Tax Credit €1,950)",
  },
  {
    code: "IE",
    gross: 60000,
    household: { maritalStatus: "married", children: 2, spouseGrossAnnual: 5000 },
    // and here the choice is live. A second income of €5,000 buys €5,000 of
    // band, worth €1,000; the credit is worth its full €1,950 because the
    // carer is under the income limit. The couple takes the credit, and the
    // €950 between the two is the whole of what s.466A(6) is deciding.
    expectedNet: 54729,
    expectedTax: 6450,
    expectedContributions: 3821,
    tolerance: 0.6,
    source: "s.466A(6) TCA 1997 (home carer credit or the second-earner band, not both)",
  },
  {
    code: "BE",
    gross: 60000,
    household: TWO_CHILDREN,
    // a lone parent gets the children's €5,110 and art. 133's own €1,980 on
    // top, which takes the tax-free sum to €18,000 — past the first bracket,
    // so the last €1,680 of it is relieved at 40% and not 25%
    expectedNet: 39083,
    expectedTax: 13075,
    expectedContributions: 7842,
    tolerance: 0.6,
    source: "art. 132-134 WIB92 (toeslagen kinderen + alleenstaande met kinderen)",
  },
  {
    code: "BE",
    gross: 60000,
    household: { children: 3 },
    // three children put €11,440 on top of the €10,910, and art. 133 another
    // €1,980 for the parent being taxed alone. Art. 134 §3 charges the whole
    // €24,330 against the brackets from the bottom, so €8,010 of it is worth
    // 40% — €1,292 of tax that a flat reading at the lowest rate misses.
    expectedNet: 41805,
    expectedTax: 10353,
    expectedContributions: 7842,
    tolerance: 0.6,
    source: "art. 134 §3 WIB92 (aanrekening op de opeenvolgende inkomensschijven)",
  },
  {
    code: "BE",
    gross: 60000,
    household: { maritalStatus: "married", children: 2 },
    // art. 134 §2 puts the children's supplement on the spouse with the higher
    // income and on that one only. Giving it to both, as a household-level
    // reading would, is worth €685 that no Belgian couple receives.
    expectedNet: 44106,
    expectedTax: 8052,
    expectedContributions: 7842,
    tolerance: 0.6,
    source: "art. 134 §2 WIB92 (toeslagen bij voorrang op het hoogste inkomen)",
  },
  {
    code: "DK",
    gross: 500000,
    household: TWO_CHILDREN,
    // the extra employment allowance for a parent bringing children up alone,
    // 11.5% to a ceiling of 48,300 — the only thing children change in a
    // Danish assessment, and it was not modeled at all before
    expectedNet: 335346,
    expectedTax: 124654,
    expectedContributions: 40000,
    tolerance: 0.6,
    source: "§9 J stk. 2 ligningsloven (ekstra beskæftigelsesfradrag, enlige forsørgere)",
  },
  {
    code: "BG",
    gross: 60000,
    household: TWO_CHILDREN,
    // 12,000 lv comes straight off the annual base, so two children are worth
    // exactly 1,200 lv of tax whatever the income
    expectedNet: 49054,
    expectedTax: 4117,
    expectedContributions: 6829,
    tolerance: 0.6,
    source: "чл. 22в ЗДДФЛ (данъчно облекчение за деца, 12 000 лв. за две)",
  },
  // Lithuania's three corners: the band where the tax-exempt amount is still
  // shrinking, the income where it has gone, and the point past both ceilings
  // — where the 12.52% social insurance has stopped and the 6.98% health
  // contribution has not, which is the asymmetry a single 19.5% rate hides.
  {
    code: "LT",
    gross: 18000,
    // NPD = 747 - 0.49 x (1,500 - 1,038) = 520.62 a month, so 6,247.44 of the
    // year is exempt and 11,752.56 meets the 20% rate
    expectedNet: 12139,
    expectedTax: 2351,
    expectedContributions: 3510,
    tolerance: 0.6,
    source: "GPMĮ 20 str. (NPD formulė 2025 m.) + Sodra 2025 m. tarifai",
  },
  {
    code: "LT",
    gross: 60000,
    // €5,000 a month is past €2,864.22, so there is no exempt amount left and
    // the whole 19.5% and 20% fall on the gross
    expectedNet: 36300,
    expectedTax: 12000,
    expectedContributions: 11700,
    expectedEmployerCost: 61062,
    tolerance: 0.6,
    source: "GPMĮ 6 str. 1 d. + Sodra 2025 m. tarifai (VSD 12,52%, PSD 6,98%, darbdavio 1,77%)",
  },
  {
    code: "LT",
    gross: 150000,
    // 60 VDU is €126,532.80: VSD stops there at 15,841.91 while PSD runs on the
    // whole 150,000, and the 23,467.20 above the same threshold meets 32%
    expectedNet: 90872,
    expectedTax: 32816,
    expectedContributions: 26312,
    tolerance: 0.6,
    source: "GPMĮ 6 str. 1 d. (32% virš 60 VDU) + Sodra 2025 m. įmokų „lubos“",
  },
  // Latvia on both sides of a ceiling that only the employer feels. The 2025
  // reform is what these pin: one flat non-taxable minimum instead of a taper,
  // two rates instead of three, and 10.5% withheld from the employee all the
  // way up.
  {
    code: "LV",
    gross: 60000,
    // 6,300 of contributions and 6,120 of non-taxable minimum leave 47,580 at
    // 25.5%
    expectedNet: 41567,
    expectedTax: 12133,
    expectedContributions: 6300,
    expectedEmployerCost: 74154,
    tolerance: 0.6,
    source: "IIN likums 15. p. (25,5%) + VSAOI 10,5% + neapliekamais minimums 510 EUR/mēn.",
  },
  {
    code: "LV",
    gross: 30000,
    household: TWO_CHILDREN,
    // two dependants are €6,000 a year on top of the €6,120, so €12,120 of the
    // base is gone before the rate touches it
    expectedNet: 23094,
    expectedTax: 3756,
    expectedContributions: 3150,
    tolerance: 0.6,
    source: "IIN likums 13. p. 1. d. 1) apakšp. — 250 EUR mēnesī par apgādājamo",
  },
  {
    code: "LV",
    gross: 150000,
    // past €105,300: the employee's 10.5% carries on as solidarity tax on the
    // whole 150,000, while the employer's 23.59% stops and the 14.5% left of
    // the 25% solidarity rate takes over
    expectedNet: 99865,
    expectedTax: 34385,
    expectedContributions: 15750,
    expectedEmployerCost: 181322,
    tolerance: 0.6,
    source: "Solidaritātes nodokļa likums 6. p. (25%) + IIN 33% virš 105 300 EUR",
  },
  // Slovakia's two tapers and its one ceiling. The allowance and the child
  // bonus both start shrinking within €314 of each other, so the middle of the
  // Slovak curve is where three of these four sit.
  {
    code: "SK",
    gross: 30000,
    // tax base 25,980 is €554 past the threshold, so the allowance is
    // 12,110.36 - 6,495 = 5,615.36 rather than the full 5,753.79
    expectedNet: 22111,
    expectedTax: 3869,
    expectedContributions: 4020,
    tolerance: 0.6,
    source: "§11 ods. 2 písm. b) zákona č. 595/2003 Z. z. — 12 110,36 − (ZD / 4)",
  },
  {
    code: "SK",
    gross: 30000,
    household: TWO_CHILDREN,
    // €2,400 of bonus less a tenth of the €240 by which the base passes
    // €25,740, so €2,376 — and well under the 36% of base two children cap it at
    expectedNet: 24487,
    expectedTax: 1493,
    expectedContributions: 4020,
    tolerance: 0.6,
    source: "§33 ods. 8 zákona č. 595/2003 Z. z. — zníženie o 1/10 zo základu dane nad 25 740 €",
  },
  {
    code: "SK",
    gross: 60000,
    // past €48,441.43 of tax base: no allowance left and 3,518.57 of it at 25%
    expectedNet: 41876,
    expectedTax: 10084,
    expectedContributions: 8040,
    expectedEmployerCost: 81720,
    tolerance: 0.6,
    source: "§15 zákona č. 595/2003 Z. z. (19/25%) + sadzby poistného 2025",
  },
  {
    code: "SK",
    gross: 250000,
    // above eleven average wages the 9.4% social contribution has stopped at
    // 17,743.44 while the 4% health contribution runs on the whole 250,000 —
    // and the employer's 24.4% stops where its 11.8% does not
    expectedNet: 169599,
    expectedTax: 52658,
    expectedContributions: 27743,
    expectedEmployerCost: 325557,
    tolerance: 0.6,
    source: "Sociálna poisťovňa — maximálny vymeriavací základ 15 730 € mesačne v roku 2025",
  },
  // Slovenia through all five bands and both of its flat health charges. The
  // low-income fixture is the one that matters most: the increased general
  // allowance is the steepest thing in the Slovenian curve and nothing else
  // here would catch a mistranscribed coefficient.
  {
    code: "SI",
    gross: 15000,
    // €15,000 is under €16,832, so the allowance is 5,260 + (19,736.99 −
    // 1.17259 × 15,000) = 7,408.14 and only 4,126.86 meets the 16% band
    expectedNet: 10429,
    expectedTax: 660,
    expectedContributions: 3911,
    tolerance: 0.6,
    source: "Pravilnik (Ur. l. RS 108/24) — povečana splošna olajšava za leto 2025",
  },
  {
    code: "SI",
    gross: 30000,
    household: TWO_CHILDREN,
    // the first two children are worth 2,838.30 and 3,085.52 — added, not
    // averaged, which is what the statute's per-child table means
    expectedNet: 20455,
    expectedTax: 2169,
    expectedContributions: 7376,
    tolerance: 0.6,
    source: "ZDoh-2 114. člen — posebna olajšava za vzdrževane otroke, zneski za 2025",
  },
  {
    code: "SI",
    gross: 60000,
    // 23.1% of contributions and a flat €5,260 leave 40,880, which reaches the
    // third band; the €446.04 health charge comes off the net after the tax
    expectedNet: 35021,
    expectedTax: 10673,
    expectedContributions: 14306,
    expectedEmployerCost: 70260,
    tolerance: 0.6,
    source: "FURS — lestvica za odmero dohodnine za leto 2025 + stopnje prispevkov od 1. 7. 2025",
  },
  {
    code: "SI",
    gross: 120000,
    // into the 50% band, which starts at €78,016.32 of tax base — there is no
    // ceiling on the contributions on the way there
    expectedNet: 62974,
    expectedTax: 28860,
    expectedContributions: 28166,
    expectedEmployerCost: 140520,
    tolerance: 0.6,
    source: "FURS — lestvica za odmero dohodnine za leto 2025, peti razred",
  },
  // Croatia with the surtax gone and the rates local: the same household under
  // the statutory pair and under Zagreb's, then the low-pay relief and the
  // children's coefficients, then both ceilings at once.
  {
    code: "HR",
    gross: 60000,
    // €40,800 of base at the statutory 20%, since no local decision was taken
    // in most of the country
    expectedNet: 39840,
    expectedTax: 8160,
    expectedContributions: 12000,
    expectedEmployerCost: 69900,
    tolerance: 0.6,
    source: "Zakon o porezu na dohodak čl. 19 — zadane stope 20% i 30%",
  },
  {
    code: "HR",
    gross: 60000,
    household: { region: "ZG" },
    // the same base in Zagreb, which set its rates at the top of the band the
    // statute allows a city of its size
    expectedNet: 38616,
    expectedTax: 9384,
    expectedContributions: 12000,
    tolerance: 0.6,
    source: "NN 28/2025 — Odluka o visini poreznih stopa Grada Zagreba (23% / 33%)",
  },
  {
    code: "HR",
    gross: 12000,
    // €1,000 a month: the first-pillar base is cut by €150 a month, so the
    // pension contribution is 2,130 rather than the flat 2,400
    expectedNet: 9336,
    expectedTax: 534,
    expectedContributions: 2130,
    tolerance: 0.6,
    source: "Zakon o doprinosima — umanjenje mjesečne osnovice za I. stup, do 300 € do 1.300 € plaće",
  },
  {
    code: "HR",
    gross: 24000,
    household: TWO_CHILDREN,
    // coefficients 0.5 and 0.7 on top of the basic 1.0 make the allowance
    // €1,320 a month — more than half of this salary
    expectedNet: 18528,
    expectedTax: 672,
    expectedContributions: 4800,
    tolerance: 0.6,
    source: "Zakon o porezu na dohodak čl. 14 — koeficijenti osobnog odbitka za djecu",
  },
  {
    code: "HR",
    gross: 150000,
    // past both: the pension base stops at €129,456 while the €60,000 threshold
    // puts the rest of the base on the higher rate
    expectedNet: 95036,
    expectedTax: 29073,
    expectedContributions: 25891,
    expectedEmployerCost: 174750,
    tolerance: 0.6,
    source: "Naredba NN 137/2024 — najviša godišnja osnovica 129.456,00 €",
  },
  // Hungary, where the only progressive thing in the system is the family
  // allowance. The third of these is the one worth having: three children on an
  // ordinary wage pay neither income tax nor social insurance, because the
  // allowance the tax base could not absorb is spent against the contribution.
  {
    code: "HU",
    gross: 12000000,
    // one flat 15% on the gross and 18.5% beside it, with nothing taken off
    // either
    expectedNet: 7980000,
    expectedTax: 1800000,
    expectedContributions: 2220000,
    expectedEmployerCost: 13560000,
    tolerance: 0.6,
    source: "1995. évi CXVII. tv. 8. § (szja 15%) + 2019. évi CXXII. tv. (tb-járulék 18,5%)",
  },
  {
    code: "HU",
    gross: 12000000,
    household: TWO_CHILDREN,
    // 200,000 Ft a month for each of two children is 4,800,000 off the base,
    // worth exactly 30,000 Ft of tax a month each
    expectedNet: 8700000,
    expectedTax: 1080000,
    expectedContributions: 2220000,
    tolerance: 0.6,
    source: "1995. évi CXVII. tv. 29/A. § — családi kedvezmény 2025. július 1-től",
  },
  {
    code: "HU",
    gross: 3600000,
    household: { children: 3 },
    // 11,880,000 Ft of allowance against 3,600,000 Ft of pay: the tax base is
    // gone and the 8,280,000 left over is worth more against the contribution
    // than the contribution itself, so this household pays nothing
    expectedNet: 3600000,
    expectedTax: 0,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "2019. évi CXXII. tv. 34. § — családi járulékkedvezmény, a járulék erejéig",
  },
  // Greece: the credit while it is still shrinking, the children that raise it,
  // the income where it has run out, and the ceiling above that.
  {
    code: "GR",
    gross: 30000,
    // taxable 25,989.90 is 13,989.90 past €12,000, so €279.80 of the €777 is
    // gone and €497.20 is set against a €4,777.17 bill
    expectedNet: 21710,
    expectedTax: 4280,
    expectedContributions: 4010,
    expectedEmployerCost: 36537,
    tolerance: 0.6,
    source: "άρθρα 15 και 16 ν. 4172/2013 — κλίμακα και μείωση φόρου",
  },
  {
    code: "GR",
    gross: 30000,
    household: TWO_CHILDREN,
    // two children raise the credit to €1,120 before the same €279.80 comes
    // off it — the reduction is on income, not on the number of children
    expectedNet: 22053,
    expectedTax: 3937,
    expectedContributions: 4010,
    tolerance: 0.6,
    source: "άρθρο 16 ν. 4172/2013 — μείωση φόρου με δύο εξαρτώμενα τέκνα",
  },
  {
    code: "GR",
    gross: 60000,
    // the credit is exhausted before this income: €777 less €799.60 is nothing
    // rather than a negative, and the whole 44% band bill stands
    expectedNet: 37209,
    expectedTax: 14771,
    expectedContributions: 8020,
    expectedEmployerCost: 73074,
    tolerance: 0.6,
    source: "άρθρο 16 ν. 4172/2013 — εξάντληση της μείωσης φόρου",
  },
  {
    code: "GR",
    gross: 120000,
    // above €7,572.62 a month both contributions stop, so the employee's
    // 13.367% is charged on 90,871.44 and not on the other 29,128.56
    expectedNet: 68498,
    expectedTax: 39355,
    expectedContributions: 12147,
    expectedEmployerCost: 139801,
    tolerance: 0.6,
    source: "e-ΕΦΚΑ — ανώτατο όριο ασφαλιστέων αποδοχών 7.572,62 € για το 2025",
  },
  // Finland at four points on the credit's path: still whole, unwinding at the
  // first rate, unwinding at the second, and with church tax added on top of
  // the same base. Each is worked from the state scale, the average municipal
  // rate and the four contributions, in that order.
  {
    code: "FI",
    gross: 25000,
    // net earned income of 22,105 is below €24,250, so the whole €3,225 stands
    // and nearly wipes out the 4,510.66 of tax and medical care contribution
    expectedNet: 21409,
    expectedTax: 1221,
    expectedContributions: 2370,
    tolerance: 0.6,
    source: "TVL 125 § (työtulovähennys) + valtion tuloveroasteikko 2025",
  },
  {
    code: "FI",
    gross: 60000,
    // 2.22% of the 18,300 between the thresholds and 3.44% of the 11,552 above
    // the second take €803.65 off the credit, leaving €2,421.35
    expectedNet: 40912,
    expectedTax: 13367,
    expectedContributions: 5721,
    expectedEmployerCost: 72030,
    tolerance: 0.6,
    source: "TVL 125 § — vähennyksen pieneneminen 2,22% ja 3,44%",
  },
  {
    code: "FI",
    gross: 60000,
    household: { region: "AVGC" },
    // the same household in a church: 1.38% of the same 54,102 taxable income,
    // and the credit is already spent so none of it comes back
    expectedNet: 40165,
    expectedTax: 14113,
    expectedContributions: 5721,
    tolerance: 0.6,
    source: "Kirkollisveroprosentti keskimäärin 1,38 (Veronmaksajain Keskusliitto 2025)",
  },
  {
    code: "FI",
    gross: 120000,
    // into the 41.75% band with the credit almost gone — €534.44 of it left —
    // and the broadcasting tax flat at its €160 ceiling
    expectedNet: 68901,
    expectedTax: 39648,
    expectedContributions: 11451,
    expectedEmployerCost: 144060,
    tolerance: 0.6,
    source: "valtion tuloveroasteikko 2025 + yle-vero 2,5% enintään 160 €",
  },
  // Cyprus: the zero band, the ordinary case, and the point above the insurable
  // ceiling where one contribution has stopped and the other has not.
  {
    code: "CY",
    gross: 25000,
    // only €2,637.50 of this salary is past €19,500 once contributions come off
    expectedNet: 21610,
    expectedTax: 528,
    expectedContributions: 2863,
    tolerance: 0.6,
    source: "s.5 Income Tax Law 118(I)/2002 — bands and rates for 2025",
  },
  {
    code: "CY",
    gross: 60000,
    expectedNet: 44306,
    expectedTax: 8824,
    expectedContributions: 6870,
    expectedEmployerCost: 69240,
    tolerance: 0.6,
    source: "Social Insurance Law — 8.8% employee, 2.65% GHS, employer 15.4%",
  },
  {
    code: "CY",
    gross: 120000,
    // social insurance stops at €66,612 of pay while GHS runs on the whole
    // 120,000 — and on the employer's side the 2% cohesion fund does too
    expectedNet: 82238,
    expectedTax: 28720,
    expectedContributions: 9042,
    expectedEmployerCost: 132874,
    tolerance: 0.6,
    source: "Social Insurance Services — maximum insurable emoluments €66,612 for 2025",
  },
  // Malta on all three of its tables, and on both sides of the Class 1 ceiling.
  {
    code: "MT",
    gross: 20000,
    // single rates: 25% of the whole 20,000 less the €3,400 subtraction
    expectedNet: 16400,
    expectedTax: 1600,
    expectedContributions: 2000,
    tolerance: 0.6,
    source: "Art. 56 Income Tax Act — single rates, basis year 2025",
  },
  {
    code: "MT",
    gross: 20000,
    household: TWO_CHILDREN,
    // the same income under the parent rates, where the subtraction is €3,700
    expectedNet: 16700,
    expectedTax: 1300,
    expectedContributions: 2000,
    tolerance: 0.6,
    source: "Art. 56(1)(c) Income Tax Act — parent rates, basis year 2025",
  },
  {
    code: "MT",
    gross: 60000,
    // the Class 1 contribution has stopped at €2,830.36, which 10% of this
    // salary would have passed twice over
    expectedNet: 45570,
    expectedTax: 11600,
    expectedContributions: 2830,
    expectedEmployerCost: 62830,
    tolerance: 0.6,
    source: "Department of Social Security — Class 1 maximum for those born after 1962",
  },
  {
    code: "MT",
    gross: 60000,
    household: { maritalStatus: "married", spouseGrossAnnual: 20000 },
    // a joint assessment on €80,000 under the married table, while the two
    // contributions are capped separately — 2,830.36 and 2,000
    expectedNet: 57720,
    expectedTax: 17450,
    expectedContributions: 4830,
    tolerance: 0.6,
    source: "Art. 49 and 56 Income Tax Act — joint computation at married rates",
  },
  // Luxembourg through the narrow steps, the credit's withdrawal, the splitting
  // of class 2, and the point past both the contribution ceiling and the
  // surcharge threshold.
  {
    code: "LU",
    gross: 30000,
    // still inside the flat part of both credits, which together are worth
    // €792 against a €1,390.89 bill
    expectedNet: 25780,
    expectedTax: 599,
    expectedContributions: 3621,
    tolerance: 0.6,
    source: "Tarif de base 2025 (art. 118 LIR) + CIS et CI-CO2 salarié 2025",
  },
  {
    code: "LU",
    gross: 60000,
    // €52,350 of taxable income reaches the 38% step, and the credits are
    // half withdrawn — €300 and €96 rather than €600 and €192
    expectedNet: 44267,
    expectedTax: 8376,
    expectedContributions: 7356,
    expectedEmployerCost: 67176,
    tolerance: 0.6,
    source: "Tarif de base 2025 + contribution au fonds pour l'emploi 7%",
  },
  {
    code: "LU",
    gross: 60000,
    household: { maritalStatus: "married", spouseGrossAnnual: 40000 },
    // class 2: €86,910 of taxable income is halved, taxed at €5,210.10 and
    // doubled — where class 1 on the same total would have taken far more
    expectedNet: 77815,
    expectedTax: 9962,
    expectedContributions: 12223,
    expectedEmployerCost: 111960,
    tolerance: 0.6,
    source: "art. 119 et 121 LIR — imposition collective, classe 2",
  },
  {
    code: "LU",
    gross: 200000,
    // past €162,224.40 the pension and sickness contributions stop while the
    // long-term care contribution runs on the whole 200,000, and the surcharge
    // is 9% of the tax rather than 7%
    expectedNet: 115012,
    expectedTax: 64376,
    expectedContributions: 20612,
    expectedEmployerCost: 219402,
    tolerance: 0.6,
    source: "Plafond cotisable 5 × SSM + contribution au fonds pour l'emploi 9% au-delà de 150 000 €",
  },
  // --- United Kingdom: the taper bracketed from both sides, and both polities
  {
    code: "GB",
    gross: 30000,
    expectedNet: 25119.6,
    expectedTax: 3486,
    expectedContributions: 1394.4,
    expectedEmployerCost: 33750,
    tolerance: 0.6,
    source: "ITA 2007 s.10 basic rate + SSCBA Class 1 2025/26 (8% over £12,570)",
  },
  {
    code: "GB",
    gross: 60000,
    expectedNet: 45357.4,
    expectedTax: 11432,
    expectedContributions: 3210.6,
    expectedEmployerCost: 68250,
    tolerance: 0.6,
    source: "ITA 2007 s.10 + Class 1 above the £50,270 upper earnings limit at 2%",
  },
  {
    code: "GB",
    gross: 110000,
    // halfway down the taper: £5,000 of allowance gone, so £2,000 extra tax on
    // top of the 40% — the 60% effective band in one number
    expectedNet: 72357.4,
    expectedTax: 33432,
    expectedContributions: 4210.6,
    tolerance: 0.6,
    source: "ITA 2007 s.35(2) — allowance withdrawn £1 per £2 above £100,000",
  },
  {
    code: "GB",
    gross: 130000,
    // past £125,140 the allowance is gone entirely and the 45% band has begun
    expectedNet: 80686.4,
    expectedTax: 44703,
    expectedContributions: 4610.6,
    tolerance: 0.6,
    source: "ITA 2007 s.10 additional rate, no personal allowance",
  },
  {
    code: "GB",
    gross: 60000,
    household: { region: "SCO" },
    // about £1,780 more tax than in England: the 42% band starts at £43,662
    expectedNet: 43575.6,
    expectedTax: 13213.8,
    expectedContributions: 3210.6,
    tolerance: 0.6,
    source: "Scottish Rate Resolution 2025/26 — six bands, higher rate from £43,662",
  },
  {
    code: "GB",
    gross: 30000,
    household: { region: "SCO" },
    // and slightly less below the crossover, thanks to the 19% starter band
    expectedNet: 25122.78,
    expectedTax: 3482.82,
    expectedContributions: 1394.4,
    tolerance: 0.6,
    source: "Scottish Rate Resolution 2025/26 — starter and basic bands",
  },
  {
    code: "GB",
    gross: 60000,
    household: MARRIED,
    // independent taxation: a non-earning spouse changes nothing at all
    expectedNet: 45357.4,
    expectedTax: 11432,
    expectedContributions: 3210.6,
    tolerance: 0.6,
    source: "independent taxation since 1990; marriage allowance transfer not modeled",
  },
  // --- Norway: the levelling rule, three bracket-tax steps, and the flat family
  {
    code: "NO",
    gross: 120000,
    // under every threshold: no tax on ordinary income, no bracket tax, and the
    // contribution is the levelling 25% of what exceeds 99,650 — not 7.7%
    expectedNet: 114912.5,
    expectedTax: 0,
    expectedContributions: 5087.5,
    tolerance: 0.6,
    source: "folketrygdloven §23-3 — avgiften overstiger ikke 25% av inntekt over 99 650 kr",
  },
  {
    code: "NO",
    gross: 300000,
    expectedNet: 253616.8,
    expectedTax: 23283.2,
    expectedContributions: 23100,
    expectedEmployerCost: 342300,
    tolerance: 0.6,
    source: "Stortingets skattevedtak 2025 §3-1 trinn 1 + minstefradrag 46%",
  },
  {
    code: "NO",
    gross: 800000,
    // the minstefradrag capped at 92,000, three steps of trinnskatt, and the
    // contribution at its full 7.7%
    expectedNet: 575279.5,
    expectedTax: 163120.5,
    expectedContributions: 61600,
    expectedEmployerCost: 912800,
    tolerance: 0.6,
    source: "skattevedtaket 2025 §3-1 trinn 3 + skatteloven §6-32 (øvre grense 92 000 kr)",
  },
  {
    code: "NO",
    gross: 1600000,
    expectedNet: 1006459,
    expectedTax: 470341,
    expectedContributions: 123200,
    tolerance: 0.6,
    source: "skattevedtaket 2025 §3-1 trinn 5 (17,7% over 1 410 750 kr)",
  },
  {
    code: "NO",
    gross: 800000,
    household: TWO_CHILDREN,
    // no child allowance in Norwegian income tax: the family is paid through
    // barnetrygd on the benefit side, so the computation does not move
    expectedNet: 575279.5,
    expectedTax: 163120.5,
    expectedContributions: 61600,
    tolerance: 0.6,
    source: "skatteloven — ingen barnefradrag i inntektsskatten",
  },
  // Switzerland, one gross salary in three cantons. Every net below was worked
  // out by hand from the statutes, as the rest of this set was; what the
  // country adds is a second check on half the derivation, since the ESTV's own
  // calculator takes a taxable income and returns the three governments' tax on
  // it — and agreed to the franc at the taxable incomes these households reach.
  {
    code: "CH",
    gross: 120000,
    expectedNet: 94297.74,
    expectedTax: 18022.26,
    expectedContributions: 7680,
    expectedEmployerCost: 127680,
    tolerance: 0.6,
    source: "Art. 36 DBG (Tarif 2025) + § 35 StG ZH, Steuerfuss 98% / 119%",
  },
  {
    code: "CH",
    gross: 80000,
    expectedNet: 66015.76,
    expectedTax: 8864.24,
    expectedContributions: 5120,
    tolerance: 0.6,
    source: "Art. 36 DBG (Tarif 2025) + § 35 StG ZH",
  },
  {
    code: "CH",
    gross: 250000,
    expectedNet: 174364.9,
    expectedTax: 60754.9,
    // the ALV ceiling bites: 1.1% stops at CHF 148,200 and only AHV goes on
    expectedContributions: 14880.2,
    tolerance: 0.6,
    source: "Art. 36 DBG + § 35 StG ZH + ALV-Höchstbetrag CHF 148 200",
  },
  {
    code: "CH",
    gross: 120000,
    household: { region: "ZG" },
    expectedNet: 102257.35,
    expectedTax: 10062.65,
    tolerance: 0.6,
    source: "§ 35 StG ZG (Grundtarif 2025), Kanton 82% / Stadt Zug 52.11%",
  },
  {
    code: "CH",
    gross: 120000,
    household: { region: "GE" },
    expectedNet: 89412.28,
    expectedTax: 22907.72,
    tolerance: 0.6,
    source: "art. 41 LIPP (barème 2025) + 47,5 centimes cantonaux moins 12%, 45,49 communaux",
  },
  {
    code: "CH",
    gross: 120000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // the married tariff, two child deductions in both governments, and CHF 526
    // off the federal tax itself — the Elterntarif is a rebate, not a band
    expectedNet: 103548.34,
    expectedTax: 8771.66,
    tolerance: 0.6,
    source: "Art. 36 Abs. 2 und 2bis DBG + § 34/35 StG ZH (Kinderabzug CHF 9 300)",
  },
  {
    code: "CH",
    gross: 120000,
    household: { ...MARRIED, spouseGrossAnnual: 60000, region: "GE" },
    // Geneva gives a couple the rate half their income would pay, which is the
    // splitting the German-speaking cantons write as a second table
    expectedNet: 136473.57,
    expectedTax: 32006.43,
    expectedContributions: 11520,
    tolerance: 0.6,
    source: "art. 41 al. 2 LIPP (taux à 50% du revenu)",
  },
  {
    code: "CH",
    gross: 180000,
    household: { ...MARRIED, ...TWO_CHILDREN, region: "ZG" },
    expectedNet: 158486.08,
    expectedTax: 10343.72,
    tolerance: 0.6,
    source: "§ 33/35 StG ZG (Mehrpersonentarif, persönlicher Abzug CHF 24 000)",
  },
  // The prior year, now that somebody has checked it. Each of these is the same
  // derivation as its 2025 neighbour run against the year's own published
  // tables — which is what the year-over-year delta on every country page is
  // computed from, and what it was worth nothing while the 2024 side was a
  // draft nobody had checked.
  {
    code: "GB",
    taxYear: 2024,
    gross: 60000,
    // income tax and employee NI were frozen into 2025/26; what moved is the
    // employer's side, 13.8% above £9,100 rather than 15% above £5,000
    expectedNet: 45357.4,
    expectedTax: 11432,
    expectedContributions: 3210.6,
    expectedEmployerCost: 67024.2,
    tolerance: 0.6,
    source: "HMRC rates and allowances 2024/25 + Class 1 NI thresholds for that year",
  },
  {
    code: "GB",
    taxYear: 2024,
    gross: 60000,
    household: { region: "SCO" },
    expectedNet: 43561.09,
    expectedTax: 13228.31,
    tolerance: 0.6,
    source: "Scottish Income Tax 2024 to 2025: rates and bands (advanced rate introduced at £75,000)",
  },
  {
    code: "CH",
    taxYear: 2024,
    gross: 120000,
    expectedNet: 94249.24,
    expectedTax: 18070.76,
    expectedContributions: 7680,
    tolerance: 0.6,
    source: "Art. 36 DBG (Tarif 2024) + § 35 StG ZH, unchanged from its 1 January 2024 indexation",
  },
  {
    code: "CH",
    taxYear: 2024,
    gross: 120000,
    household: { region: "GE" },
    // the year before Geneva cut its rates: the same salary paid CHF 2,388 more
    expectedNet: 87024.6,
    expectedTax: 25295.4,
    tolerance: 0.6,
    source: "AFC-GE, Barèmes 2024 (indice 108.7), top rate still 19%",
  },
  {
    code: "CH",
    taxYear: 2024,
    gross: 120000,
    household: { region: "ZG" },
    expectedNet: 102097.88,
    expectedTax: 10222.12,
    tolerance: 0.6,
    source: "§ 35 StG ZG — Grundtarif gültig Steuerperiode 2024 (Indexstand Juni 2023)",
  },
  {
    code: "CH",
    taxYear: 2024,
    gross: 120000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    expectedNet: 103484.15,
    expectedTax: 8835.85,
    tolerance: 0.6,
    source: "Art. 36 DBG 2024 (Kinderabzug CHF 6 700, Ermässigung CHF 259) + § 34 StG ZH",
  },
  {
    code: "NO",
    taxYear: 2024,
    gross: 800000,
    expectedNet: 569786.4,
    expectedTax: 167813.6,
    expectedContributions: 62400,
    // below the NOK 850,000 at which 2024's extra 5% employer levy began, so
    // the one figure that rule does not model cannot reach this fixture
    expectedEmployerCost: 912800,
    tolerance: 0.6,
    source: "Skatteetaten satser 2024: personfradrag 88 250, minstefradrag 104 450, trygdeavgift 7,8%",
  },
  {
    code: "NO",
    taxYear: 2024,
    gross: 300000,
    expectedNet: 251266.4,
    expectedTax: 25333.6,
    expectedContributions: 23400,
    tolerance: 0.6,
    source: "Skatteetaten satser 2024: trinnskatt trinn 1 og 2 (1,7% og 4,0%)",
  },
  {
    code: "EE",
    taxYear: 2024,
    gross: 60000,
    // the last year of the 20% rate: the same salary paid €1,157 less tax than
    // it does under 2025's 22%
    expectedNet: 46272,
    expectedTax: 11568,
    expectedContributions: 2160,
    expectedEmployerCost: 80280,
    tolerance: 0.6,
    source: "Maksu- ja Tolliamet — 20% withholding rate for 2024",
  },
  {
    code: "GB",
    taxYear: 2024,
    gross: 130000,
    // through the taper, which was frozen at £100,000 in 2024 as in 2025: the
    // allowance is gone entirely by £125,140 either year
    expectedNet: 80686.4,
    expectedTax: 44703,
    expectedContributions: 4610.6,
    expectedEmployerCost: 146684.2,
    tolerance: 0.6,
    source: "HMRC — income limit for the personal allowance £100,000 in 2024 to 2025",
  },
  {
    code: "CZ",
    taxYear: 2024,
    gross: 500000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // the child credits are the one part of the Czech system the consolidation
    // package left alone, so they stand at 2025's figures in 2024 too
    expectedNet: 435364,
    expectedTax: 6636,
    expectedContributions: 58000,
    expectedEmployerCost: 669000,
    tolerance: 0.6,
    source: "§35c ZDP — 15 204 a 22 320 Kč na první a druhé dítě, beze změny v roce 2024",
  },
  {
    code: "PL",
    taxYear: 2024,
    gross: 300000,
    household: { ...MARRIED, spouseGrossAnnual: 60000 },
    // joint filing halves the base, and the 2024 ceiling still stops the
    // primary earner's pension contributions at 234,720 zł
    expectedNet: 244736.77,
    expectedTax: 44638.25,
    expectedContributions: 70624.98,
    expectedEmployerCost: 433728,
    tolerance: 0.6,
    source: "Ustawa o PIT art. 6 ust. 2 (wspólne rozliczenie) + ZUS 2024",
  },
  {
    code: "IS",
    taxYear: 2024,
    gross: 12000000,
    household: { ...MARRIED, spouseGrossAnnual: 1000000 },
    // the one thing marriage changes in an Icelandic assessment: the credit the
    // lower earner cannot use passes to the higher, all 476,904 kr. of it
    expectedNet: 9708706.08,
    expectedTax: 2771293.92,
    expectedContributions: 520000,
    expectedEmployerCost: 15320500,
    tolerance: 0.6,
    source: "Lög nr. 90/2003 67. gr. — ónýttur persónuafsláttur færist milli hjóna",
  },
  {
    code: "IS",
    taxYear: 2024,
    gross: 12000000,
    // the withholding percentages Skatturinn printed for 2024 were 31.48,
    // 37.98 and 46.28 — the state rates unchanged, the average útsvar a
    // hundredth of a point lower, and both band limits lower with it
    expectedNet: 8271802.08,
    expectedTax: 3248197.92,
    expectedContributions: 480000,
    expectedEmployerCost: 14142000,
    tolerance: 0.6,
    source: "Skatturinn — skattþrep í staðgreiðslu 2024, persónuafsláttur 779.112 kr.",
  },
  {
    code: "PL",
    taxYear: 2024,
    gross: 300000,
    // above the ceiling on the pension and disability contributions, which
    // stood at 234,720 zł in 2024 against 260,190 in 2025
    expectedNet: 185630.11,
    expectedTax: 56630.57,
    expectedContributions: 57739.32,
    expectedEmployerCost: 361440,
    tolerance: 0.6,
    source: "ZUS — roczna podstawa wymiaru składek 234 720 zł na 2024 r.",
  },
  {
    code: "CZ",
    taxYear: 2024,
    gross: 2000000,
    // the 23% rate started at 36 × the 2024 average wage of 43,967 Kč, some
    // 93,000 Kč below where it starts in 2025
    expectedNet: 1465464.96,
    expectedTax: 302535.04,
    expectedContributions: 232000,
    expectedEmployerCost: 2676000,
    tolerance: 0.6,
    source: "ČSSZ — průměrná mzda 43 967 Kč pro rok 2024; §16 a §35ba ZDP",
  },
  {
    code: "RO",
    taxYear: 2024,
    gross: 39600,
    // a minimum-wage salary, which is the only place either Romanian relief
    // reaches: RON 300 a month exempt from tax and both contributions, and the
    // personal deduction at its full 20% of the January minimum wage
    expectedNet: 25452,
    expectedTax: 1548,
    expectedContributions: 12600,
    expectedEmployerCost: 40410,
    tolerance: 0.6,
    source: "Codul fiscal art. 62^1 (300 lei din 1 iulie 2024) și art. 77; salariul minim RON 3.300",
  },
  {
    code: "HU",
    taxYear: 2024,
    gross: 6000000,
    household: TWO_CHILDREN,
    // the family allowance before July 2025 lifted it: 133,330 forint a month
    // per child rather than 200,000, worth 480,000 forint of tax a year less
    expectedNet: 4469988,
    expectedTax: 420012,
    expectedContributions: 1110000,
    expectedEmployerCost: 6780000,
    tolerance: 0.6,
    source: "Szja tv. 29/A § — családi kedvezmény 133 330 Ft/hó/gyermek két gyermek esetén, 2024",
  },
  {
    code: "CY",
    taxYear: 2024,
    gross: 80000,
    // the ceiling is the whole of the difference: social insurance stopped at
    // €62,868 in 2024 rather than 2025's €66,612, and nothing else moved
    expectedNet: 57140.95,
    expectedTax: 15206.67,
    expectedContributions: 7652.38,
    expectedEmployerCost: 90521.14,
    tolerance: 0.6,
    source: "Social Insurance Services — maximum insurable earnings €62,868 for 2024",
  },
  {
    code: "BG",
    taxYear: 2024,
    gross: 100000,
    // above the ceiling, where the flat rate stops being flat: contributions
    // were charged on BGN 45,000 of the salary in 2024 rather than 49,560
    expectedNet: 84419.1,
    expectedTax: 9379.9,
    expectedContributions: 6201,
    expectedEmployerCost: 108514,
    tolerance: 0.6,
    source: "ЗБДОО 2024 — максимален осигурителен доход 3 750 лв. на месец",
  },
  {
    code: "EE",
    taxYear: 2024,
    gross: 20000,
    // inside the taper, where the exemption falls by €0.7267 for each euro of
    // aastatulu above €14,400
    expectedNet: 16179.73,
    expectedTax: 3100.27,
    expectedContributions: 720,
    tolerance: 0.6,
    source: "Maksu- ja Tolliamet — basic exemption €7,848 for 2024, zero above €25,200",
  },
  // Malta 2024, at each of the three computations and above each one's own
  // rebate step — the row the 2025 tables no longer have. A single person at
  // €30,000 is past €19,500, so the subtraction is €2,725 and not the €2,815
  // that applies just below it.
  {
    code: "MT",
    taxYear: 2024,
    gross: 30000,
    expectedNet: 22457.04,
    expectedTax: 4775,
    expectedContributions: 2767.96,
    expectedEmployerCost: 32767.96,
    tolerance: 0.6,
    source: "MTCA tax rates, basis year 2024 — single rates; Class 1 capped at €53.23 a week",
  },
  {
    code: "MT",
    taxYear: 2024,
    gross: 45000,
    household: MARRIED,
    // past the married step at €28,700, where the subtraction falls to €3,905
    expectedNet: 34887.04,
    expectedTax: 7345,
    expectedContributions: 2767.96,
    expectedEmployerCost: 47767.96,
    tolerance: 0.6,
    source: "MTCA tax rates, basis year 2024 — married rates",
  },
  {
    code: "MT",
    taxYear: 2024,
    gross: 25000,
    household: TWO_CHILDREN,
    // parent rates past their own step at €21,200; 10% of this wage is under
    // the weekly cap, so the contribution is the rate rather than the ceiling
    expectedNet: 19300,
    expectedTax: 3200,
    expectedContributions: 2500,
    expectedEmployerCost: 27500,
    tolerance: 0.6,
    source: "MTCA tax rates, basis year 2024 — parent rates",
  },
  {
    code: "SK",
    taxYear: 2024,
    gross: 30000,
    // the allowance is already tapering: 11,884.50 less a quarter of a tax base
    // of 25,980 is 5,389.50, against 2025's larger figures
    expectedNet: 22067.81,
    expectedTax: 3912.2,
    expectedContributions: 4020,
    // 24.4% social, 0.8% accident and 11% health — the employer's health rate
    // rose with 2024, not with 2025
    expectedEmployerCost: 40860,
    tolerance: 0.6,
    source: "Finančná správa — §11 zákona č. 595/2003 Z. z. na životnom minime 268,88 € pre rok 2024",
  },
  {
    code: "SK",
    taxYear: 2024,
    gross: 24000,
    household: TWO_CHILDREN,
    // €140 a month a child in 2024, held only to 27% of the tax base and to no
    // income taper at all, so the bonus outruns the tax and is refunded
    expectedNet: 21267.87,
    expectedTax: -483.87,
    expectedContributions: 3216,
    expectedEmployerCost: 32688,
    tolerance: 0.6,
    source: "§33 zákona č. 595/2003 Z. z. — daňový bonus 140 € do 18 rokov, 2024",
  },
  {
    code: "SI",
    taxYear: 2024,
    gross: 40000,
    // the 2024 scale before the 5.2% indexation, and the compulsory health
    // charge at €35 a month with no long-term care insurance yet
    expectedNet: 24785.2,
    expectedTax: 5954.8,
    expectedContributions: 9260,
    expectedEmployerCost: 46440,
    tolerance: 0.6,
    source: "ZDoh-2 lestvica za 2024; obvezni zdravstveni prispevek 35 € mesečno",
  },
  {
    code: "SI",
    taxYear: 2024,
    gross: 35000,
    household: TWO_CHILDREN,
    // the 2024 child allowances — €2,698.86 and €2,934.11 — before the same
    // 5.2% uprating that moved the scale
    expectedNet: 23396.17,
    expectedTax: 3448.83,
    expectedContributions: 8155,
    expectedEmployerCost: 40635,
    tolerance: 0.6,
    source: "ZDoh-2 114. člen — olajšavi za prvega in drugega otroka za leto 2024",
  },
  {
    code: "HR",
    taxYear: 2024,
    gross: 130000,
    household: { region: "ZG" },
    // above the 2024 ceiling of €9,360 a month — six times the €1,560 average
    // the Naredba names — and above the €50,400 threshold, at Zagreb's own
    // 23.60% and 35.40%
    expectedNet: 77794.34,
    expectedTax: 29741.66,
    expectedContributions: 22464,
    expectedEmployerCost: 151450,
    tolerance: 0.6,
    source: "NN 150/2023 Naredba za 2024. — prosječna plaća 1.560,00 €; NN 155/2023 stope Grada Zagreba",
  },
  {
    code: "HR",
    taxYear: 2024,
    gross: 30000,
    household: TWO_CHILDREN,
    // two children raise the allowance coefficient to 2.2, which is €14,784 a
    // year off the base at 2024's smaller €560
    expectedNet: 22156.8,
    expectedTax: 1843.2,
    expectedContributions: 6000,
    expectedEmployerCost: 34950,
    tolerance: 0.6,
    source: "Zakon o porezu na dohodak čl. 14 — koeficijenti 0,5 i 0,7; odbitak 560 € u 2024.",
  },
  {
    code: "HR",
    taxYear: 2024,
    gross: 12000,
    // inside the low-pay relief: €1,000 a month takes €150 off the first-pillar
    // base, half of the €300 that a wage at or under €700 takes
    expectedNet: 9240,
    expectedTax: 630,
    expectedContributions: 2130,
    expectedEmployerCost: 13980,
    tolerance: 0.6,
    source: "Zakon o doprinosima čl. 20.a — umanjenje osnovice prvog stupa između 700 i 1.300 €",
  },
  {
    code: "LV",
    taxYear: 2024,
    gross: 18000,
    // inside the withdrawal: taxable income of €16,110 leaves €2,111.49 of the
    // €6,000, where carrying the maximum would have left all of it
    expectedNet: 13310.3,
    expectedTax: 2799.7,
    expectedContributions: 1890,
    expectedEmployerCost: 22246.2,
    tolerance: 0.6,
    source: "MK noteikumi Nr. 676 — GDNM = 6000 − 0,38462 × (AI − 6000)",
  },
  {
    code: "LV",
    taxYear: 2024,
    gross: 30000,
    // past €21,600 of taxable income, where the allowance is gone entirely and
    // the second rate of 23% has started
    expectedNet: 21274.62,
    expectedTax: 5575.38,
    expectedContributions: 3150,
    expectedEmployerCost: 37077,
    tolerance: 0.6,
    source: "Par iedzīvotāju ienākuma nodokli 15. p. — 20 % līdz 20 004 €, 23 % virs",
  },
  {
    code: "LV",
    taxYear: 2024,
    gross: 12000,
    household: TWO_CHILDREN,
    // the withdrawal reads the income before the dependant allowances, so two
    // children take €6,000 off what is left rather than off what decides it
    expectedNet: 10627.38,
    expectedTax: 112.62,
    expectedContributions: 1260,
    expectedEmployerCost: 14830.8,
    tolerance: 0.6,
    source: "MK noteikumi Nr. 676 — GDNM pirms atvieglojumiem; 250 € mēnesī par apgādājamo",
  },
  {
    code: "LT",
    taxYear: 2024,
    gross: 30000,
    // €2,500 a month is past the 2024 crossing at €2,167, so the exemption is
    // the second formula's €65.56 a month rather than the first formula's
    expectedNet: 18307.34,
    expectedTax: 5842.66,
    expectedContributions: 5850,
    expectedEmployerCost: 30531,
    tolerance: 0.6,
    source: "GPMĮ 20 str. 2024 m. — NPD = 400 − 0,18 × (alga − 642)",
  },
  {
    code: "LT",
    taxYear: 2024,
    gross: 130000,
    // above sixty times the 2024 average wage: the 32% rate starts at €114,162
    // and the social insurance stops at the same figure while health does not
    expectedNet: 78732.36,
    expectedTax: 27900.56,
    expectedContributions: 23367.08,
    expectedEmployerCost: 132301,
    tolerance: 0.6,
    source: "GPMĮ 6 str. — 32 % virš 60 VDU (114 162 € 2024 m.)",
  },
  {
    code: "GR",
    taxYear: 2024,
    gross: 25000,
    // contributions a point higher on the two sides together than 2025's, the
    // credit withdrawn by €20 for each €1,000 above €12,000
    expectedNet: 18590.28,
    expectedTax: 2942.98,
    expectedContributions: 3466.75,
    expectedEmployerCost: 30572.5,
    tolerance: 0.6,
    source: "e-ΕΦΚΑ εγκύκλιος 5/2024 — εισφορές 13,867 % / 22,29 %",
  },
  {
    code: "GR",
    taxYear: 2024,
    gross: 40000,
    household: TWO_CHILDREN,
    // the credit for two children is €1,120 before the withdrawal takes €449
    expectedNet: 27620.98,
    expectedTax: 6832.22,
    expectedContributions: 5546.8,
    expectedEmployerCost: 48916,
    tolerance: 0.6,
    source: "άρθ. 16 ν. 4172/2013 — μείωση φόρου 1.120 € για δύο τέκνα",
  },

  // Austria 2024 either side of that year's own Freigrenze. €17,200 is the
  // point the two years disagree about: a Jahressechstel of €2,457.14 is over
  // 2024's €2,447 and under 2025's €2,570, so the 13th and 14th salaries are
  // taxed here and would not have been a year later.
  {
    code: "AT",
    taxYear: 2024,
    gross: 17000,
    // Jahressechstel €2,428.57, under the Freigrenze, so nothing at all
    expectedNet: 14453.89,
    expectedTax: 0,
    expectedContributions: 2546.11,
    tolerance: 0.6,
    source: "§67(1) EStG — Freigrenze 2.447 € für 2024 (BMF Steuerbuch 2025)",
  },
  {
    code: "AT",
    taxYear: 2024,
    gross: 17200,
    expectedNet: 14534.52,
    expectedTax: 89.41,
    expectedContributions: 2576.07,
    tolerance: 0.6,
    source: "§67(1) EStG — 6 % über den 620 € Freibetrag, Freigrenze überschritten",
  },
  {
    code: "AT",
    taxYear: 2024,
    gross: 30000,
    household: TWO_CHILDREN,
    // assessed income 21,336.86, inside the Zuschlag's withdrawal band, and
    // the Familienbonus of 4,000.32 is far more than the tax there is to cancel
    expectedNet: 24728.37,
    expectedTax: 178.49,
    expectedContributions: 5093.14,
    tolerance: 0.6,
    source: "§33(3a) EStG Familienbonus Plus + §33(5) Z 3 Zuschlag (Veranlagung 2024)",
  },
  {
    code: "AT",
    taxYear: 2024,
    gross: 60000,
    // both bases under 2024's lower ceilings, so the employer still pays the
    // whole 29.57% — the same rate as the current year, on a smaller cap
    expectedNet: 40612.35,
    expectedTax: 8631.37,
    expectedContributions: 10756.29,
    expectedEmployerCost: 77699.14,
    tolerance: 0.6,
    source: "§33(1) EStG 2024 + Beitragsrechtliche Werte 2024 (6.060 € monatlich)",
  },

  // Belgium 2024, aanslagjaar 2025: the scale, the tax-free sum and both
  // family reliefs one indexation step below the current year's.
  {
    code: "BE",
    taxYear: 2024,
    gross: 45000,
    expectedNet: 29868.85,
    expectedTax: 9249.65,
    expectedContributions: 5881.5,
    tolerance: 0.6,
    source: "WIB92 art. 130, 131 en 51 — geïndexeerde bedragen aanslagjaar 2025",
  },
  {
    code: "BE",
    taxYear: 2024,
    gross: 60000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // the quotient moves €13,050 into the other spouse's hands — 2024's cap,
    // €410 below the current year's — and two children add €4,950
    expectedNet: 43577.24,
    expectedTax: 8580.76,
    expectedContributions: 7842,
    tolerance: 0.6,
    source: "WIB92 art. 88 (huwelijksquotiënt) en art. 132 — aanslagjaar 2025",
  },
  {
    code: "BE",
    taxYear: 2024,
    gross: 25000,
    household: { children: 1 },
    // art. 133's supplement for a parent taxed alone, at 2024's €1,920
    expectedNet: 21283.69,
    expectedTax: 448.81,
    expectedContributions: 3267.5,
    tolerance: 0.6,
    source: "WIB92 art. 133, 1° — toeslag alleenstaande ouder, aanslagjaar 2025",
  },

  // Denmark 2024 across the job allowance's floor, which is where the
  // reconstruction was wrong: it counted from a round 210,000 where §20's own
  // regulation put the 2024 floor at 216,100.
  {
    code: "DK",
    taxYear: 2024,
    gross: 235000,
    // base after the labour market contribution is 216,200, so exactly 100
    // kroner earns the job allowance and it is worth 4.50
    expectedNet: 160238.24,
    expectedTax: 55961.76,
    expectedContributions: 18800,
    tolerance: 0.6,
    source: "Ligningsloven § 9 K — bundgrænse 216.100 kr. i 2024 (Skatteministeriet)",
  },
  {
    code: "DK",
    taxYear: 2024,
    gross: 250000,
    household: { children: 1 },
    // the lone parent's extra employment allowance at 2024's 6.25%, less than
    // half the 11.5% the current year grants
    expectedNet: 173049.1,
    expectedTax: 56950.9,
    expectedContributions: 20000,
    tolerance: 0.6,
    source: "Ligningsloven § 9 J stk. 4 — 6,25 %, maks. 25.300 kr. i 2024",
  },
  {
    code: "DK",
    taxYear: 2024,
    gross: 700000,
    // past 2024's top-tax threshold of 588,900, which is 22,900 kroner below
    // the current year's
    expectedNet: 427392.43,
    expectedTax: 216607.57,
    expectedContributions: 56000,
    expectedEmployerCost: 702376,
    tolerance: 0.6,
    source: "Personskatteloven § 7 — topskattegrænse 588.900 kr. i 2024",
  },

  // Finland 2024, the last year of the earned income deduction. Each of these
  // sits at a different place on it: full, half withdrawn, and long gone.
  {
    code: "FI",
    taxYear: 2024,
    gross: 15000,
    // the deduction is worth its full €3,570 less the 4.5 % taken off the
    // €13,809 of net that is over €14,000 — nothing, so all of it stands
    expectedNet: 13809,
    expectedTax: 0,
    expectedContributions: 1191,
    tolerance: 0.6,
    source: "TVL 105 a § — ansiotulovähennys 3.570 €, tuloveroasteikko 2024",
  },
  {
    code: "FI",
    taxYear: 2024,
    gross: 30000,
    expectedNet: 24300.56,
    expectedTax: 2896.6,
    expectedContributions: 2802.83,
    tolerance: 0.6,
    source: "TVL 105 a §, 106 § ja 125 § — verovuosi 2024; kunnallisvero 7,46 %",
  },
  {
    code: "FI",
    taxYear: 2024,
    gross: 60000,
    // past €93,333 of net the deduction would be gone; here it is worth €503
    // and the work income credit is unwinding at 2.03 %
    expectedNet: 40745.41,
    expectedTax: 13618.86,
    expectedContributions: 5635.73,
    expectedEmployerCost: 71718,
    tolerance: 0.6,
    source: "Laki vuoden 2024 tuloveroasteikosta 1193/2023 + TyEL 17,34 % (ETK)",
  },

  // Ireland 2024, one indexation step below the current year on every credit
  // and both bands, and with the blended PRSI the year's own SW14 publishes.
  {
    code: "IE",
    taxYear: 2024,
    gross: 45000,
    expectedNet: 36234.13,
    expectedTax: 5850,
    expectedContributions: 2915.87,
    expectedEmployerCost: 49983.75,
    tolerance: 0.6,
    source: "Revenue tax relief chart 2024 — band 42.000 €, credits 1.875 € each",
  },
  {
    code: "IE",
    taxYear: 2024,
    gross: 70000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // one income, so the second-earner increase buys nothing and the Home
    // Carer Credit — €1,800 in 2024 — is the branch that wins
    expectedNet: 54702.88,
    expectedTax: 10375,
    expectedContributions: 4922.12,
    tolerance: 0.6,
    source: "TCA 1997 s.466A — Home Carer Credit 1.800 € (2024)",
  },
  {
    code: "IE",
    taxYear: 2024,
    gross: 30000,
    household: { children: 1 },
    // s.462B's €1,750 credit and the €4,000 band that comes with it
    expectedNet: 27787.88,
    expectedTax: 500,
    expectedContributions: 1712.12,
    tolerance: 0.6,
    source: "TCA 1997 s.462B — Single Person Child Carer Credit 1.750 € (2024)",
  },

  // Germany 2024 on the tariff the year was finally assessed on: the December
  // 2024 law raised the Grundfreibetrag to €11,784 and the Kinderfreibetrag to
  // €3,306 a parent, both back to 1 January, and the payroll caught up in a
  // single December instalment.
  {
    code: "DE",
    taxYear: 2024,
    gross: 60000,
    expectedNet: 38093,
    expectedTax: 9637,
    expectedContributions: 12270,
    expectedEmployerCost: 72270,
    tolerance: 0.6,
    source: "§32a EStG in der Fassung des BGBl. 2024 I Nr. 386 + SVBezGrV 2024",
  },
  {
    code: "DE",
    taxYear: 2024,
    gross: 60000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // 9,540 per child against a split base, which is 456 more relief a child
    // than the reconstruction's 9,312 allowed
    expectedNet: 47120,
    expectedTax: 610,
    expectedContributions: 12270,
    tolerance: 0.6,
    source: "§32 Abs. 6 EStG — Kinderfreibetrag 3.306 € je Elternteil ab 2024",
  },
  {
    code: "DE",
    taxYear: 2024,
    gross: 120000,
    // past both 2024 ceilings, €90,600 and €62,100, so the contribution has
    // gone flat and the employer's 20.45% stops with it
    expectedNet: 71635.55,
    expectedTax: 32644,
    expectedContributions: 15720.45,
    expectedEmployerCost: 138527.7,
    tolerance: 0.6,
    source: "Sozialversicherungsrechengrößen-Verordnung 2024 §2 und §4",
  },

  // Spain 2024: the scale and the minimums are the current year's, the
  // contribution side is not.
  {
    code: "ES",
    taxYear: 2024,
    gross: 45000,
    expectedNet: 32608.76,
    expectedTax: 9479.74,
    expectedContributions: 2911.5,
    expectedEmployerCost: 58716,
    tolerance: 0.6,
    source: "Orden PJC/51/2024 — 6,47 % hasta 56.646 € + escala estatal y supletoria",
  },
  {
    code: "ES",
    taxYear: 2024,
    gross: 80000,
    household: TWO_CHILDREN,
    // past the 2024 ceiling, where the contribution stops at €3,665 and the
    // family minimum of €10,650 is relieved from the bottom of the scale
    expectedNet: 54006.25,
    expectedTax: 22328.75,
    expectedContributions: 3665,
    tolerance: 0.6,
    source: "art. 57 y 58 Ley 35/2006 (mínimos) + base máxima 4.720,50 €/mes",
  },

  // France 2024 on the barème the loi de finances pour 2025 set for it —
  // 1.8% above the one the reconstruction had been carrying.
  {
    code: "FR",
    taxYear: 2024,
    gross: 60000,
    expectedNet: 41044.9,
    expectedTax: 6451.1,
    expectedContributions: 12504,
    expectedEmployerCost: 85200,
    tolerance: 0.6,
    source: "BOI-IR-LIQ-20-10 — barème des revenus 2024 (11.497 / 29.315 / 83.823 / 180.294)",
  },
  {
    code: "FR",
    taxYear: 2024,
    gross: 90000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // three parts, and the 10% abatement capped at €14,426 for each spouse
    expectedNet: 67730.92,
    expectedTax: 3513.08,
    expectedContributions: 18756,
    tolerance: 0.6,
    source: "CGI art. 197 (quotient familial) + plafond de la déduction de 10 % pour 2024",
  },

  // Italy 2024 either side of €15,000 of taxable income, which is where the
  // trattamento integrativo stopped dead — the credit 2025 replaced with one
  // that starts at €20,000 and tapers. The contributions here are net of the
  // esonero that ran through 2024, which is why it takes €15,400 of gross to
  // reach €15,000 of taxable; the surcharges are the same computed national
  // mean, read off that year's tables.
  {
    code: "IT",
    taxYear: 2024,
    gross: 15400,
    // taxable 14,979.82, so the flat €1,200 is available and cancels what the
    // employment credit left; only the surcharges survive
    expectedNet: 14395.85,
    expectedTax: 583.96,
    expectedContributions: 420.18,
    tolerance: 0.6,
    source: "art. 1 DL 3/2020 — trattamento integrativo 1.200 € fino a 15.000 € (2024)",
  },
  {
    code: "IT",
    taxYear: 2024,
    gross: 15500,
    // taxable 15,077.09 — a hundred euro of gross further on, past the
    // threshold, and the whole €1,200 is gone: the hundred buys €10.73
    expectedNet: 14406.58,
    expectedTax: 670.51,
    expectedContributions: 422.91,
    tolerance: 0.6,
    source: "art. 1 DL 3/2020 — soglia dei 15.000 € di reddito complessivo",
  },
  {
    code: "IT",
    taxYear: 2024,
    gross: 35000,
    // €2,692.31 a month over thirteen instalments — thirty-one cents past the
    // ceiling, so the whole 9.19% is charged and nothing is taken off it
    expectedNet: 24920.42,
    expectedTax: 6863.08,
    expectedContributions: 3216.5,
    expectedEmployerCost: 45500,
    tolerance: 0.6,
    source: "art. 11 e 13 TUIR e art. 1, c. 15, l. 213/2023 — sopra i 2.692 € mensili",
  },
  // The other end of the same rule, where one euro of gross costs €151 of net:
  // €1,923.00 a month earns seven points off the employee's IVS share and
  // €1,923.08 earns six, on the twelve instalments that are not the tredicesima.
  {
    code: "IT",
    taxYear: 2024,
    gross: 24999,
    expectedNet: 20469.4,
    expectedTax: 3847.51,
    expectedContributions: 682.09,
    tolerance: 0.6,
    source: "art. 1, c. 15, l. 213/2023 — 7 punti fino a 1.923 € mensili",
  },
  {
    code: "IT",
    taxYear: 2024,
    gross: 25000,
    expectedNet: 20318.62,
    expectedTax: 3768.5,
    expectedContributions: 912.88,
    tolerance: 0.6,
    source: "art. 1, c. 15, l. 213/2023 — 6 punti oltre 1.923 € e fino a 2.692 €",
  },

  // Luxembourg 2024 on its own barème, the one adapted by four index brackets
  // — and with the carbon credit in its first year, worth €168 not €192.
  {
    code: "LU",
    taxYear: 2024,
    gross: 50000,
    expectedNet: 38346.56,
    expectedTax: 5536.42,
    expectedContributions: 6117.02,
    expectedEmployerCost: 55980,
    tolerance: 0.6,
    source: "art. 118 L.I.R., année d'imposition 2024 + CI-CO2 salarié 168 €",
  },
  {
    code: "LU",
    taxYear: 2024,
    gross: 100000,
    household: MARRIED,
    // class 2: the tariff on half the household income, doubled, and the
    // employment fund surcharge at 7% on top
    expectedNet: 75083.9,
    expectedTax: 12574.08,
    expectedContributions: 12342.02,
    tolerance: 0.6,
    source: "art. 121 L.I.R. (classe 2) + contribution au fonds pour l'emploi",
  },

  // The Netherlands 2024, the last year of the two-band box 1.
  {
    code: "NL",
    taxYear: 2024,
    gross: 45000,
    expectedNet: 35590.82,
    expectedTax: 9409.18,
    expectedContributions: 0,
    expectedEmployerCost: 53100,
    tolerance: 0.6,
    source: "Belastingdienst 2024 — 36,97 % tot € 75.518, heffingskortingen 2024",
  },
  {
    code: "NL",
    taxYear: 2024,
    gross: 100000,
    // past €75,518 into the 49.5% band, and past the €71,628 ceiling the
    // employer's contribution stops at
    expectedNet: 61585.69,
    expectedTax: 38414.31,
    expectedContributions: 0,
    expectedEmployerCost: 112893.04,
    tolerance: 0.6,
    source: "Belastingdienst 2024 — tweede schijf 49,5 %, maximum premieloon € 71.628",
  },

  // Portugal 2024 on the rates the year ended with, after Lei 33/2024 cut six
  // of the nine back to 1 January.
  {
    code: "PT",
    taxYear: 2024,
    gross: 30000,
    expectedNet: 21387.21,
    expectedTax: 5312.79,
    expectedContributions: 3300,
    expectedEmployerCost: 37125,
    tolerance: 0.6,
    source: "art. 68.º CIRS na redação da Lei 33/2024 + dedução específica 4.349,08 €",
  },
  {
    code: "PT",
    taxYear: 2024,
    gross: 60000,
    household: { ...MARRIED, ...TWO_CHILDREN },
    // the quotient conjugal halves the base before the scale and doubles the
    // tax after it, and each child is worth €600 off the result
    expectedNet: 43303,
    expectedTax: 10097,
    expectedContributions: 6600,
    tolerance: 0.6,
    source: "art. 69.º CIRS (quociente conjugal) + art. 78.º-A dedução por dependente",
  },

  // Sweden 2024, where the jobbskatteavdrag still climbed more slowly and was
  // still withdrawn again at the top.
  {
    code: "SE",
    taxYear: 2024,
    gross: 400000,
    expectedNet: 317047.41,
    expectedTax: 82952.59,
    expectedContributions: 0,
    expectedEmployerCost: 525680,
    tolerance: 0.6,
    source: "67 kap. 7 § IL (lydelse 2024) + prisbasbelopp 57.300 kr, kommunalskatt 32,37 %",
  },
  {
    code: "SE",
    taxYear: 2024,
    gross: 800000,
    // past the 2024 skiktgräns of 598,500 after the grundavdrag, and past
    // 13.54 price base amounts, where that year still took the credit back
    expectedNet: 553248.47,
    expectedTax: 246751.53,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "Skatteverket — skiktgräns 598.500 kr 2024; avtrappning 3 % över 13,54 pbb",
  },

  // Luxembourg's class 1a, which a single parent belongs to and which the
  // model used to charge as class 1. The tariff is read on the income less a
  // quarter of what it falls short of €79,380 by, so the first €26,460 is
  // untaxed — twice the class 1 band.
  {
    code: "LU",
    gross: 40000,
    household: { children: 1 },
    // taxable 34,113.56, reduced to 22,795.11, which is barely into the 12%
    // band where class 1 would have had it at 20%
    expectedNet: 34861.44,
    expectedTax: 272.12,
    expectedContributions: 4866.44,
    expectedEmployerCost: 44784,
    tolerance: 0.6,
    source: "art. 120bis L.I.R. — un quart du complément à 79.380 € (2025)",
  },
  {
    code: "LU",
    gross: 120000,
    household: { children: 1 },
    // past €51,804 of taxable income, where the statute stops measuring the
    // tariff and lets the tax grow at 39% instead — the point class 1a starts
    // converging on class 1 rather than pulling further away
    expectedNet: 76632.55,
    expectedTax: 28541.01,
    expectedContributions: 14826.44,
    tolerance: 0.6,
    source: "art. 120bis L.I.R. — taux d'accroissement plafonné à 39 % dès 51.804 €",
  },
  {
    code: "LU",
    taxYear: 2024,
    gross: 40000,
    household: { children: 1 },
    // below 2024's €41,814 cap, so the tariff is still being read on the
    // reduced income — taxable 34,113.56 becomes 21,189.84, which is where the
    // relief is largest
    expectedNet: 34119.63,
    expectedTax: 1008.35,
    expectedContributions: 4872.02,
    expectedEmployerCost: 44784,
    tolerance: 0.6,
    source: "art. 120bis L.I.R. 2024 — la moitié du complément à 49.752 €",
  },
  {
    code: "LU",
    taxYear: 2024,
    gross: 60000,
    household: { children: 1 },
    // 2024's class 1a is the older, smaller relief: half the complement to
    // €49,752 and the 39% cap from €41,814, worth €827.70 less tax than class
    // 1 wherever the cap is binding
    expectedNet: 44295.66,
    expectedTax: 8342.32,
    expectedContributions: 7362.02,
    tolerance: 0.6,
    source: "art. 120bis L.I.R. dans sa teneur de l'année d'imposition 2024",
  },
];

checkAgainstSources(
  "derived fixtures — employee households across incomes, marriage and children",
  "employee",
  derivedEmployeeFixtures,
);

// The self-employed fixtures are a different kind of check from the employee
// ones above. No national calculator publishes a comparable one-number answer
// for a freelancer — the regimes branch on activity, opt-ins and expense
// treatment — so each expected value below was worked out by hand from the
// statute named in `source` and then compared against the engine. That catches
// a misread rate or a step in the wrong order, which is what the verification
// pass is for; it does not corroborate the model against a third party the way
// a URSSAF or wynagrodzenia.pl run does. Tolerances are tight because both
// sides read the same published parameters — a drift of a euro is a real
// change, not calculator noise.

const selfEmployedFixtures: Fixture[] = [
  // Lithuania across all three parts of the credit: flat at 5%, unwinding, and
  // spent. The contribution base is 90% of the profit each time, which is what
  // separates the three figures from a plain percentage of revenue.
  {
    code: "LT",
    gross: 20000,
    // 14,000 of profit is under €20,000, so the credit is the full 10 points
    // and the tax is 5% of it; contributions run on 12,600
    expectedNet: 16843,
    expectedTax: 700,
    expectedContributions: 2457,
    tolerance: 0.6,
    source: "GPMĮ 18-2 str. (pajamų mokesčio kreditas) + Sodra: 90% bazė, VSD 12,52%, PSD 6,98%",
  },
  {
    code: "LT",
    gross: 40000,
    // 28,000 of profit is 8,000 into the unwinding, so the credit is worth
    // 4.667 points and the effective rate 10.33%
    expectedNet: 32193,
    expectedTax: 2893,
    expectedContributions: 4914,
    tolerance: 0.6,
    source: "GPMĮ 18-2 str. — kreditas mažėja 2/300 000 už kiekvieną eurą virš 20 000",
  },
  {
    code: "LT",
    gross: 60000,
    // 42,000 of profit is past €35,000, where the credit is gone and the
    // statutory 15% is what is actually paid
    expectedNet: 46329,
    expectedTax: 6300,
    expectedContributions: 7371,
    tolerance: 0.6,
    source: "GPMĮ 6 str. (15% individualiai veiklai) + 30% išlaidų atskaitymas, GPMĮ 18 str. 12 d.",
  },
  {
    code: "LV",
    gross: 60000,
    // 31.07% of the €8,880 minimum base is 2,759.02, and the 51,120 above it
    // meets pension insurance alone at 10% — 7,871.02 in all, which is 13% of
    // the income rather than the 31% the headline rate suggests
    expectedNet: 40397,
    expectedTax: 11732,
    expectedContributions: 7871,
    tolerance: 0.6,
    source: "Par valsts sociālo apdrošināšanu 14. p. — 31,07% no minimālā objekta, 10% no pārsnieguma",
  },
  {
    code: "LV",
    gross: 6000,
    // under twelve minimum wages nothing but the 10% pension contribution is
    // owed, and the non-taxable minimum swallows the rest of the base
    expectedNet: 5400,
    expectedTax: 0,
    expectedContributions: 600,
    tolerance: 0.6,
    source: "Par valsts sociālo apdrošināšanu 14. p. 2. d. — tikai pensiju apdrošināšana",
  },
  {
    code: "SK",
    gross: 60000,
    // expenses stop at the €20,000 cap rather than the 60% that would be
    // 36,000; the 40,000 left divided by 1.486 is a contribution base of
    // 26,917.90, and the allowance is still tapering on what remains
    expectedNet: 42918,
    expectedTax: 4121,
    expectedContributions: 12961,
    tolerance: 0.6,
    source: "§6 ods. 10 zákona č. 595/2003 Z. z. (60%, max 20 000 €) + odvody SZČO 33,15% a 15%",
  },
  {
    code: "SK",
    gross: 12000,
    // the profit divided by 1.486 is only 3,230, so the minimum base of
    // €8,580 takes over and the contributions are more than a third of what
    // the business earned
    expectedNet: 7869,
    expectedTax: 0,
    expectedContributions: 4131,
    tolerance: 0.6,
    source: "Sociálna poisťovňa — minimálny vymeriavací základ 715 € mesačne v roku 2025",
  },
  {
    code: "SI",
    gross: 60000,
    // 40.2% of the whole profit, since it sits between the two bounds, then the
    // scale on the 35,880 that is left
    expectedNet: 28147,
    expectedTax: 7287,
    expectedContributions: 24566,
    tolerance: 0.6,
    source: "ZPIZ-2 in ZZVZZ — 38,2% prispevkov samozaposlenega + 2% za dolgotrajno oskrbo",
  },
  {
    code: "SI",
    gross: 12000,
    // under the minimum base of €17,243.40 a year the contribution stops being
    // a rate: €6,931.85 is owed on €12,000 of profit, and the allowance then
    // wipes out the tax entirely
    expectedNet: 4622,
    expectedTax: 0,
    expectedContributions: 7378,
    tolerance: 0.6,
    source: "Najnižja osnova za prispevke samozaposlenih — 60% povprečne plače, 1.436,95 € mesečno",
  },
  {
    code: "HR",
    gross: 60000,
    // 36.5% on the whole of it, since the income is above the prescribed base
    // and below the ceiling, then the statutory 20% on what is left
    expectedNet: 31920,
    expectedTax: 6180,
    expectedContributions: 21900,
    tolerance: 0.6,
    source: "Zakon o doprinosima — 20% MIO i 16,5% zdravstveno za samostalnu djelatnost",
  },
  {
    code: "HR",
    gross: 10000,
    // below the prescribed €14,024.40 the contribution stops being a rate:
    // €5,118.91 is owed whatever the trade earned, and the allowance then
    // leaves no tax at all
    expectedNet: 4881,
    expectedTax: 0,
    expectedContributions: 5119,
    tolerance: 0.6,
    source: "Naredba NN 137/2024 — osnovica za obrt na dohodak, koeficijent 0,65 (1.168,70 €)",
  },
  {
    code: "HU",
    gross: 12000000,
    // 60% of revenue is income; the first 1,744,800 Ft of it is free of tax but
    // not of the 18.5% and 13% charged on the whole 7,200,000
    expectedNet: 8913720,
    expectedTax: 818280,
    expectedContributions: 2268000,
    tolerance: 0.6,
    source: "1995. évi CXVII. tv. 53. § (40% költséghányad) és 1. sz. melléklet 4.48. pont",
  },
  {
    code: "HU",
    gross: 4000000,
    // 2,400,000 Ft of income is below both floors, so the contributions are
    // charged on the minimum wage and on 112.5% of it instead — 1,155,930 Ft on
    // a trade that earned 2.4 million
    expectedNet: 2745790,
    expectedTax: 98280,
    expectedContributions: 1155930,
    tolerance: 0.6,
    source: "2019. évi CXXII. tv. 40. § — átalányadózó egyéni vállalkozó járulékminimuma",
  },
  {
    code: "GR",
    gross: 30000,
    // the contribution is €3,055.80 whatever the income, and no credit is set
    // against the tax
    expectedNet: 21900,
    expectedTax: 5044,
    expectedContributions: 3056,
    tolerance: 0.6,
    source: "e-ΕΦΚΑ — 1η ασφαλιστική κατηγορία 244,65 € μηνιαίως συν 10 € ανεργίας",
  },
  {
    code: "GR",
    gross: 60000,
    // the same €3,055.80 on twice the income: where an employee would have paid
    // €8,020 the freelancer pays a flat sum, which is the whole difference
    // between the two Greek regimes at this level
    expectedNet: 39989,
    expectedTax: 16955,
    expectedContributions: 3056,
    tolerance: 0.6,
    source: "άρθρο 15 ν. 4172/2013 — κλίμακα χωρίς μείωση φόρου για επιχειρηματική δραστηριότητα",
  },
  {
    code: "FI",
    gross: 30000,
    // YEL at 24.10% and the entrepreneur's own 1.04% come to 7,542 before any
    // tax is computed — a quarter of the business income, and the single
    // biggest difference from a Finnish payslip
    expectedNet: 20897,
    expectedTax: 1331,
    expectedContributions: 7771,
    tolerance: 0.6,
    source: "YEL-maksu 24,10% alle 53-vuotiaalle + yrittäjän päivärahamaksu 1,04%",
  },
  {
    code: "FI",
    gross: 60000,
    // the work income credit reaches business income too, so the only thing
    // separating this from the employee at the same gross is which insurance
    // was bought
    expectedNet: 34936,
    expectedTax: 9504,
    expectedContributions: 15560,
    tolerance: 0.6,
    source: "TVL 125 § — työtulovähennys myös elinkeinotoiminnan ansiotulo-osuudesta",
  },
  {
    code: "CY",
    gross: 60000,
    // 20.6% of contributions is €12,360, but only €12,000 of it — a fifth of
    // income — is deductible, so €360 is taxed as though it had been kept
    expectedNet: 40355,
    expectedTax: 7285,
    expectedContributions: 12360,
    tolerance: 0.6,
    source: "s.14 Income Tax Law 118(I)/2002 — deduction limited to one fifth of income",
  },
  {
    code: "CY",
    gross: 30000,
    // the same cap at half the income: €6,180 paid, €6,000 allowed
    expectedNet: 22920,
    expectedTax: 900,
    expectedContributions: 6180,
    tolerance: 0.6,
    source: "Social Insurance Services — self-employed 16.6% and GHS 4.0% for 2025",
  },
  {
    code: "MT",
    gross: 20000,
    // Class 2 is a straight 15% while the income is under the maximum
    expectedNet: 15400,
    expectedTax: 1600,
    expectedContributions: 3000,
    tolerance: 0.6,
    source: "Social Security Act, Class 2 — 15% of net income",
  },
  {
    code: "MT",
    gross: 60000,
    // past €28,303.35 the contribution stops at €4,245.50, so a larger Maltese
    // business pays no more social security than a middling one
    expectedNet: 44155,
    expectedTax: 11600,
    expectedContributions: 4246,
    tolerance: 0.6,
    source: "Department of Social Security — Class 2 maximum income for 2025",
  },
  {
    code: "LU",
    gross: 60000,
    // both halves of pension and sickness — 22.1% against an employee's 11.05%
    // — and no flat-rate work expenses, since those belong to a salary
    expectedNet: 39905,
    expectedTax: 6108,
    expectedContributions: 13986,
    tolerance: 0.6,
    source: "CCSS — cotisations de l'indépendant: pension 16%, maladie 6,1%",
  },
  {
    code: "LU",
    gross: 20000,
    // below the minimum social wage the base stops falling: €32,444.88 is what
    // is charged, so the contributions come to more than a third of the profit
    // and the tax to nothing at all
    expectedNet: 12489,
    expectedTax: 0,
    expectedContributions: 7511,
    tolerance: 0.6,
    source: "CCSS — assiette minimale égale au salaire social minimum, 2.703,74 € par mois",
  },
  {
    code: "AT",
    gross: 60000,
    // GSVG 26.83% on the whole 60,000 (the ceiling is 90,300) = 16,098. The
    // Grundfreibetrag is 15% of the 43,902 profit left, capped at 4,950, so
    // 38,952 meets the scale.
    expectedNet: 36728,
    expectedTax: 7174,
    expectedContributions: 16098,
    tolerance: 0.6,
    source: "§10(1) Z 3 EStG (capped) + SVS 2025 GSVG rates",
  },
  {
    code: "AT",
    gross: 30000,
    // Under the cap: 15% of a 21,951 profit is 3,292.65 and is taken in full,
    // which pins the other branch of the Grundfreibetrag.
    expectedNet: 20881,
    expectedTax: 1070,
    expectedContributions: 8049,
    tolerance: 0.6,
    source: "§10(1) Z 2 EStG (15% of the first 33,000) + SVS 2025 GSVG rates",
  },
  {
    code: "AT",
    gross: 120000,
    // above the €90,300 annual maximum base, so the contribution has gone flat
    // at 24,227.49 and the income over it meets the scale alone
    expectedNet: 66118,
    expectedTax: 29655,
    expectedContributions: 24227,
    tolerance: 0.6,
    source: "SVS 2025 Höchstbeitragsgrundlage, €7,525 a month",
  },
  // Czechia's four corners: the two statutory floors under the contribution
  // bases, the cap on the lump-sum expenses, and the ceiling over the social
  // base. Every one of them is a place the old model charged the wrong amount.
  //
  // These are worked from the statute, not read off the calculator the
  // employee set uses, and deliberately so: that calculator puts the social
  // base at 50% of profit, where §5b(1) has said 55% since 2024 — "nejméně
  // 50 % daňového základu před rokem 2024 a od roku 2024 55 %". Where a third
  // party and the law disagree, the law is the fixture. It agrees on
  // everything else here, the expense cap and both floors included.
  {
    code: "CZ",
    gross: 600000,
    // Profit 240,000, so 55% of it is 132,000 and 50% is 120,000 — both under
    // the floors, which is the ordinary case rather than the exotic one. The
    // contribution is charged on 195,540 and 279,342 instead.
    expectedNet: 500031,
    expectedTax: 5160,
    expectedContributions: 94809,
    tolerance: 0.6,
    source: "§5b(2) + §14(5) zák. 589/1992 Sb. a §3a(2) zák. 592/1992 Sb. (minimální základy)",
  },
  {
    code: "CZ",
    gross: 1500000,
    // Profit 600,000 clears both floors, so this is the plain 55%/50% case
    expectedNet: 1303980,
    expectedTax: 59160,
    expectedContributions: 136860,
    tolerance: 0.6,
    source: "§5b(1) zák. 589/1992 Sb. (55 %) + §3a(1) zák. 592/1992 Sb. (50 %)",
  },
  {
    code: "CZ",
    gross: 3000000,
    // 60% of 3,000,000 would be 1,800,000, but §7(7)(b) stops the lump sum at
    // 1,200,000 — so profit is 1,800,000, not 1,200,000, and the difference is
    // taxed at 23% and charged contributions on top
    expectedNet: 2340344,
    expectedTax: 249076,
    expectedContributions: 410580,
    tolerance: 0.6,
    source: "§7(7)(b) ZDP (výdaje nejvýše 1 200 000 Kč)",
  },
  {
    code: "CZ",
    gross: 8000000,
    // and here the social base has run into the same 48× ceiling the employee
    // meets, flat at 2,234,736 — while health, which has had no ceiling since
    // 2013, goes on rising
    expectedNet: 5489381,
    expectedTax: 1399076,
    expectedContributions: 1111543,
    tolerance: 0.6,
    source: "§15a(5) zák. 589/1992 Sb. (maximální vyměřovací základ OSVČ)",
  },
  {
    code: "IT",
    gross: 150000,
    // Gestione separata stops at the 2025 massimale of 120,607, so the
    // contribution is flat at 31,442.24 from there up and the income above it
    // carries IRPEF and the surcharges alone.
    expectedNet: 71764.06,
    expectedContributions: 31442.24,
    tolerance: 0.6,
    source: "INPS circolare 27/2025 §6.1 (massimale) + art. 11 TUIR",
  },
  // Rome raised its soglia di esenzione from €12,000 to €14,000 between the
  // two years. A trade is the way to see it on its own: no employment credit
  // moves underneath, so the €116.44 between these two nets is the cliff.
  {
    code: "IT",
    gross: 17500,
    household: { region: "LAZ" },
    // taxable 12,937.75, under Rome's 2025 threshold, so the comunale is off
    expectedNet: 9738.24,
    expectedTax: 3199.51,
    expectedContributions: 4562.25,
    tolerance: 0.6,
    source: "Dipartimento delle Finanze, addizionale comunale 2025 (Roma, esenzione 14.000 €)",
  },
  {
    code: "IT",
    taxYear: 2024,
    gross: 17500,
    household: { region: "LAZ" },
    // the same taxable income, over the 2024 threshold, and 0.9% of it is due
    expectedNet: 9621.8,
    expectedTax: 3315.95,
    expectedContributions: 4562.25,
    tolerance: 0.6,
    source: "Dipartimento delle Finanze, addizionale comunale 2024 (Roma, esenzione 12.000 €)",
  },
  {
    code: "DE",
    gross: 60000,
    // KV 17.1% + PV 3.6% on the full 60,000 (below the 66,150 ceiling) = 12,420.
    // Taxable 47,580 falls in §32a zone 3: y = 3.0137, tax = 9,843 (floored).
    expectedNet: 37737,
    tolerance: 0.6,
    source: "§32a EStG 2025 + 2025 KV/PV rates and Beitragsbemessungsgrenze",
  },
  {
    code: "FR",
    gross: 60000,
    // Micro-BNC: 24.6% social on turnover = 14,760; 34% abatement leaves 39,600
    // taxable, one part, barème 2025 = 4,983.99.
    expectedNet: 40256,
    tolerance: 0.6,
    source: "URSSAF micro-entrepreneur BNC rate 2025 + barème 2025",
  },
  {
    code: "ES",
    gross: 60000,
    // Tramo read on the LGSS net of 4,650/month: the 1,732.03 base charged at
    // 31.4% is 6,526.29 for the year. The 5% allowance on the 53,473.71 left
    // over is capped at 2,000, so the base is 51,473.71; state plus average
    // autonomic scale, less the mínimo personal relieved at scale rates,
    // gives 13,692.27.
    expectedNet: 39781,
    tolerance: 0.6,
    source: "Orden PJC/178/2025 art. 18 + art. 30.2ª RIRPF",
  },
  {
    code: "ES",
    gross: 24000,
    // Below the cap: 5% of the 19,443.92 left after a 4,556.08 quota is
    // 972.20, deducted in full. Pins the uncapped branch of that deduction.
    expectedNet: 16688,
    tolerance: 0.6,
    source: "Orden PJC/178/2025 art. 18 + art. 30.2ª RIRPF",
  },
  {
    code: "ES",
    gross: 76000,
    // The two flat reductions disagree here, which is the point of the case.
    // The tramo is read on the LGSS figure — 5,890/month, uncapped — and stays
    // on the 1,732.03 base; reading it on the tax figure would cross 6,000 and
    // charge the 1,928.10 one.
    expectedNet: 49264,
    tolerance: 0.6,
    source: "art. 308 LGSS tramo definition + Orden PJC/178/2025 art. 18",
  },
  {
    code: "PT",
    gross: 60000,
    // Regime simplificado: SS 21.4% on 70% of turnover = 8,988; coeficiente
    // 0.75 leaves 45,000 taxable; 2025 scale = 11,975.58.
    expectedNet: 39036,
    tolerance: 0.6,
    source: "art. 31 CIRS + Código Contributivo, Lei 55-A/2025 scale",
  },
  {
    code: "NL",
    gross: 60000,
    // Zelfstandigenaftrek 2,470 then MKB-vrijstelling 12.7% leaves 50,223.69
    // belastbare winst; Zvw 5.26% = 2,641.77; box 1 less algemene and
    // arbeidskorting = 11,367.08.
    expectedNet: 45991,
    tolerance: 0.6,
    source: "Belastingdienst 2025 ondernemersaftrek, MKB-vrijstelling and Zvw rate",
  },
  // Romania's three steps, which are three different mechanisms and not one:
  // the pension contribution is charged on a fixed base of 12 or 24 minimum
  // wages rather than on income, while the health contribution is charged on
  // income between a floor of 6 and a ceiling of 60 of them. The old model
  // charged 10% of whatever the income happened to be.
  {
    code: "RO",
    gross: 20000,
    // under 12 minimum wages, so no CAS at all — and under 6, so CASS is
    // charged on 24,300 rather than on the 20,000 actually earned
    expectedNet: 15813,
    expectedTax: 1757,
    expectedContributions: 2430,
    tolerance: 0.6,
    source: "art. 170 alin. (1)-(2) Cod fiscal (plafon minim 6 salarii minime)",
  },
  {
    code: "RO",
    gross: 60000,
    // over 12 minimum wages and under 24: CAS on a base of 48,600 whatever the
    // income, CASS on the income itself
    expectedNet: 37665,
    expectedTax: 4185,
    expectedContributions: 18150,
    tolerance: 0.6,
    source: "art. 148 alin. (4) + art. 170 Cod fiscal",
  },
  {
    code: "RO",
    gross: 300000,
    // both bases have stopped: CAS at 24 minimum wages, CASS at 60. From here
    // up every further leu carries the 10% and nothing else, which is the
    // regressive shape the country page describes.
    expectedNet: 226260,
    expectedTax: 25140,
    expectedContributions: 48600,
    tolerance: 0.6,
    source: "art. 170 alin. (2) Cod fiscal (plafon maxim 60 salarii minime)",
  },
  // Ireland's Class S, which is a flat rate with a floor under it and a
  // surcharge over it rather than the plain percentage it looks like.
  {
    code: "IE",
    gross: 8000,
    // 4.125% of this is €330, and §21 of the Social Welfare Acts will not take
    // less than €650 from anyone liable at all
    expectedNet: 7350,
    expectedTax: 0,
    expectedContributions: 650,
    tolerance: 0.6,
    source: "PRSI Class S 2025 minimum annual contribution €650",
  },
  {
    code: "IE",
    gross: 60000,
    // the Earned Income Credit stands exactly where the PAYE credit does, so
    // an Irish freelancer and an Irish employee on the same money keep the same
    expectedNet: 44979,
    expectedTax: 11200,
    expectedContributions: 3821,
    tolerance: 0.6,
    source: "s.472AB TCA 1997 + Revenue tax rate charts 2025",
  },
  {
    code: "IE",
    gross: 150000,
    // and here the 3% USC surcharge on self-assessed income over €100,000,
    // which is the one thing that does separate the two regimes
    expectedNet: 87069,
    expectedTax: 47200,
    expectedContributions: 15731,
    tolerance: 0.6,
    source: "s.531AN(2) TCA 1997 (3% USC surcharge over €100,000)",
  },
  // Belgium's independent, whose contribution is two rates between three
  // bounds rather than the single rate to a single ceiling it looks like.
  {
    code: "BE",
    gross: 10000,
    // under the minimum base, so the contribution is charged on €17,008.88
    // whatever the income actually was — €3,487 on €10,000
    expectedNet: 6513,
    expectedTax: 0,
    expectedContributions: 3487,
    tolerance: 0.6,
    source: "RSVZ bijdragennota 2025 (minimum I van €17.008,88)",
  },
  {
    code: "BE",
    gross: 60000,
    expectedNet: 34605,
    expectedTax: 13095,
    expectedContributions: 12300,
    tolerance: 0.6,
    source: "RSVZ bijdragennota 2025 (20,50%) + art. 130 WIB92",
  },
  {
    code: "BE",
    gross: 150000,
    // both thresholds passed: 20.5% to €73,447.52, 14.16% from there to
    // €108,238.40, and nothing on the €41,762 above it
    expectedNet: 73111,
    expectedTax: 56906,
    expectedContributions: 19983,
    tolerance: 0.6,
    source: "RSVZ bijdragennota 2025 (14,16% tussen €73.447,52 en €108.238,40)",
  },
  // Sweden's sole trader, where egenavgifter come off before the same two
  // reliefs the employee gets — so the grundavdrag and the jobbskatteavdrag
  // are both read off a smaller income than the invoice.
  {
    code: "SE",
    gross: 200000,
    expectedNet: 124931,
    expectedTax: 17129,
    expectedContributions: 57940,
    tolerance: 0.6,
    source: "Skatteverket egenavgifter 28,97 % + 63 kap. 3 § IL",
  },
  {
    code: "SE",
    gross: 500000,
    expectedNet: 286715,
    expectedTax: 68435,
    expectedContributions: 144850,
    tolerance: 0.6,
    source: "Skatteverket egenavgifter 28,97 % + 67 kap. 7 § IL",
  },
  // A Danish sole trader outside the virksomhedsordning is taxed exactly as an
  // employee is: the same 8% labour market contribution on profit, the same
  // employment allowance earned on it. These land on the employee figures to
  // the øre, which is the point.
  {
    code: "DK",
    gross: 300000,
    expectedNet: 201888,
    expectedTax: 74112,
    expectedContributions: 24000,
    tolerance: 0.6,
    source: "§§4-5 arbejdsmarkedsbidragsloven + §9 J ligningsloven",
  },
  {
    code: "DK",
    gross: 500000,
    expectedNet: 323238,
    expectedTax: 136762,
    expectedContributions: 40000,
    tolerance: 0.6,
    source: "§§4-5 arbejdsmarkedsbidragsloven + Skattestyrelsen satser 2025",
  },
  // Bulgaria's self-insured, whose base is bounded at both ends.
  {
    code: "BG",
    gross: 12000,
    // 25% expenses leave 9,000, which is under the 12,924 minimum insurable
    // income — so the contribution is charged on the minimum instead
    expectedNet: 7866,
    expectedTax: 541,
    expectedContributions: 3593,
    tolerance: 0.6,
    source: "Минимален осигурителен доход за самоосигуряващи се, 1 077 лв./месец",
  },
  {
    code: "BG",
    gross: 60000,
    expectedNet: 44241,
    expectedTax: 3249,
    expectedContributions: 12510,
    tolerance: 0.6,
    source: "чл. 29 ЗДДФЛ (25% нормативно признати разходи) + 27,8% осигуровки",
  },
  {
    code: "BG",
    gross: 100000,
    // and here the same maximum insurable income the employee meets
    expectedNet: 80100,
    expectedTax: 6122,
    expectedContributions: 13778,
    tolerance: 0.6,
    source: "Максимален осигурителен доход 4 130 лв./месец",
  },
  // Estonia's FIE, whose social tax base is bounded at both ends.
  {
    code: "EE",
    gross: 8000,
    // under the minimum base, so the obligation is €3,247.20 — 33% of twelve
    // times the monthly rate, whatever the business actually earned
    expectedNet: 4753,
    expectedTax: 0,
    expectedContributions: 3247,
    tolerance: 0.6,
    source: "SMS § 2 lg 5 (kuumäär 820 €, minimaalne kohustus)",
  },
  {
    code: "EE",
    gross: 60000,
    expectedNet: 31356,
    expectedTax: 8844,
    expectedContributions: 19800,
    tolerance: 0.6,
    source: "SMS § 7 (33%) + TuMS § 4",
  },
  {
    code: "EE",
    gross: 200000,
    // and here the ceiling: ten minimum wages a month, twelve months, so the
    // social tax is flat at €35,085.60 from €106,320 of income up
    expectedNet: 128633,
    expectedTax: 36281,
    expectedContributions: 35086,
    tolerance: 0.6,
    source: "SMS § 2 lg 4 (10-kordne miinimumpalk, 106 320 € 2025. aastal)",
  },
  {
    code: "IS",
    gross: 12000000,
    // reiknað endurgjald carries both sides of the pension and tryggingagjald
    // — 21.85% in all — before the same ladder and the same credit
    expectedNet: 7007750,
    expectedTax: 2370250,
    expectedContributions: 2622000,
    tolerance: 0.6,
    source: "Skatturinn — reiknað endurgjald 2025 (4% + 11,5% + 6,35%)",
  },
  {
    code: "PL",
    gross: 255600,
    // Podatek liniowy: ZUS 21,287.52 (34.09% of 60% of the forecast average
    // wage), health 4.9% of 234,312.48 = 11,481.31 and fully deductible under
    // the 12,900 limit; 19% of 222,831.17 = 42,337.92.
    expectedNet: 180493,
    tolerance: 0.6,
    source: "ustawa o PIT art. 30c + ZUS 2025 declared base",
  },
  // --- United Kingdom: Class 4 in place of Class 1, two points lighter
  {
    code: "GB",
    gross: 60000,
    expectedNet: 46111.4,
    expectedTax: 11432,
    expectedContributions: 2456.6,
    tolerance: 0.6,
    source: "SSCBA s.15 — Class 4 at 6% between £12,570 and £50,270, 2% above",
  },
  {
    code: "GB",
    gross: 130000,
    // the same taper-spent income tax as an employee, over Class 4 instead
    expectedNet: 81440.4,
    expectedTax: 44703,
    expectedContributions: 3856.6,
    tolerance: 0.6,
    source: "ITA 2007 s.10 + SSCBA s.15; Class 2 abolished from April 2024",
  },
  // --- Norway: no minstefradrag on profit, and the 10.9% rate
  {
    code: "NO",
    gross: 300000,
    expectedNet: 223776.8,
    expectedTax: 43523.2,
    expectedContributions: 32700,
    tolerance: 0.6,
    source: "folketrygdloven §23-3 (10,9% næringsinntekt) + intet minstefradrag",
  },
  {
    code: "NO",
    gross: 800000,
    // the whole gap to an employee: 92,000 of deduction never given, and 3.2
    // points more contribution — neither of them deductible from anything
    expectedNet: 529439.5,
    expectedTax: 183360.5,
    expectedContributions: 87200,
    tolerance: 0.6,
    source: "skattevedtaket 2025 + folketrygdloven §23-3",
  },
  {
    code: "CH",
    gross: 120000,
    // 10% of profit to the AHV against an employee's 6.4%, and no lump sum for
    // professional expenses — but the same three scales on what is left
    expectedNet: 90222.75,
    expectedTax: 17777.25,
    expectedContributions: 12000,
    tolerance: 0.6,
    source: "AHVG Art. 8 (10% ab CHF 60 500) + Art. 36 DBG + § 35 StG ZH",
  },
  {
    code: "CH",
    gross: 80000,
    household: { region: "GE" },
    expectedNet: 60395.39,
    expectedTax: 11604.61,
    expectedContributions: 8000,
    tolerance: 0.6,
    source: "AHVG Art. 8 + art. 41 LIPP (barème 2025)",
  },
  {
    code: "CH",
    gross: 200000,
    household: { region: "ZG" },
    expectedNet: 154218.94,
    expectedTax: 25781.06,
    expectedContributions: 20000,
    tolerance: 0.6,
    source: "AHVG Art. 8 + § 35 StG ZG (Grundtarif 2025)",
  },
  // Below CHF 60,500 the AHV charges a smaller share of the whole profit, step
  // by published step: 7.222% here and 5.864% at CHF 30,000, against the 10%
  // the same trade would pay on a franc more than CHF 60,500.
  {
    code: "CH",
    gross: 45000,
    expectedNet: 38538.4,
    expectedTax: 3211.7,
    expectedContributions: 3249.9,
    tolerance: 0.6,
    source: "Merkblatt 2.02, sinkende Beitragsskala (CHF 43 000 – 45 500: 7,222%)",
  },
  {
    code: "CH",
    gross: 30000,
    expectedNet: 26733.12,
    expectedTax: 1507.68,
    expectedContributions: 1759.2,
    tolerance: 0.6,
    source: "Merkblatt 2.02, sinkende Beitragsskala (CHF 28 000 – 30 500: 5,864%)",
  },
  {
    code: "GB",
    taxYear: 2024,
    gross: 60000,
    // Class 4 fell to 6% in April 2024 and stayed there, so a sole trader's
    // 2024 and 2025 come out alike where an employee's employer cost does not
    expectedNet: 46111.4,
    expectedTax: 11432,
    expectedContributions: 2456.6,
    tolerance: 0.6,
    source: "HMRC rates and allowances: NIC, Class 4 at 6% for 2024/25",
  },
  {
    code: "NO",
    taxYear: 2024,
    gross: 300000,
    expectedNet: 218687.4,
    expectedTax: 48312.6,
    expectedContributions: 33000,
    tolerance: 0.6,
    source: "Skatteetaten satser 2024: trygdeavgift næringsinntekt 11,0%",
  },
  {
    code: "CH",
    taxYear: 2024,
    gross: 120000,
    expectedNet: 90174.25,
    expectedTax: 17825.75,
    expectedContributions: 12000,
    tolerance: 0.6,
    source: "BSV Beträge ab 1. Januar 2024 (10% ab CHF 58 800) + Art. 36 DBG 2024",
  },
  {
    code: "IS",
    taxYear: 2024,
    gross: 12000000,
    expectedNet: 6943333.68,
    expectedTax: 2434666.32,
    expectedContributions: 2622000,
    tolerance: 0.6,
    source: "Skatturinn — staðgreiðsla 2024; tryggingagjald og lífeyrir sjálfstætt starfandi",
  },
  {
    code: "PL",
    taxYear: 2024,
    gross: 300000,
    // the flat ZUS a trader pays and the 11,600 zł ceiling on deducting the
    // health contribution, both a year behind 2025's
    expectedNet: 215889.88,
    expectedTax: 51147.27,
    expectedContributions: 32962.85,
    tolerance: 0.6,
    source: "ZUS 2024 (podstawa 4 694,40 zł) + limit odliczenia składki zdrowotnej 11 600 zł",
  },
  {
    code: "CZ",
    taxYear: 2024,
    gross: 800000,
    // the minimum bases are what bite on freelance income, and 2024 was the
    // year the social one rose from a quarter of the average wage to 30%
    expectedNet: 695834.73,
    expectedTax: 17160,
    expectedContributions: 87005.27,
    tolerance: 0.6,
    source: "ČSSZ a VZP — minimální základy OSVČ 2024: 13 191 Kč a 21 983,50 Kč měsíčně",
  },
  {
    code: "RO",
    taxYear: 2024,
    gross: 60000,
    // the pension base is a step function of the minimum wage, not of income:
    // twelve months of RON 3,300 rather than 2025's RON 4,050
    expectedNet: 39690,
    expectedTax: 4410,
    expectedContributions: 15900,
    tolerance: 0.6,
    source: "Codul fiscal art. 148 și 170 — baza CAS 12 salarii minime, CASS pe venit",
  },
  {
    code: "HU",
    taxYear: 2024,
    gross: 12000000,
    // the átalányadó exemption is half a year of the minimum wage, so it moved
    // with it: 1,600,800 forint in 2024 against 1,744,800 in 2025
    expectedNet: 8892120,
    expectedTax: 839880,
    expectedContributions: 2268000,
    tolerance: 0.6,
    source: "Szja tv. 50–53 § — átalányadó, mentes fél év minimálbér (266 800 Ft/hó, 2024)",
  },
  {
    code: "CY",
    taxYear: 2024,
    gross: 80000,
    expectedNet: 53251.54,
    expectedTax: 13112.37,
    expectedContributions: 13636.09,
    tolerance: 0.6,
    source: "Social Insurance Services — self-employed 16.6% to €62,868, GHS 4%, for 2024",
  },
  {
    code: "BG",
    taxYear: 2024,
    gross: 12000,
    // under the minimum insurable income, which stood at BGN 933 a month in
    // 2024: the contribution is a fixed sum rather than a rate on the income
    expectedNet: 8298.76,
    expectedTax: 588.75,
    expectedContributions: 3112.49,
    tolerance: 0.6,
    source: "ЗБДОО 2024 — минимален осигурителен доход за самоосигуряващи се 933 лв.",
  },
  {
    code: "EE",
    taxYear: 2024,
    gross: 40000,
    // the social tax is charged on the profit itself here — above the minimum
    // base of €8,700 and far below the €98,400 ten minimum wages stop it at
    expectedNet: 21440,
    expectedTax: 5360,
    expectedContributions: 13200,
    tolerance: 0.6,
    source: "Maksu- ja Tolliamet — social tax 33%, monthly rate €725 for 2024",
  },
  {
    code: "CH",
    taxYear: 2024,
    gross: 45000,
    // the 2024 scale steps at CHF 43,800 rather than 2025's CHF 43,000, so the
    // same profit is charged 7.469% where the current year charges 7.222%
    expectedNet: 38440.63,
    expectedTax: 3198.32,
    expectedContributions: 3361.05,
    tolerance: 0.6,
    source: "Merkblatt 2.02 Stand 1. Januar 2023, whose bounds the BSV's 2024 sheet confirms",
  },
  {
    code: "MT",
    taxYear: 2024,
    gross: 35000,
    // Class 2's 15% stops at €27,679.35 of income in 2024 — €79.84 a week —
    // and the single table's step has already passed
    expectedNet: 24823.1,
    expectedTax: 6025,
    expectedContributions: 4151.9,
    tolerance: 0.6,
    source: "MTCA Class 2 contribution rates 2024 — SC from €27,679.36",
  },
  {
    code: "SK",
    taxYear: 2024,
    gross: 40000,
    // expenses stop at the €20,000 cap; the base is the €20,000 left over
    // 1.486, and 2024's health rate for a trader is the same 15% as 2025's
    expectedNet: 32023.64,
    expectedTax: 1495.88,
    expectedContributions: 6480.48,
    tolerance: 0.6,
    source: "§6 ods. 10 zákona č. 595/2003 Z. z.; minimálny základ SZČO 652 € mesačne 2024",
  },
  {
    code: "SI",
    taxYear: 2024,
    gross: 120000,
    // above the 2024 ceiling of €7,773.33 a month — three and a half times the
    // €2,220.95 average wage of 2023, not 2024's
    expectedNet: 58189.13,
    expectedTax: 25757.93,
    expectedContributions: 36052.94,
    tolerance: 0.6,
    source: "FURS osnove za prispevke 2024 — najvišja osnova 7.773,33 € mesečno",
  },
  {
    code: "HR",
    taxYear: 2024,
    gross: 10000,
    // below the prescribed base, where a Croatian trade costs a fixed sum: 65%
    // of the €1,560 average is €1,014 a month, and the allowance swallows the
    // rest of what is left
    expectedNet: 5558.68,
    expectedTax: 0,
    expectedContributions: 4441.32,
    tolerance: 0.6,
    source: "NN 150/2023 Naredba za 2024. — osnovica obrtnika 1.014,00 € mjesečno",
  },
  {
    code: "LV",
    taxYear: 2024,
    gross: 60000,
    // 31.07% of twelve times the 2024 minimum wage of €700, then pension
    // insurance alone above it; the allowance is long gone at this income
    expectedNet: 40817.31,
    expectedTax: 11412.81,
    expectedContributions: 7769.88,
    tolerance: 0.6,
    source: "Par valsts sociālo apdrošināšanu 14. p.; minimālā alga 700 € 2024. gadā",
  },
  {
    code: "LT",
    taxYear: 2024,
    gross: 50000,
    // the credit is spent by €35,000 of profit, so the statutory 15% is what is
    // actually paid; the contribution base is 90% of that profit
    expectedNet: 38607.5,
    expectedTax: 5250,
    expectedContributions: 6142.5,
    tolerance: 0.6,
    source: "GPMĮ 18 str. 12 d.; VSD nuo 90 % pajamų, riba 43 VDU (81 816,10 € 2024 m.)",
  },
  {
    code: "GR",
    taxYear: 2024,
    gross: 35000,
    // the first insurance class was €238.22 a month in 2024 after the 3.46%
    // price index, plus the €10 unemployment contribution that never moves
    expectedNet: 25393.67,
    expectedTax: 6627.69,
    expectedContributions: 2978.64,
    tolerance: 0.6,
    source: "e-ΕΦΚΑ εγκύκλιος 4/2024 — 1η ασφαλιστική κατηγορία 238,22 €",
  },
  {
    code: "AT",
    taxYear: 2024,
    gross: 50000,
    // GSVG on the whole of it — 2024's ceiling is 84,840 — and the
    // Grundfreibetrag at 15 % of the 36,585 left, under its 4,950 cap
    expectedNet: 31739.5,
    expectedTax: 4845.5,
    expectedContributions: 13415,
    tolerance: 0.6,
    source: "Beitragsrechtliche Werte 2024 — GSVG 26,83 % bis 7.070 € monatlich",
  },
  {
    code: "BE",
    taxYear: 2024,
    gross: 40000,
    // under 2024's first threshold of €72,810.95, so the whole base meets
    // 20.5 % and the lower rate above it never applies
    expectedNet: 25990.16,
    expectedTax: 5809.84,
    expectedContributions: 8200,
    tolerance: 0.6,
    source: "RSVZ barema 2024 — 20,5 % tot 72.810,95 €",
  },
  {
    code: "FI",
    taxYear: 2024,
    gross: 40000,
    // YEL at 24.10 % plus the entrepreneur's own 1.23 % daily allowance rate,
    // which is 2024's 1.01 % with that year's 0.22-point supplement
    expectedNet: 25732.75,
    expectedTax: 3997.49,
    expectedContributions: 10269.76,
    tolerance: 0.6,
    source: "YEL 24,10 % (ETK 2024) + vakuutetun päivärahamaksu 1,23 %",
  },
  {
    code: "IE",
    taxYear: 2024,
    gross: 60000,
    // Class S at the year's blended 4.025 %, well over the €537.50 minimum,
    // and the 3 % USC surcharge not yet reached
    expectedNet: 44030.38,
    expectedTax: 11850,
    expectedContributions: 4119.62,
    tolerance: 0.6,
    source: "SW14 2024 — Class S 4,025 %, minimum 537,50 €",
  },
  {
    code: "DE",
    taxYear: 2024,
    gross: 60000,
    // 19.7% of the €62,100 ceiling's worth of profit — 14.6 plus 2024's 1.7%
    // average Zusatzbeitrag plus 3.4% Pflege, all of it the member's own
    expectedNet: 37956,
    expectedTax: 10224,
    expectedContributions: 11820,
    tolerance: 0.6,
    source: "§241 SGB V + §242a-Bekanntmachung für 2024 (1,7 %) + Pflege 3,4 %",
  },
  {
    code: "DK",
    taxYear: 2024,
    gross: 350000,
    // a sole trader outside the virksomhedsordning meets exactly the employee's
    // figures, which is the finding rather than an omission: the labour market
    // contribution, the employment allowance and the job allowance all apply to
    // profit as they do to salary
    expectedNet: 230335.08,
    expectedTax: 91664.92,
    expectedContributions: 28000,
    tolerance: 0.6,
    source: "Ligningsloven § 9 J og § 9 K — samme grundlag for overskud som for løn, satser 2024",
  },
  {
    code: "ES",
    taxYear: 2024,
    gross: 40000,
    // LGSS net of €3,100 a month lands in the €2,760–3,190 tramo, whose 2024
    // minimum base is €1,176.47 — where the 2025 table puts €1,437.91
    expectedNet: 28329.54,
    expectedTax: 7251.64,
    expectedContributions: 4418.82,
    tolerance: 0.6,
    source: "Orden PJC/51/2024, art. 16.1 — tabla general de bases mínimas 2024",
  },
  {
    code: "FR",
    taxYear: 2024,
    gross: 50000,
    // the micro-entrepreneur's 23.1%, and the 34% abattement before the
    // barème of the revenus 2024
    expectedNet: 35384.52,
    expectedTax: 3065.48,
    expectedContributions: 11550,
    tolerance: 0.6,
    source: "Décret n° 2024-484 (23,1 % au 1er juillet 2024) + CGI art. 102 ter",
  },
  {
    code: "IT",
    taxYear: 2024,
    gross: 60000,
    // gestione separata at 26.07% on the whole of it, 2024's massimale being
    // €119,650 and far above
    expectedNet: 31191.67,
    expectedTax: 13166.33,
    expectedContributions: 15642,
    tolerance: 0.6,
    source: "INPS circolare 24/2024 — aliquota 26,07 %, massimale 119.650 €",
  },
  {
    code: "LU",
    taxYear: 2024,
    gross: 60000,
    // both halves of the pension and sickness contributions, on a base under
    // 2024's ceiling of €12,854.65 a month
    expectedNet: 39277.14,
    expectedTax: 6730.84,
    expectedContributions: 13992.02,
    tolerance: 0.6,
    source: "Paramètres sociaux au 1er janvier 2024 — SSM 2.570,93 €, plafond 5×",
  },
  {
    code: "NL",
    taxYear: 2024,
    gross: 60000,
    // zelfstandigenaftrek €3,750 and a 13.31% mkb-winstvrijstelling, both
    // larger than the current year's, and Zvw at 5.32%
    expectedNet: 46110.92,
    expectedTax: 11294.88,
    expectedContributions: 2594.2,
    tolerance: 0.6,
    source: "Belastingdienst 2024 — zelfstandigenaftrek, mkb-winstvrijstelling, Zvw 5,32 %",
  },
  {
    code: "PT",
    taxYear: 2024,
    gross: 40000,
    // the simplified regime taxes 75% of turnover and the contribution is
    // 21.4% of 70% of it, neither of which moved between the years
    expectedNet: 27203.61,
    expectedTax: 6804.39,
    expectedContributions: 5992,
    tolerance: 0.6,
    source: "art. 31.º CIRS + art. 68.º na redação da Lei 33/2024",
  },
  {
    code: "SE",
    taxYear: 2024,
    gross: 500000,
    // egenavgifter at 28.97% first, and everything downstream read off what
    // is left of the profit
    expectedNet: 284330.05,
    expectedTax: 70819.95,
    expectedContributions: 144850,
    tolerance: 0.6,
    source: "Skatteverket — egenavgifter 28,97 % inkomstår 2024",
  },
];

checkAgainstSources(
  "official source fixtures — single self-employed, no children",
  "self_employed",
  selfEmployedFixtures,
);

// Which rules that evidence entitles to a `verified` badge is asserted once, in
// provenance.test.ts, against the whole seeded set — so a rule flipped without
// a fixture here is caught there rather than by a second list in this file.

// The four special regimes, which are rule documents rather than code branches
// and so are held to the same standard as everything else. Each one replaces
// part of its country's general computation and leaves the rest alone, and the
// figures below are what that replacement is worth.

const regimeFixtures: Fixture[] = [
  {
    code: "ES",
    regime: "beckham",
    gross: 60000,
    // art. 25.1.f TRLIRNR: 24% on the whole of it, with no personal minimum
    // and no deduction for the contributions, which are still paid in full
    expectedNet: 41782,
    expectedTax: 14400,
    expectedContributions: 3818,
    tolerance: 0.6,
    source: "art. 93 Ley 35/2006 + art. 25.1.f TRLIRNR (24%)",
  },
  {
    code: "ES",
    regime: "beckham",
    gross: 700000,
    // past €600,000, where the second rate is 47% — the same as the top of the
    // general scale, so the regime stops being a saving well before here
    expectedNet: 505182,
    expectedTax: 191000,
    expectedContributions: 3818,
    tolerance: 0.6,
    source: "art. 25.1.f TRLIRNR (47% sobre el exceso de 600.000 €)",
  },
  {
    code: "PT",
    regime: "ifici",
    gross: 60000,
    // art. 58.º-A taxes "os rendimentos líquidos", so the dedução específica
    // comes off first — €53,400 at 20%, not €60,000
    expectedNet: 42720,
    expectedTax: 10680,
    expectedContributions: 6600,
    tolerance: 0.6,
    source: "art. 58.º-A EBF + art. 25.º CIRS (dedução específica)",
  },
  {
    code: "NL",
    regime: "ruling30",
    gross: 60000,
    // €18,000 paid tax-free, and the rest meets box 1 exactly as it would
    // have — including the credits, which taper on the smaller figure
    expectedNet: 52678,
    expectedTax: 7322,
    expectedContributions: 0,
    expectedEmployerCost: 70800,
    tolerance: 0.6,
    source: "Belastingdienst 30%-regeling 2025",
  },
  {
    code: "ES",
    regime: "beckham",
    taxYear: 2024,
    gross: 60000,
    // the regime's own rates did not move; what 2024 held differently is the
    // contribution base, which stops at €56,646 rather than €58,914
    expectedNet: 41935,
    expectedTax: 14400,
    expectedContributions: 3665,
    tolerance: 0.6,
    source: "art. 25.1.f TRLIRNR (24 %) + Orden PJC/51/2024 (base máxima 4.720,50 €/mes)",
  },
  {
    code: "PT",
    regime: "ifici",
    taxYear: 2024,
    gross: 60000,
    // the flat 20% is unchanged; the dedução específica it is charged after is
    // 2024's €4,349.08, so the base is €55,650 and not €55,538
    expectedNet: 42720,
    expectedTax: 10680,
    expectedContributions: 6600,
    tolerance: 0.6,
    source: "art. 58.º-A EBF + art. 25.º CIRS — dedução específica de 2024",
  },
  {
    code: "NL",
    regime: "ruling30",
    taxYear: 2024,
    gross: 60000,
    // €18,000 free and €42,000 through 2024's two-band box 1, where the first
    // band ran to €75,518 at 36.97%
    expectedNet: 52094.12,
    expectedTax: 7905.88,
    expectedContributions: 0,
    expectedEmployerCost: 70800,
    tolerance: 0.6,
    source: "Belastingdienst 2024 — 30%-regeling, WNT-norm € 233.000",
  },
  {
    code: "NL",
    regime: "ruling30",
    gross: 400000,
    // the exemption stops at 30% of the €246,000 WNT norm, so €73,800 is the
    // most anyone gets however large the salary
    expectedNet: 248403,
    expectedTax: 151597,
    expectedContributions: 0,
    tolerance: 0.6,
    source: "Belastingdienst — maximering 30%-regeling op de WNT-norm",
  },
];

checkAgainstSources("special regimes — employee", "employee", regimeFixtures);

const selfEmployedRegimeFixtures: Fixture[] = [
  {
    code: "PL",
    regime: "ryczalt",
    taxYear: 2024,
    gross: 400000,
    // the health contribution is a fixed sum per revenue tier, and every tier
    // is 9% of a share of the previous year's average wage — so all three moved
    expectedNet: 320905.98,
    expectedTax: 44789.5,
    expectedContributions: 34304.52,
    tolerance: 0.6,
    source: "Składka zdrowotna 2024 — 1 258,39 zł miesięcznie powyżej 300 000 zł przychodu",
  },
  {
    code: "PL",
    regime: "ryczalt",
    gross: 255600,
    // second health tier: 769.43 zł a month on revenue between 60,000 and
    // 300,000, half of it deductible from the revenue the 12% then meets
    expectedNet: 197516,
    expectedTax: 27564,
    expectedContributions: 30521,
    tolerance: 0.6,
    source: "Ustawa o zryczałtowanym podatku (12%) + składka zdrowotna 2025",
  },
  {
    code: "PL",
    regime: "ryczalt",
    gross: 400000,
    // and the third tier: 1,384.97 zł a month above 300,000 of revenue
    expectedNet: 317645,
    expectedTax: 44448,
    expectedContributions: 37907,
    tolerance: 0.6,
    source: "Składka zdrowotna 2025 — 9% ze 180% przeciętnego wynagrodzenia",
  },
];

checkAgainstSources(
  "special regimes — self-employed",
  "self_employed",
  selfEmployedRegimeFixtures,
);
