import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Reading the product back off the page. The figures are parsed out of the text
 * a user reads, so a test fails when the product stops saying what it claims to
 * say. Where structure has to be addressed rather than text, these use the
 * `data-slot` attributes the checked-in `src/components/ui` primitives already
 * carry — this repo's own markup, not a hook added for the tests.
 */

/** the countries spec 001 launched with; the list has grown since, they anchor it */
export const LAUNCH_COUNTRIES = [
  "Germany",
  "France",
  "Spain",
  "Portugal",
  "Netherlands",
  "Poland",
];

/**
 * Every ranked country card's trigger, in the order the page ranks them. The
 * headline figure changes with the view, so the marker is the line every card
 * carries in all three: the share of the payer's spend the worker keeps.
 */
export const cards = (page: Page): Locator =>
  page.getByRole("button").filter({ hasText: /the worker keeps/ });

/** the line that says which year a rule is for, when it was checked, and by whom */
export const provenanceLines = (page: Page): Locator =>
  page.locator("p").filter({ hasText: /^Tax year \d{4} · / });

/** the four standings a rule can carry, as the compact badge prints them */
export const statusBadges = (page: Page): Locator =>
  page
    .locator('[data-slot="badge"]')
    .filter({ hasText: /^(verified|draft|stale|unreviewed)$/ });

export interface RankedCard {
  rank: number;
  country: string;
  /** the regime badge — which set of rules the number was computed under */
  regime: string;
  /**
   * The card's headline figure. The page ranks on a figure that the price and
   * rent adjustments restate, but it labels the unadjusted one "net / year" —
   * which the parse below insists on, so this is the plain yearly net or the
   * parse throws rather than quietly comparing two different quantities.
   */
  yearlyNetEUR: number;
}

/**
 * The ruleset arrives over a live query, so there is a moment with no ranking
 * at all. Every test on the comparison starts here rather than racing it.
 */
export async function ready(page: Page): Promise<void> {
  await expect(page.getByText("Loading tax rules…")).toBeHidden();
  await expect(cards(page).first()).toBeVisible();
}

/** the same, for the pair view, which states one difference instead of a ranking */
export async function pairReady(page: Page): Promise<void> {
  await expect(page.getByText("Loading tax rules…")).toBeHidden();
  await expect(pairHeadline(page)).toBeVisible();
}

/** the pair view's one sentence: which country leaves more, by how much */
export const pairHeadline = (page: Page): Locator =>
  page.getByText(/leaves you €[\d,]+ more a year/);

/** the same, for the methodology page, which lists rules instead of ranking them */
export async function methodologyReady(page: Page): Promise<void> {
  await expect(page.getByText("Loading…")).toBeHidden();
  await expect(provenanceLines(page).first()).toBeVisible();
}

/** the whole ranking as structured rows, in the order it is displayed; net view only */
export async function ranking(page: Page): Promise<RankedCard[]> {
  const texts = await cards(page).allInnerTexts();
  return texts.map((text) => {
    // rank, flag, country, regime — the order the card lays them out in
    const [rank, , country, regime] = text.split("\n");
    const net = /€([\d,]+)\s+net \/ year/.exec(text);
    if (!net) throw new Error(`no yearly net on the ${country} card: ${text}`);
    return {
      rank: Number(rank),
      country,
      regime,
      yearlyNetEUR: Number(net[1].replace(/,/g, "")),
    };
  });
}

/**
 * Each card's headline figure and the caption naming what it is. Which figure a
 * card leads with changes with the view — take-home, employer cost, the gross a
 * net costs — so what is read back is the pair, never the number alone.
 */
export async function headlines(page: Page): Promise<{ amount: number; caption: string }[]> {
  return (await cards(page).allInnerTexts()).map((text) => {
    const m = /€([\d,]+)\n(.+ \/ year)/.exec(text);
    if (!m) throw new Error(`no headline figure on a card: ${text}`);
    return { amount: Number(m[1].replace(/,/g, "")), caption: m[2] };
  });
}

/** what each card says the worker is left with, in the order the page ranks them */
export async function kept(page: Page): Promise<number[]> {
  return (await cards(page).allInnerTexts()).map((text) => {
    const m = /keeps €([\d,]+)/.exec(text);
    if (!m) throw new Error(`no kept figure on a card: ${text}`);
    return Number(m[1].replace(/,/g, ""));
  });
}

/** the countries in the order the page ranks them, whichever view is in force */
export const rankedCountries = async (page: Page): Promise<string[]> =>
  (await cards(page).allInnerTexts()).map((text) => text.split("\n")[2]);

/** the ranking keyed by country, for comparing one state of the form against another */
export const byCountry = (rows: RankedCard[]): Record<string, RankedCard> =>
  Object.fromEntries(rows.map((r) => [r.country, r]));
