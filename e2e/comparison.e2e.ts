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

const income = (page: Page) =>
  page.getByRole("textbox", { name: "Gross annual income", exact: true });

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
  expect(raised.map((r) => r.country).sort()).toEqual(atDefault.map((r) => r.country).sort());
  expect(raised.map((r) => r.country)).toEqual(expect.arrayContaining(LAUNCH_COUNTRIES));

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

  for (const row of asSelfEmployed) {
    expect(row.regime, row.country).not.toBe(asEmployee[row.country].regime);
  }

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

  for (const row of await ranking(page)) {
    expect(row.yearlyNetEUR, row.country).not.toBe(single[row.country].yearlyNetEUR);
  }
});

test("a shared URL brings the whole comparison back, form and all", async ({ page }) => {
  await page.goto("/");
  await ready(page);

  await income(page).fill("85000");
  await page.getByRole("radio", { name: "Married" }).click();
  await spouseIncome(page).fill("24000");
  await page.getByRole("combobox", { name: "Children" }).click();
  await page.getByRole("option", { name: "2", exact: true }).click();
  await priceSwitch(page).check();

  await expect
    .poll(() => [...new URL(page.url()).searchParams].map(([k, v]) => `${k}=${v}`).sort())
    .toEqual(["children=2", "col=1", "income=85000", "marital=married", "spouse=24000"]);
  const shared = page.url();
  const asBuilt = await adjustedCards(page);

  const recipient = await page.context().newPage();
  await recipient.goto(shared);
  await ready(recipient);

  expect(await adjustedCards(recipient)).toEqual(asBuilt);
  await expect(income(recipient)).toHaveValue("85000");
  await expect(spouseIncome(recipient)).toHaveValue("24000");
  await expect(recipient.getByRole("radio", { name: "Married" })).toBeChecked();
  await expect(recipient.getByRole("combobox", { name: "Children" })).toHaveText("2");
  await expect(priceSwitch(recipient)).toBeChecked();
  expect(recipient.url()).toBe(shared);
});

test("a comparison of a past year says which countries could not answer for it", async ({
  page,
}) => {
  await page.goto("/?income=60000&year=2024");
  await ready(page);

  const years = await taxYears(page);
  const answered = years.filter((y) => y.year === 2024);
  const fellBack = years.filter((y) => y.missing !== null);
  expect(answered.length).toBeGreaterThan(0);
  expect(fellBack.length).toBeGreaterThan(0);
  expect(answered.length + fellBack.length).toBe(years.length);

  for (const y of fellBack) {
    expect(y.missing, y.country).toBe(2024);
    expect(y.year, y.country).not.toBe(2024);
  }
  for (const y of answered) expect(y.missing, y.country).toBeNull();

  await page.goto("/?income=60000");
  await ready(page);
  for (const y of await taxYears(page)) expect(y.missing, y.country).toBeNull();
});

test("expanding a card shows the itemised breakdown and the rule's source", async ({ page }) => {
  await page.goto("/?income=60000");
  await ready(page);

  await expect(page.getByText("Gross household income")).toHaveCount(0);

  await cards(page).filter({ hasText: "Germany" }).click();

  for (const label of ["Gross household income", "Income tax", "Net take-home"]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  for (const line of [/Marginal rate: \d/, /Total employer cost: €/]) {
    await expect(page.getByText(line)).toBeVisible();
  }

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
