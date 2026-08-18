import { query } from "./_generated/server";

export const getRuleset = query({
  args: {},
  handler: async (ctx) => {
    const countries = (await ctx.db.query("countries").collect()).filter(
      (c) => c.active,
    );
    const rules = await ctx.db.query("taxRules").collect();
    const exchangeRates = await ctx.db.query("exchangeRates").collect();
    const costOfLiving = await ctx.db.query("costOfLiving").collect();
    return { countries, rules, exchangeRates, costOfLiving };
  },
});
