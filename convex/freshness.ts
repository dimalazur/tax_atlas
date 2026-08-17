import { internalMutation } from "./_generated/server";

const STALE_AFTER_MS = 1000 * 60 * 60 * 24 * 180; // 6 months

export const flagStaleRules = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rules = await ctx.db.query("taxRules").collect();
    const now = Date.now();
    let flagged = 0;
    for (const rule of rules) {
      if (rule.status !== "verified") continue;
      const verified = Date.parse(rule.verifiedAt);
      if (Number.isFinite(verified) && now - verified > STALE_AFTER_MS) {
        await ctx.db.patch(rule._id, { status: "stale" });
        flagged++;
      }
    }
    return { flagged };
  },
});
