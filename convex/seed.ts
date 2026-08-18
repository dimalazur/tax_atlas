import { internalMutation } from "./_generated/server";
import { RULES_TRANSCRIBED_AT, costOfLiving, countries, exchangeRates, rules } from "../src/lib/tax/data";
import { buildSeedDocuments } from "../src/lib/tax/provenance";

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const table of ["countries", "taxRules", "exchangeRates", "costOfLiving"] as const) {
      const existing = await ctx.db.query(table).collect();
      for (const doc of existing) await ctx.db.delete(doc._id);
    }

    const docs = buildSeedDocuments({
      countries,
      rules,
      costOfLiving,
      exchangeRates,
      defaultVerifiedAt: RULES_TRANSCRIBED_AT,
    });

    for (const c of docs.countries) await ctx.db.insert("countries", c);
    for (const r of docs.rules) await ctx.db.insert("taxRules", r);
    for (const c of docs.costOfLiving) await ctx.db.insert("costOfLiving", c);
    for (const fx of docs.exchangeRates) await ctx.db.insert("exchangeRates", fx);

    return { countries: docs.countries.length, rules: docs.rules.length };
  },
});
