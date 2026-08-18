import { internalMutation } from "./_generated/server";
import { VERIFIED_AT, costOfLiving, countries, rules } from "../src/lib/tax/data";

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const table of ["countries", "taxRules", "exchangeRates", "costOfLiving"] as const) {
      const existing = await ctx.db.query(table).collect();
      for (const doc of existing) await ctx.db.delete(doc._id);
    }

    for (const c of countries) await ctx.db.insert("countries", c);

    for (const r of rules) {
      await ctx.db.insert("taxRules", {
        ...r,
        verifiedAt: VERIFIED_AT,
        status: r.status ?? "verified",
      });
    }

    for (const c of costOfLiving) {
      await ctx.db.insert("costOfLiving", {
        ...c,
        verifiedAt: VERIFIED_AT,
        status: "draft",
      });
    }

    await ctx.db.insert("exchangeRates", {
      base: "EUR",
      quote: "PLN",
      rate: 4.26,
      sourceName: "European Central Bank reference rate",
      sourceUrl: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-pln.en.html",
      verifiedAt: VERIFIED_AT,
    });

    return { countries: countries.length, rules: rules.length };
  },
});
