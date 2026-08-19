import { expect, test } from "@playwright/test";
import {
  LAUNCH_COUNTRIES,
  cards,
  methodologyReady,
  provenanceLines,
  ready,
  statusBadges,
} from "./support";
import { seededRuleset } from "./ruleset";

/**
 * The trust surface. Provenance is the product's differentiator, so the claim
 * worth testing end to end is not that a badge renders somewhere — it is that
 * no rule reaches a user without a source and a standing beside it, and that a
 * rule nobody has checked says so.
 */

test("the methodology page gives every rule a source and a standing", async ({ page }) => {
  // asked of the database, not of the page: a page that silently lists a subset
  // is exactly the failure this test exists for, and it cannot report itself
  const seeded = (await seededRuleset()).rules.length;
  expect(seeded).toBeGreaterThanOrEqual(LAUNCH_COUNTRIES.length * 2);

  // reached the way a visitor reaches it, from the comparison's own header: a
  // page nothing links to is a page nobody opens
  await page.goto("/?income=60000");
  await ready(page);
  await page.getByRole("link", { name: "Methodology & sources" }).click();
  await methodologyReady(page);
  expect(new URL(page.url()).pathname).toBe("/methodology");

  await expect(provenanceLines(page)).toHaveCount(seeded);
  await expect(statusBadges(page)).toHaveCount(seeded);

  const hrefs = await provenanceLines(page)
    .locator("a")
    .evaluateAll((links) => links.map((l) => l.getAttribute("href")));
  expect(hrefs).toHaveLength(seeded);
  for (const href of hrefs) expect(href).toMatch(/^https?:\/\//);
});

test("the methodology page lists both employment types for every launch country", async ({
  page,
}) => {
  await page.goto("/methodology");
  await methodologyReady(page);

  for (const country of LAUNCH_COUNTRIES) {
    const card = page.locator('[data-slot="card"]').filter({ hasText: country });
    await expect(card, country).toHaveCount(1);
    // first, not only: a country keeps a rule per tax year and regime it is seeded for
    await expect(card.getByText("Employee", { exact: true }).first()).toBeVisible();
    await expect(card.getByText("Self-employed", { exact: true }).first()).toBeVisible();
  }
});

test("a rule nobody has verified is badged unverified on the comparison itself", async ({
  page,
}) => {
  await page.goto("/?income=60000");
  await ready(page);

  // Germany is on the verified roster provenance.test.ts pins, so the two fail
  // together if a status is ever changed without the fixtures behind it
  await expect(cards(page).filter({ hasText: "Germany" })).not.toContainText(
    "draft — unverified",
  );

  // the badge is not decoration: countries outside that roster carry it
  await expect(cards(page).filter({ hasText: "draft — unverified" }).first()).toBeVisible();
});
