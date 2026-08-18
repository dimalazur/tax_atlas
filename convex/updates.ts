import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { reviewUpdate, type RuleProposal } from "../src/lib/tax/updates";
import { fromEUR } from "../src/lib/tax/currency";
import type { ExchangeRateDoc, TaxRuleDoc } from "../src/lib/tax/types";

/**
 * The automated write path. Everything here goes through the gate in the pure
 * layer; nothing writes a parameter around it. What passes lands as
 * `unreviewed` — live, used by the calculator, and visibly nobody's work.
 */

/** the household the effect guardrail is measured against, in euros */
const REFERENCE_GROSS_EUR = 60000;

const employmentType = v.union(v.literal("employee"), v.literal("self_employed"));

async function findRule(
  ctx: MutationCtx,
  args: {
    countryCode: string;
    taxYear: number;
    employmentType: "employee" | "self_employed";
    regime?: string;
  },
) {
  const rules = await ctx.db
    .query("taxRules")
    .withIndex("by_country", (q) => q.eq("countryCode", args.countryCode))
    .collect();
  return rules.find(
    (r) =>
      r.taxYear === args.taxYear &&
      r.employmentType === args.employmentType &&
      (r.regime ?? "") === (args.regime ?? ""),
  );
}

/** the reference gross restated in the country's own currency */
async function referenceGross(ctx: MutationCtx, countryCode: string) {
  const country = await ctx.db
    .query("countries")
    .withIndex("by_code", (q) => q.eq("code", countryCode))
    .first();
  const rates = (await ctx.db.query("exchangeRates").collect()) as unknown as ExchangeRateDoc[];
  return fromEUR(REFERENCE_GROSS_EUR, country?.currency ?? "EUR", rates);
}

export const propose = internalMutation({
  args: {
    countryCode: v.string(),
    taxYear: v.number(),
    employmentType,
    regime: v.optional(v.string()),
    params: v.any(),
    sourceName: v.string(),
    sourceUrl: v.string(),
    fetchedAt: v.string(),
  },
  handler: async (ctx, args) => {
    const rule = await findRule(ctx, args);
    if (!rule)
      return {
        decision: "refused" as const,
        guardrail: "identity",
        reason: `no rule for ${args.countryCode} ${args.taxYear} ${args.employmentType}`,
        changes: [],
      };

    const proposal: RuleProposal = { ...args, params: args.params as Record<string, unknown> };
    const verdict = reviewUpdate(rule as unknown as TaxRuleDoc, proposal, {
      referenceGross: await referenceGross(ctx, args.countryCode),
    });

    const revision = {
      ruleId: rule._id,
      countryCode: rule.countryCode,
      at: Date.now(),
      changes: verdict.changes,
      sourceName: args.sourceName,
      sourceUrl: args.sourceUrl,
      fetchedAt: args.fetchedAt,
    };

    if (verdict.decision === "refuse") {
      await ctx.db.insert("ruleRevisions", {
        ...revision,
        decision: "refused",
        guardrail: verdict.guardrail,
        reason: verdict.reason,
      });
      return {
        decision: "refused" as const,
        guardrail: verdict.guardrail,
        reason: verdict.reason,
        changes: verdict.changes,
      };
    }

    // a proposal that agrees with what is already published is the feed working
    // as intended, not an event; it leaves no trace and changes no standing
    if (verdict.changes.length === 0) return { decision: "unchanged" as const, changes: [] };

    await ctx.db.insert("ruleRevisions", {
      ...revision,
      decision: "applied",
      previousParams: rule.params,
      previousStatus: rule.status,
    });
    await ctx.db.patch(rule._id, {
      params: args.params,
      sourceName: args.sourceName,
      sourceUrl: args.sourceUrl,
      status: "unreviewed",
      autoUpdatedAt: args.fetchedAt.slice(0, 10),
    });
    return { decision: "applied" as const, changes: verdict.changes };
  },
});

/** a person has checked an automated write against the source: promote it */
export const approve = internalMutation({
  args: {
    countryCode: v.string(),
    taxYear: v.number(),
    employmentType,
    regime: v.optional(v.string()),
    verifiedAt: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const rule = await findRule(ctx, args);
    if (!rule) throw new Error("No such rule");
    if (rule.status !== "unreviewed")
      throw new Error(`Rule is ${rule.status}; approval promotes an unreviewed rule only`);
    const verifiedAt = args.verifiedAt ?? new Date(Date.now()).toISOString().slice(0, 10);
    await ctx.db.patch(rule._id, { status: "verified", verifiedAt });
    return { verifiedAt };
  },
});

/** put back what the last applied automated write displaced */
export const revert = internalMutation({
  args: {
    countryCode: v.string(),
    taxYear: v.number(),
    employmentType,
    regime: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const rule = await findRule(ctx, args);
    if (!rule) throw new Error("No such rule");
    const revisions = await ctx.db
      .query("ruleRevisions")
      .withIndex("by_rule", (q) => q.eq("ruleId", rule._id))
      .collect();
    const last = revisions.filter((r) => r.decision === "applied").sort((a, b) => b.at - a.at)[0];
    if (!last) throw new Error("Nothing automated has been applied to this rule");

    await ctx.db.patch(rule._id, {
      params: last.previousParams,
      status: (last.previousStatus ?? "draft") as typeof rule.status,
      autoUpdatedAt: undefined,
    });
    await ctx.db.patch(last._id, { decision: "reverted" });
    return { restoredTo: last.previousStatus, changes: last.changes };
  },
});

/** what automation has done lately, for the data health page */
export const reviewQueue = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const revisions = await ctx.db
      .query("ruleRevisions")
      .withIndex("by_time")
      .order("desc")
      .take(args.limit ?? 25);
    return revisions;
  },
});
