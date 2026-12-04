import { expect, type Locator, type Page } from "@playwright/test";

export const LAUNCH_COUNTRIES = [
  "Germany",
  "France",
  "Spain",
  "Portugal",
  "Netherlands",
  "Poland",
];

export const cards = (page: Page): Locator =>
  page.getByRole("button").filter({ hasText: /the worker keeps/ });

export const provenanceLines = (page: Page): Locator =>
  page.locator("p").filter({ hasText: /^Tax year \d{4} · / });

export const statusBadges = (page: Page): Locator =>
  page
    .locator('[data-slot="badge"]')
    .filter({ hasText: /^(verified|draft|stale|unreviewed)$/ });

export interface RankedCard {
  rank: number;
  country: string;
  regime: string;
  yearlyNetEUR: number;
}

const LIVE_QUERY = { timeout: 30_000 };

export async function ready(page: Page): Promise<void> {
  await expect(page.getByText("Loading tax rules…")).toBeHidden(LIVE_QUERY);
  await expect(cards(page).first()).toBeVisible(LIVE_QUERY);
}

export async function pairReady(page: Page): Promise<void> {
  await expect(page.getByText("Loading tax rules…")).toBeHidden(LIVE_QUERY);
  await expect(pairHeadline(page)).toBeVisible(LIVE_QUERY);
}

export const pairHeadline = (page: Page): Locator =>
  page.getByText(/leaves you €[\d,]+ more a year/);

export async function methodologyReady(page: Page): Promise<void> {
  await expect(page.getByText("Loading…")).toBeHidden(LIVE_QUERY);
  await expect(provenanceLines(page).first()).toBeVisible(LIVE_QUERY);
}

const euros = (printed: string) => Number(printed.replace(/,/g, ""));

const countryOn = (text: string) => text.split("\n")[2];

export async function ranking(page: Page): Promise<RankedCard[]> {
  const texts = await cards(page).allInnerTexts();
  return texts.map((text) => {
    const [rank, , country, regime] = text.split("\n");
    const net = /€([\d,]+)\s+net \/ year/.exec(text);
    if (!net) throw new Error(`no yearly net on the ${country} card: ${text}`);
    return {
      rank: Number(rank),
      country,
      regime,
      yearlyNetEUR: euros(net[1]),
    };
  });
}

export async function headlines(page: Page): Promise<{ amount: number; caption: string }[]> {
  return (await cards(page).allInnerTexts()).map((text) => {
    const m = /€([\d,]+)\n(.+ \/ year)/.exec(text);
    if (!m) throw new Error(`no headline figure on a card: ${text}`);
    return { amount: euros(m[1]), caption: m[2] };
  });
}

export async function kept(page: Page): Promise<number[]> {
  return (await cards(page).allInnerTexts()).map((text) => {
    const m = /keeps €([\d,]+)/.exec(text);
    if (!m) throw new Error(`no kept figure on a card: ${text}`);
    return euros(m[1]);
  });
}

export async function taxYears(
  page: Page,
): Promise<{ country: string; year: number; missing: number | null }[]> {
  return (await cards(page).allInnerTexts()).map((text) => {
    const m = /(\d{4}) rules(?: — no (\d{4}) table yet)?/.exec(text);
    if (!m) throw new Error(`no tax year on the ${countryOn(text)} card: ${text}`);
    return { country: countryOn(text), year: Number(m[1]), missing: m[2] ? Number(m[2]) : null };
  });
}

export const priceSwitch = (page: Page): Locator =>
  page.getByRole("checkbox", { name: "Adjust for local prices (purchasing power)" });

export const dwellingSelect = (page: Page): Locator =>
  page.getByRole("combobox", { name: "Subtract rent for" });

export interface AdjustedCard {
  country: string;
  headlineEUR: number;
  caption: string;
  nominalEUR: number;
  priceLevel?: number;
  rentEUR?: number;
}

export async function adjustedCards(page: Page): Promise<AdjustedCard[]> {
  return (await cards(page).allInnerTexts()).map((text) => {
    const country = countryOn(text);
    const headline = /€([\d,]+)\n((?:net|after rent)[^\n]*)/.exec(text);
    const nominal = /€([\d,]+) nominal/.exec(text);
    if (!headline || !nominal) {
      throw new Error(`no adjusted headline on the ${country} card: ${text}`);
    }
    const price = /prices ([\d.]+)/.exec(text);
    const rent = /rent €([\d,]+)/.exec(text);
    return {
      country,
      headlineEUR: euros(headline[1]),
      caption: headline[2],
      nominalEUR: euros(nominal[1]),
      priceLevel: price ? Number(price[1]) : undefined,
      rentEUR: rent ? euros(rent[1]) : undefined,
    };
  });
}

export const rankedCountries = async (page: Page): Promise<string[]> =>
  (await cards(page).allInnerTexts()).map(countryOn);

export const byCountry = (rows: RankedCard[]): Record<string, RankedCard> =>
  Object.fromEntries(rows.map((r) => [r.country, r]));
