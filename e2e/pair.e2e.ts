import { expect, test, type Page } from "@playwright/test";
import { pairHeadline as headline, pairReady as ready, provenanceLines } from "./support";

/**
 * The pair view: two countries the visitor has shortlisted, side by side. The
 * arithmetic is the ranking's, already proved at the engine seam, and the
 * alignment and crossings are proved in pairModel.test.ts. What is only
 * provable here is that the slug, the shared inputs and the selectors are
 * wired to each other — that a URL names a pair, that changing one side keeps
 * the household, and that reloading the address bar returns the same page.
 */

const table = (page: Page) => page.getByRole("table");

test("names the pair in the URL and states the difference as a headline", async ({ page }) => {
  await page.goto("/compare/de-vs-fr?income=60000");
  await ready(page);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Germany");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("France");

  // annual and monthly, because a salary decision is felt monthly
  await expect(headline(page)).toContainText(/€[\d,]+ more a year/);
  await expect(headline(page)).toContainText(/€[\d,]+ a month/);

  // both sides carry their own provenance, as every other surface does
  await expect(provenanceLines(page)).toHaveCount(2);
});

test("aligns the breakdown line by line, and says where a country has no such line", async ({
  page,
}) => {
  await page.goto("/compare/de-vs-fr?income=60000");
  await ready(page);

  for (const label of [
    "Gross household income",
    "Income tax",
    "Social contributions",
    "Net take-home",
    "Total employer cost",
  ]) {
    await expect(table(page).getByText(label, { exact: true })).toBeVisible();
  }

  const cells = await table(page)
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) => [...row.children].map((cell) => cell.textContent?.trim() ?? "")),
    );

  // every row carries a figure for each side or an explicit blank, and the two
  // countries do not levy the same contributions, so there is at least one blank
  expect(cells.length).toBeGreaterThan(5);
  for (const [label, a, b] of cells) {
    expect(label).not.toBe("");
    for (const amount of [a, b]) expect(amount, label).toMatch(/^(—|(− )?€[\d,]+)$/);
  }
  expect(cells.some(([, a, b]) => a === "—" || b === "—")).toBe(true);

  // and nothing is subtracted twice: the itemised contributions are what the
  // total above them is made of, so what is taken off the gross is exactly the
  // signed lines between it and the net
  const amount = (text: string) => Number(text.replace(/[^\d]/g, ""));
  const netRow = cells.findIndex(([label]) => label === "Net take-home");
  for (const side of [1, 2]) {
    const column = cells.slice(0, netRow + 1).map((row) => row[side]);
    const taken = column
      .filter((text) => text.startsWith("−"))
      .reduce((sum, text) => sum + amount(text), 0);
    expect(Math.abs(amount(column[0]) - taken - amount(column.at(-1)!))).toBeLessThanOrEqual(1);
  }
});

test("compares on purchasing power once the visitor asks it to", async ({ page }) => {
  await page.goto("/compare/de-vs-pl?income=60000");
  await ready(page);
  const nominal = await headline(page).innerText();

  await page.getByRole("checkbox", { name: /Adjust for local prices/ }).check();

  await expect(
    page.getByText(/Compared on net income restated in EU-average prices/),
  ).toBeVisible();
  await expect.poll(async () => headline(page).innerText()).not.toBe(nominal);
});

test("says where along the salary range the ranking flips", async ({ page }) => {
  await page.goto("/compare/de-vs-fr?income=60000");
  await ready(page);

  await expect(
    page.getByText(/The ranking flips at €[\d,]+|leads across the whole range/),
  ).toBeVisible();
});

test("swaps one side of the pair without losing the household", async ({ page }) => {
  await page.goto("/compare/de-vs-fr?income=90000&marital=married&spouse=20000");
  await ready(page);
  const before = await headline(page).innerText();

  await page.getByRole("combobox", { name: "Right" }).click();
  await page.getByRole("option", { name: /Spain/ }).click();

  await expect(page).toHaveURL(/\/compare\/de-vs-es\?/);
  await ready(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Spain");
  expect(await headline(page).innerText()).not.toBe(before);

  // the whole household survived the swap, which is the point of doing it here
  // rather than starting again from the comparison page
  expect(page.url()).toContain("income=90000");
  expect(page.url()).toContain("marital=married");
  expect(page.url()).toContain("spouse=20000");
});

test("reloading the shared URL restores the same comparison", async ({ page }) => {
  const shared = "/compare/de-vs-fr?income=75000&children=2&type=self_employed";
  await page.goto(shared);
  await ready(page);
  const before = await headline(page).innerText();

  await page.reload();
  await ready(page);
  expect(await headline(page).innerText()).toBe(before);
  expect(page.url()).toContain("income=75000");
  expect(page.url()).toContain("children=2");
  expect(page.url()).toContain("type=self_employed");
});
