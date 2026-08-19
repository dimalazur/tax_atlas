import { expect, test, type Page } from "@playwright/test";
import {
  LAUNCH_COUNTRIES,
  adjustedCards,
  byCountry,
  cards,
  priceSwitch,
  provenanceLines,
  ranking,
  ready,
  taxYears,
} from "./support";

/**
 * The comparison as a user drives it: type an income, change the household,
 * watch the ranking move. The engine already proves the arithmetic against the
 * official calculators, and the property checks — net rises with gross, net
 * never exceeds gross — belong to that seam too. What is only provable here is
 * that the form, the live query and the engine are wired to each other at all.
 *
 * So the assertions compare two states of the page rather than pinning euro
 * amounts: a fixture naming a number belongs in fixtures.test.ts, where it can
 * also name the official source the number came from.
 *
 * The form's controls are addressed by role and label rather than by id. The
 * pickers are Radix buttons rather than native inputs, so this doubles as a
 * check that each one still carries the accessible name its label gives it.
 */

// exact, or the spouse's field — "Spouse gross annual income (EUR)" — answers to
// the same name once the household is married
const income = (page: Page) =>
  page.getByRole("textbox", { name: "Gross annual income", exact: true });

/** absent, not merely hidden, until the household is married */
const spouseIncome = (page: Page) =>
  page.getByRole("textbox", { name: /^Spouse gross annual income/ });

test("ranks a card per country by net income, and re-ranks as the income is typed", async ({
  page,
}) => {
  await page.goto("/");
  await ready(page);

  const atDefault = await ranking(page);
  expect(atDefault.map((r) => r.country)).toEqual(expect.arrayContaining(LAUNCH_COUNTRIES));

  await income(page).fill("90000");
  await expect
    .poll(async () => (await ranking(page))[0].yearlyNetEUR)
    .not.toBe(atDefault[0].yearlyNetEUR);

  const raised = await ranking(page);
  // the same countries, still all of them — a re-rank must not drop anyone
  expect(raised.map((r) => r.country).sort()).toEqual(atDefault.map((r) => r.country).sort());
  expect(raised.map((r) => r.country)).toEqual(expect.arrayContaining(LAUNCH_COUNTRIES));

  // the ranking's whole promise: best net first, and the printed rank agrees
  expect(raised.map((r) => r.yearlyNetEUR)).toEqual(
    [...raised].sort((a, b) => b.yearlyNetEUR - a.yearlyNetEUR).map((r) => r.yearlyNetEUR),
  );
  expect(raised.map((r) => r.rank)).toEqual(raised.map((_, i) => i + 1));
});

test("switching to self-employed renames every regime and reorders the ranking", async ({
  page,
}) => {
  await page.goto("/?income=60000");
  await ready(page);

  const asEmployee = byCountry(await ranking(page));

  await page.getByRole("radio", { name: "Self-employed" }).click();
  await expect
    .poll(async () => byCountry(await ranking(page)).Germany.regime)
    .not.toBe(asEmployee.Germany.regime);

  const asSelfEmployed = await ranking(page);

  // every country models its own self-employment regime, so every label moves
  for (const row of asSelfEmployed) {
    expect(row.regime, row.country).not.toBe(asEmployee[row.country].regime);
  }

  // and because those regimes differ from each other, so does the order they produce
  expect(asSelfEmployed.map((r) => r.country)).not.toEqual(
    Object.values(asEmployee)
      .sort((a, b) => a.rank - b.rank)
      .map((r) => r.country),
  );
});

test("marrying reveals the spouse field, and the spouse's income changes every result", async ({
  page,
}) => {
  await page.goto("/?income=60000");
  await ready(page);

  const single = byCountry(await ranking(page));
  await expect(spouseIncome(page)).toBeHidden();

  await page.getByRole("radio", { name: "Married" }).click();
  await expect(spouseIncome(page)).toBeVisible();
  await spouseIncome(page).fill("30000");

  await expect
    .poll(async () => byCountry(await ranking(page)).Germany.yearlyNetEUR)
    .not.toBe(single.Germany.yearlyNetEUR);

  // the result is the household's, not the earner's — so a second income moves
  // every country's number, whatever each one's joint-taxation mechanism does
  // with it. Which direction, and by how much, is the engine fixtures' business.
  for (const row of await ranking(page)) {
    expect(row.yearlyNetEUR, row.country).not.toBe(single[row.country].yearlyNetEUR);
  }
});

