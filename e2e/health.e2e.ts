import { expect, test, type Page } from "@playwright/test";
import { seededRuleset, type SeededRule } from "./ruleset";
import { STALE_AFTER_DAYS } from "../src/lib/tax/provenance";

const tally = (rules: SeededRule[]) => ({
  verified: rules.filter((r) => r.status === "verified").length,
  draft: rules.filter((r) => r.status === "draft").length,
  stale: rules.filter((r) => r.status === "stale").length,
  unreviewed: rules.filter((r) => r.status === "unreviewed").length,
});

const count = (page: Page, heading: string) =>
  page.locator('[data-slot="card"]').filter({ hasText: heading }).locator("p");

const tableDates = (page: Page) => page.locator("table tbody tr td:nth-child(4)");

async function healthReady(page: Page): Promise<void> {
  await page.goto("/data-health");
  await expect(page.getByText("Loading…")).toBeHidden();
  await expect(tableDates(page).first()).toBeVisible();
}

test("the counts on the data health page are the statuses the database holds", async ({ page }) => {
  const rules = (await seededRuleset()).rules;
  const counts = tally(rules);
  expect(counts.verified).toBeGreaterThan(0);
  expect(counts.draft).toBeGreaterThan(0);

  await healthReady(page);

  await expect(count(page, "Verified")).toHaveText(`${counts.verified} / ${rules.length}`);
  await expect(count(page, "Draft")).toHaveText(String(counts.draft));
  await expect(count(page, "Stale")).toHaveText(String(counts.stale));
  await expect(count(page, "Auto-updated, unreviewed")).toHaveText(String(counts.unreviewed));
  const printed = await Promise.all(
    ["Verified", "Draft", "Stale", "Auto-updated, unreviewed"].map(async (heading) =>
      Number(/^\d+/.exec(await count(page, heading).innerText())?.[0]),
    ),
  );
  expect(printed.reduce((a, b) => a + b)).toBe(rules.length);

  await expect(tableDates(page)).toHaveCount(rules.length);
  for (const [status, expected] of Object.entries(counts)) {
    const badges = page.locator("table").locator('[data-slot="badge"]').getByText(status, {
      exact: true,
    });
    await expect(badges, status).toHaveCount(expected);
  }

  await expect(page.getByText(`Rules are flagged stale after ${STALE_AFTER_DAYS} days.`)).toBeVisible();
});

test("every price level is disclosed with the source and year it came from", async ({ page }) => {
  await healthReady(page);

  const levels = page.locator("section").filter({ hasText: "Price levels" }).locator("p");
  const printed = await levels.allInnerTexts();
  expect(printed.length).toBeGreaterThan(0);
  for (const line of printed.filter((l) => /EU27 = 100/.test(l))) {
    expect(line, line).toMatch(/: \d+(\.\d+)? \(EU27 = 100, \d{4}\)/);
    expect(line, line).toMatch(/verified \d{4}-\d{2}-\d{2}/);
  }
  await expect(levels.getByRole("link", { name: /Eurostat/ }).first()).toBeVisible();
});

test("the maintainer is pointed at the oldest verification there is", async ({ page }) => {
  const rules = (await seededRuleset()).rules;
  const checked = rules
    .filter((r) => r.status === "verified" || r.status === "stale")
    .map((r) => r.verifiedAt)
    .sort();
  expect(checked.length).toBeGreaterThan(0);

  await healthReady(page);

  await expect(page.getByText(/^Oldest verification: /)).toContainText(checked[0]);

  const listed = await tableDates(page).allInnerTexts();
  expect(listed).toEqual([...listed].sort());
});
