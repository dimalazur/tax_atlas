import { v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { ECB_DAILY_URL, ECB_SOURCE_NAME, parseEcbRates } from "../src/lib/tax/ecb";
import { reviewRateUpdate } from "../src/lib/tax/updates";

/**
 * The one unattended feed. It runs daily, writes only rates the gate accepts,
 * and leaves anything it cannot read alone rather than guessing at it.
 */

/** stated explicitly: the action calls a mutation in this same file */
type RefreshResult =
  | { read: false; reason: string }
  | {
      read: true;
      date: string;
      applied: string[];
      refused: string[];
      absent: string[];
      unchanged: number;
    };

export const refresh = internalAction({
  args: {},
  handler: async (ctx): Promise<RefreshResult> => {
    const response = await fetch(ECB_DAILY_URL);
    if (!response.ok) return { read: false, reason: `the feed answered ${response.status}` };

    const feed = parseEcbRates(await response.text());
    if (!feed) return { read: false, reason: "the response was not the reference-rate feed" };

    return await ctx.runMutation(internal.exchange.applyRates, {
      date: feed.date,
      rates: feed.rates,
    });
  },
});

export const applyRates = internalMutation({
  args: { date: v.string(), rates: v.any() },
  handler: async (ctx, args) => {
    const published = args.rates as Record<string, number>;
    const applied: string[] = [];
    const refused: string[] = [];
    // a currency the feed does not carry is left as it stands; the ECB dropping
    // a pair is a fact for a person to look at, not a number to guess
    const absent: string[] = [];
    let unchanged = 0;

    for (const row of await ctx.db.query("exchangeRates").collect()) {
      if (row.base !== "EUR") continue;
      const rate = published[row.quote];
      if (rate === undefined) {
        absent.push(row.quote);
        continue;
      }

      const verdict = reviewRateUpdate(row, rate);
      if (verdict.decision === "refuse") {
        refused.push(verdict.reason!);
        continue;
      }
      if (rate === row.rate) {
        unchanged++;
        continue;
      }

      await ctx.db.patch(row._id, {
        rate,
        sourceName: ECB_SOURCE_NAME,
        sourceUrl: ECB_DAILY_URL,
        autoUpdatedAt: args.date,
      });
      applied.push(`${row.quote}: ${row.rate} → ${rate}`);
    }

    return { read: true as const, date: args.date, applied, refused, absent, unchanged };
  },
});
