import { expect, test, type Page } from "@playwright/test";
import { seededRuleset, type SeededRule } from "./ruleset";
// the policy the page describes and the policy the cron enforces have to be the
// same number, so the test reads the one the code uses rather than repeating it
import { STALE_AFTER_DAYS } from "../src/lib/tax/provenance";

/**
 * The page that reports the dataset's standing. Its whole value is that the
 * counts are the real ones, so they are checked against the database rather
 * than against the page's own arithmetic — a page that counted only the rules
 * it managed to render would report itself healthy for the wrong reason.
 */

const tally = (rules: SeededRule[]) => ({
  verified: rules.filter((r) => r.status === "verified").length,
  draft: rules.filter((r) => r.status === "draft").length,
  stale: rules.filter((r) => r.status === "stale").length,
  unreviewed: rules.filter((r) => r.status === "unreviewed").length,
});

/** the figure on the count card under a given heading */
const count = (page: Page, heading: string) =>
  page.locator('[data-slot="card"]').filter({ hasText: heading }).locator("p");

/** the verification dates in the all-rules table, in the order it lists them */
const tableDates = (page: Page) => page.locator("table tbody tr td:nth-child(4)");

async function healthReady(page: Page): Promise<void> {
  await page.goto("/data-health");
  await expect(page.getByText("Loading…")).toBeHidden();
  await expect(tableDates(page).first()).toBeVisible();
}

test("the counts on the data health page are the statuses the database holds", async ({ page }) => {
  const rules = (await seededRuleset()).rules;
  const counts = tally(rules);
  // the dataset really does hold both of these, so the two assertions below
  // that matter cannot pass by finding nothing
  expect(counts.verified).toBeGreaterThan(0);
  expect(counts.draft).toBeGreaterThan(0);

  await healthReady(page);

  await expect(count(page, "Verified")).toHaveText(`${counts.verified} / ${rules.length}`);
  await expect(count(page, "Draft")).toHaveText(String(counts.draft));
  // nothing is stale or unreviewed in the seeded dataset — a rule goes stale by
  // ageing and unreviewed by an automated write, neither of which seeding does.
  // So these two only pin that the page prints a real zero; what stops a
  // miscounted status hiding behind one is that the four must still account for
  // every rule between them.
  await expect(count(page, "Stale")).toHaveText(String(counts.stale));
  await expect(count(page, "Auto-updated, unreviewed")).toHaveText(String(counts.unreviewed));
  const printed = await Promise.all(
    ["Verified", "Draft", "Stale", "Auto-updated, unreviewed"].map(async (heading) =>
      Number(/^\d+/.exec(await count(page, heading).innerText())?.[0]),
    ),
  );
  expect(printed.reduce((a, b) => a + b)).toBe(rules.length);

  // the counts and the table are two renderings of one dataset: a page that
  // lists fewer rules than it counts is exactly the failure this page exists
  // to make impossible
  await expect(tableDates(page)).toHaveCount(rules.length);
  for (const [status, expected] of Object.entries(counts)) {
    const badges = page.locator("table").locator('[data-slot="badge"]').getByText(status, {
      exact: true,
    });
    await expect(badges, status).toHaveCount(expected);
  }

  // story 3: the policy those statuses are kept by, in the same days the cron
  // actually sweeps on rather than a number written into the prose by hand
  await expect(page.getByText(`Rules are flagged stale after ${STALE_AFTER_DAYS} days.`)).toBeVisible();
});

test("every price level is disclosed with the source and year it came from", async ({ page }) => {
  await healthReady(page);

  // story 32: the adjustment is auditable like everything else — each country's
  // own index, the reference year, and whose figure it is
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
  // a draft's date is the day someone transcribed it, not a day anyone checked
  // it — and a draft can never go stale, so the age this page leads with is
  // only ever a rule that claims verification
  const checked = rules
    .filter((r) => r.status === "verified" || r.status === "stale")
    .map((r) => r.verifiedAt)
    .sort();
  expect(checked.length).toBeGreaterThan(0);

  await healthReady(page);

  await expect(page.getByText(/^Oldest verification: /)).toContainText(checked[0]);

  // the table makes the same promise in its own heading, and keeps it — the
  // dates are printed as ISO, so sorting them as text sorts them by date
  const listed = await tableDates(page).allInnerTexts();
  expect(listed).toEqual([...listed].sort());
});
