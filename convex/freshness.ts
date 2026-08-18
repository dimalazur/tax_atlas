import { internalMutation } from "./_generated/server";
import { isStale } from "../src/lib/tax/provenance";

export const flagStaleRules = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rules = await ctx.db.query("taxRules").collect();
    const now = Date.now();
    let flagged = 0;
    for (const rule of rules) {
      if (!isStale(rule, now)) continue;
      await ctx.db.patch(rule._id, { status: "stale" });
      flagged++;
    }
    return { flagged };
  },
});
