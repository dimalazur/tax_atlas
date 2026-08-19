import { expect, test, type Page } from "@playwright/test";
import { cards, headlines, kept, rankedCountries, ready } from "./support";

/**
 * The same countries and the same household from three sides: what the worker
 * keeps, what the payer spends, and what gross a wanted net costs. The
 * arithmetic belongs to the engine and the solver, both proved at their own
 * seams. What is only provable here is that the switch changes the question —
 * that the figure on the card is the one the perspective named on screen says
 * it is, and that the order follows it.
 */

const view = (page: Page, name: RegExp) => page.getByRole("radio", { name });

const ascending = (xs: number[]) => xs.every((x, i) => i === 0 || xs[i - 1] <= x);

test("ranks by what an employer spends, and names that as the perspective", async ({ page }) => {
  await page.goto("/?income=60000");
  await ready(page);
  const byNet = await rankedCountries(page);

  await view(page, /What an employer spends/).click();
  await expect(page.getByText(/Ranked by what an employer parts with/)).toBeVisible();

  const spent = await headlines(page);
  for (const h of spent) expect(h.caption).toBe("employer cost / year");
  expect(ascending(spent.map((h) => h.amount))).toBe(true);

  // the same countries, a different question, so a different order
  const byCost = await rankedCountries(page);
  expect([...byCost].sort()).toEqual([...byNet].sort());
  expect(byCost).not.toEqual(byNet);

  // and the wedge is stated per country, which is what the view is for
  await expect(page.getByText(/the worker keeps \d+\.\d% of what an employer spends/).first()).toBeVisible();
});

test("calls the payer a client once the worker is self-employed", async ({ page }) => {
  await page.goto("/?income=60000&view=cost&type=self_employed");
  await ready(page);

  // the page says outright that this view cannot rank a contractor by cost,
  // rather than presenting a ranking whose figures are all the same number
  await expect(page.getByText(/A client owes nothing on top of an invoice/)).toBeVisible();
  for (const h of await headlines(page)) expect(h.caption).toBe("invoice total / year");

  // nobody pays contributions on top of an invoice, so every country costs the
  // client the same and the order falls to what the contractor keeps of it
  const invoices = (await headlines(page)).map((h) => h.amount);
  expect(new Set(invoices).size).toBe(1);
  const left = await kept(page);
  expect(left).toEqual([...left].sort((a, b) => b - a));
});

test("solves for the gross a wanted net costs, cheapest country first", async ({ page }) => {
  await page.goto("/?income=60000");
  await ready(page);

  await view(page, /The gross a net costs/).click();
  await expect(page.getByRole("textbox", { name: "Net income you want" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Gross annual income" })).toBeHidden();

  await page.getByRole("textbox", { name: "Net income you want" }).fill("42000");
  await expect(page.getByText("€3,500 a month, take-home")).toBeVisible();

  await expect
    .poll(async () => (await headlines(page)).every((h) => h.caption === "gross needed / year"))
    .toBe(true);

  const asked = await headlines(page);
  expect(ascending(asked.map((h) => h.amount))).toBe(true);

  // every country lands on the net that was asked for — the round trip the
  // solver promises, read off the page rather than out of the model
  for (const card of await cards(page).allInnerTexts()) {
    expect(card, card.split("\n")[2]).toContain("keeps €42,000");
  }

  // what pricing a rate against a salary actually needs: the same take-home,
  // costed both ways, on the same card
  for (const card of await cards(page).allInnerTexts()) {
    expect(card, card.split("\n")[2]).toMatch(/as a contractor: invoice €[\d,]+/);
  }

  // the gross is found, not typed, so it survives a reload of the shared URL
  expect(page.url()).toContain("view=gross");
  expect(page.url()).toContain("net=42000");
  await page.reload();
  await ready(page);
  expect((await headlines(page)).map((h) => h.amount)).toEqual(asked.map((h) => h.amount));
});
