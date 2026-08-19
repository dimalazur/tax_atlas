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

/**
 * The three switches that change what a country is *ranked on* rather than what
 * the household is: a special regime, which changes the rules a country's own
 * number is computed under, and the price and rent adjustments, which change
 * which figure the whole list is sorted by.
 *
 * The arithmetic belongs to the engine and cost seams, which already hold it.
 * What is only provable here is that the switch reaches the ranking at all, that
 * the card still shows the untouched figure beside the adjusted one, and that
 * the choice rides the URL — a comparison whose terms cannot be shared is not
 * the comparison the visitor made.
 */

/** best first is what every one of these rankings claims to be */
const bestFirst = (figures: number[]) => [...figures].sort((a, b) => b - a);

test("a special regime is applied to its own country alone, badged, and carried in the URL", async ({
  page,
}) => {
  // €90,000: high enough that Spain's general scale and a 24% flat rate cannot
  // agree, so a regime that failed to reach the engine would show as no change
  await page.goto("/?income=90000");
  await ready(page);

  const before = byCountry(await ranking(page));
  const generalOrder = await rankedCountries(page);
  await expect(cards(page).filter({ hasText: "special regime" })).toHaveCount(0);

  // the picker lives inside the card it applies to, so the card is opened first
  await cards(page).filter({ hasText: "Spain" }).click();
  await page.getByRole("combobox", { name: "Tax regime" }).click();
  await page.getByRole("option", { name: /Beckham law/ }).click();

  await expect
    .poll(async () => byCountry(await ranking(page)).Spain.regime)
    .not.toBe(before.Spain.regime);
  const after = byCountry(await ranking(page));

  // story 21: the badge is on the card the regime was chosen for and on no
  // other, so a screenshot of this comparison cannot silently mix regimes
  expect(after.Spain.regime).toMatch(/^special regime · Beckham law/);
  await expect(cards(page).filter({ hasText: "special regime" })).toHaveCount(1);

  // a flat 24% at this income is not the general scale, and it is Spain's alone
  expect(after.Spain.yearlyNetEUR).toBeGreaterThan(before.Spain.yearlyNetEUR);
  for (const row of Object.values(after)) {
    if (row.country === "Spain") continue;
    expect(row.yearlyNetEUR, row.country).toBe(before[row.country].yearlyNetEUR);
    expect(row.regime, row.country).toBe(before[row.country].regime);
  }

  // and the ranking is a ranking of the new number: a regime that moved a net
  // by five figures without moving the country is a regime shown, not applied
  const withRegime = await rankedCountries(page);
  expect(withRegime).not.toEqual(generalOrder);
  expect(Object.values(after).map((r) => r.yearlyNetEUR)).toEqual(
    bestFirst(Object.values(after).map((r) => r.yearlyNetEUR)),
  );

  expect(page.url()).toContain("regime=ES:beckham");
  await page.reload();
  await ready(page);
  expect(byCountry(await ranking(page)).Spain).toEqual(after.Spain);

  // story 19: off again, and the comparison is the one it started as — a toggle
  // that cannot be untoggled is a decision the visitor cannot take back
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
    // story 31: both figures on the card, so either can be quoted — and the
    // nominal one is the same number the unadjusted ranking showed, because an
    // adjustment restates what a country pays rather than changing it
    expect(card.caption, card.country).toBe("net, EU-average prices");
    expect(card.nominalEUR, card.country).toBe(nominal[card.country].yearlyNetEUR);

    // story 32: the index each country was divided by is on the card, and it is
    // the one that moved the number — cheaper than the EU average buys more
    expect(card.priceLevel, card.country).toBeDefined();
    expect(card.headlineEUR > card.nominalEUR, `${card.country} at ${card.priceLevel}`).toBe(
      card.priceLevel! < 100,
    );
  }

  // and the list is in the order of the figure it now prints, not the old one
  const figures = adjusted.map((c) => c.headlineEUR);
  expect(figures).toEqual(bestFirst(figures));

  // story 33: shared as seen, or the ranking someone else opens is a different one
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
    // story 66: the rent is shown, not merely applied, so it can be disagreed
    // with — and the headline is the subtraction the card itself displays, from
    // the same net the ranking showed before any housing was chosen
    expect(card.caption, card.country).toBe("after rent / year");
    expect(card.nominalEUR, card.country).toBe(nominal[card.country].yearlyNetEUR);
    expect(card.rentEUR, card.country).toBeGreaterThan(0);
    expect(card.headlineEUR, card.country).toBe(card.nominalEUR - card.rentEUR!);
  }

  // story 67: a salary advantage eaten by rent stops leading the list
  const figures = left.map((c) => c.headlineEUR);
  expect(figures).toEqual(bestFirst(figures));

  expect(page.url()).toContain("housing=capital-2");
});
