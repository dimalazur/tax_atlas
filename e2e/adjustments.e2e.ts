import { expect, test } from "@playwright/test";
import {
  adjustedCards,
  byCountry,
  cards,
  dwellingSelect,
  priceSwitch,
  ranking,
  rankedCountries,
  ready,
} from "./support";

const bestFirst = (figures: number[]) => [...figures].sort((a, b) => b - a);

test("a special regime is applied to its own country alone, badged, and carried in the URL", async ({
  page,
}) => {
  await page.goto("/?income=90000");
  await ready(page);

  const before = byCountry(await ranking(page));
  const generalOrder = await rankedCountries(page);
  await expect(cards(page).filter({ hasText: "special regime" })).toHaveCount(0);

  await cards(page).filter({ hasText: "Spain" }).click();
  await page.getByRole("combobox", { name: "Tax regime" }).click();
  await page.getByRole("option", { name: /Beckham law/ }).click();

  await expect
    .poll(async () => byCountry(await ranking(page)).Spain.regime)
    .not.toBe(before.Spain.regime);
  const after = byCountry(await ranking(page));

  expect(after.Spain.regime).toMatch(/^special regime · Beckham law/);
  await expect(cards(page).filter({ hasText: "special regime" })).toHaveCount(1);

  expect(after.Spain.yearlyNetEUR).toBeGreaterThan(before.Spain.yearlyNetEUR);
  for (const row of Object.values(after)) {
    if (row.country === "Spain") continue;
    expect(row.yearlyNetEUR, row.country).toBe(before[row.country].yearlyNetEUR);
    expect(row.regime, row.country).toBe(before[row.country].regime);
  }

  const withRegime = await rankedCountries(page);
  expect(withRegime).not.toEqual(generalOrder);
  expect(Object.values(after).map((r) => r.yearlyNetEUR)).toEqual(
    bestFirst(Object.values(after).map((r) => r.yearlyNetEUR)),
  );

  expect(page.url()).toContain("regime=ES:beckham");
  await page.reload();
  await ready(page);
  expect(byCountry(await ranking(page)).Spain).toEqual(after.Spain);

  await cards(page).filter({ hasText: "Spain" }).click();
  await page.getByRole("combobox", { name: "Tax regime" }).click();
  await page.getByRole("option", { name: "General regime" }).click();

  await expect(cards(page).filter({ hasText: "special regime" })).toHaveCount(0);
  await expect.poll(async () => await rankedCountries(page)).toEqual(generalOrder);
  expect(page.url()).not.toContain("regime=");
});

test("adjusting for prices re-sorts the ranking and keeps the nominal figure beside it", async ({
  page,
}) => {
  await page.goto("/?income=60000");
  await ready(page);

  const nominal = byCountry(await ranking(page));
  const nominalOrder = await rankedCountries(page);

  await priceSwitch(page).check();
  await expect(page.getByText("Ranked by net income restated in EU-average prices.")).toBeVisible();
  await expect.poll(async () => (await rankedCountries(page)).join()).not.toBe(nominalOrder.join());

  const adjusted = await adjustedCards(page);
  for (const card of adjusted) {
    expect(card.caption, card.country).toBe("net, EU-average prices");
    expect(card.nominalEUR, card.country).toBe(nominal[card.country].yearlyNetEUR);

    expect(card.priceLevel, card.country).toBeDefined();
    expect(card.headlineEUR > card.nominalEUR, `${card.country} at ${card.priceLevel}`).toBe(
      card.priceLevel! < 100,
    );
  }

  const figures = adjusted.map((c) => c.headlineEUR);
  expect(figures).toEqual(bestFirst(figures));

  expect(page.url()).toContain("col=1");
  await page.reload();
  await ready(page);
  expect(await rankedCountries(page)).toEqual(adjusted.map((c) => c.country));
});

test("subtracting rent ranks on what is left after housing, and names what it took off", async ({
  page,
}) => {
  await page.goto("/?income=60000");
  await ready(page);

  const nominal = byCountry(await ranking(page));
  const beforeHousing = await rankedCountries(page);

  await dwellingSelect(page).selectOption({ label: "2-bedroom, capital" });
  await expect(page.getByText("Ranked by net income after rent.")).toBeVisible();
  await expect
    .poll(async () => (await rankedCountries(page)).join())
    .not.toBe(beforeHousing.join());

  const left = await adjustedCards(page);
  for (const card of left) {
    expect(card.caption, card.country).toBe("after rent / year");
    expect(card.nominalEUR, card.country).toBe(nominal[card.country].yearlyNetEUR);
    expect(card.rentEUR, card.country).toBeGreaterThan(0);
    expect(card.headlineEUR, card.country).toBe(card.nominalEUR - card.rentEUR!);
  }

  const figures = left.map((c) => c.headlineEUR);
  expect(figures).toEqual(bestFirst(figures));

  expect(page.url()).toContain("housing=capital-2");
});
