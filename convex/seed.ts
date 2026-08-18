import { internalMutation } from "./_generated/server";
import { VERIFIED_AT, costOfLiving, countries, exchangeRates, rules } from "../src/lib/tax/data";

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

    for (const fx of exchangeRates) await ctx.db.insert("exchangeRates", fx);

    return { countries: countries.length, rules: rules.length };
  },
});
