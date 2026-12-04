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

test("the methodology page gives every rule a source and a standing", async ({ page }) => {
  const seeded = (await seededRuleset()).rules.length;
  expect(seeded).toBeGreaterThanOrEqual(LAUNCH_COUNTRIES.length * 2);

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
    await expect(card.getByText("Employee", { exact: true }).first()).toBeVisible();
    await expect(card.getByText("Self-employed", { exact: true }).first()).toBeVisible();
  }
});

test("a rule nobody has verified is badged unverified on the comparison itself", async ({
  page,
}) => {
  await page.goto("/?income=60000");
  await ready(page);

  await expect(cards(page).filter({ hasText: "Germany" })).not.toContainText(
    "draft — unverified",
  );

  await expect(cards(page).filter({ hasText: "draft — unverified" }).first()).toBeVisible();
});