test("a shared URL brings the whole comparison back, form and all", async ({ page }) => {
  await page.goto("/");
  await ready(page);

  // a household that touches several parts of the URL scheme at once, because
  // the failure worth catching is one input being restored and another not
  await income(page).fill("85000");
  await page.getByRole("radio", { name: "Married" }).click();
  await spouseIncome(page).fill("24000");
  await page.getByRole("combobox", { name: "Children" }).click();
  await page.getByRole("option", { name: "2", exact: true }).click();
  await priceSwitch(page).check();

  // the address bar is the whole of what gets shared: every input above is in
  // it, and nothing left at its default is — which the snapshot seam pins in
  // detail, so what matters here is that the form's own writing reaches it
  await expect
    .poll(() => [...new URL(page.url()).searchParams].map(([k, v]) => `${k}=${v}`).sort())
    .toEqual(["children=2", "col=1", "income=85000", "marital=married", "spouse=24000"]);
  const shared = page.url();
  const asBuilt = await adjustedCards(page);

  // opened cold in another tab, which is how a shared link is actually met —
  // nothing of this page's state is in play, only the URL
  const recipient = await page.context().newPage();
  await recipient.goto(shared);
  await ready(recipient);

  expect(await adjustedCards(recipient)).toEqual(asBuilt);
  // and the form came back with it, so the recipient can carry on editing
  // rather than re-entering a household they were sent
  await expect(income(recipient)).toHaveValue("85000");
  await expect(spouseIncome(recipient)).toHaveValue("24000");
  await expect(recipient.getByRole("radio", { name: "Married" })).toBeChecked();
  await expect(recipient.getByRole("combobox", { name: "Children" })).toHaveText("2");
  await expect(priceSwitch(recipient)).toBeChecked();
  // reading it back and writing it out again changes nothing, so the link the
  // recipient would share on is the same link
  expect(recipient.url()).toBe(shared);
});

test("a comparison of a past year says which countries could not answer for it", async ({
  page,
}) => {
  await page.goto("/?income=60000&year=2024");
  await ready(page);

  // only some countries' prior years have been transcribed, so this ranking is
  // a mixture — which is honest only because each card says which year it is
  const years = await taxYears(page);
  const answered = years.filter((y) => y.year === 2024);
  const fellBack = years.filter((y) => y.missing !== null);
  expect(answered.length).toBeGreaterThan(0);
  expect(fellBack.length).toBeGreaterThan(0);
  expect(answered.length + fellBack.length).toBe(years.length);

  for (const y of fellBack) {
    // the gap is named, and what answered instead is not the year it names
    expect(y.missing, y.country).toBe(2024);
    expect(y.year, y.country).not.toBe(2024);
  }
  for (const y of answered) expect(y.missing, y.country).toBeNull();

  // and where nothing was asked for, nothing is missing: the latest year is the
  // answer rather than a substitute for one
  await page.goto("/?income=60000");
  await ready(page);
  for (const y of await taxYears(page)) expect(y.missing, y.country).toBeNull();
});

test("expanding a card shows the itemised breakdown and the rule's source", async ({ page }) => {
  await page.goto("/?income=60000");
  await ready(page);

  // closed cards keep their breakdown out of the DOM, so with one card open
  // every assertion below can be made against the page as a whole
  await expect(page.getByText("Gross household income")).toHaveCount(0);

  await cards(page).filter({ hasText: "Germany" }).click();

  // exact, because the page's own header prose talks about net take-home pay too
  for (const label of ["Gross household income", "Income tax", "Net take-home"]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  for (const line of [/Marginal rate: \d/, /Total employer cost: €/]) {
    await expect(page.getByText(line)).toBeVisible();
  }

  // The point of a breakdown is that deductions are named, not summed into one
  // figure — so every subtracted amount must sit opposite a label, and there
  // must be more of them than the income-tax line alone.
  const deductions = page.getByText(/^− €[\d,]+$/);
  const labels = await deductions.evaluateAll((amounts) =>
    amounts.map((a) => a.previousElementSibling?.textContent?.trim() ?? ""),
  );
  expect(labels.length).toBeGreaterThan(1);
  expect(labels).toContain("Income tax");
  for (const label of labels) expect(label).not.toBe("");

  const provenance = provenanceLines(page);
  await expect(provenance).toHaveCount(1);
  await expect(provenance).toContainText(/last verified \d{4}-\d{2}-\d{2}/);
  await expect(provenance.getByRole("link")).toHaveAttribute("href", /^https?:\/\//);
});
