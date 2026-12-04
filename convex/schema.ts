import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  countries: defineTable({
    code: v.string(),
    name: v.string(),
    currency: v.string(),
    flag: v.string(),
    active: v.boolean(),
  }).index("by_code", ["code"]),

  taxRules: defineTable({
    countryCode: v.string(),
    taxYear: v.number(),
    employmentType: v.union(v.literal("employee"), v.literal("self_employed")),
    regime: v.optional(v.string()),
    regimeName: v.string(),
    eligibility: v.optional(v.any()),
    params: v.any(),
    sourceName: v.string(),
    sourceUrl: v.string(),
    verifiedAt: v.string(),
    autoUpdatedAt: v.optional(v.string()),
    status: v.union(
      v.literal("draft"),
      v.literal("verified"),
      v.literal("stale"),
      v.literal("unreviewed"),
    ),
    assumptions: v.array(v.string()),
  })
    .index("by_country", ["countryCode"])
    .index("by_status", ["status"]),

  ruleRevisions: defineTable({
    ruleId: v.id("taxRules"),
    countryCode: v.string(),
    at: v.number(),
    decision: v.union(v.literal("applied"), v.literal("refused"), v.literal("reverted")),
    guardrail: v.optional(v.string()),
    reason: v.optional(v.string()),
    changes: v.array(v.object({ path: v.string(), from: v.number(), to: v.number() })),
    sourceName: v.string(),
    sourceUrl: v.string(),
    fetchedAt: v.string(),
    previousParams: v.optional(v.any()),
    previousStatus: v.optional(v.string()),
  })
    .index("by_rule", ["ruleId"])
    .index("by_time", ["at"]),

  costOfLiving: defineTable({
    countryCode: v.string(),
    priceLevel: v.number(),
    referenceYear: v.number(),
    rents: v.optional(v.any()),
    sourceName: v.string(),
    sourceUrl: v.string(),
    verifiedAt: v.string(),
    status: v.union(v.literal("draft"), v.literal("verified"), v.literal("stale")),
  }).index("by_country", ["countryCode"]),

  accounts: defineTable({
    keyHash: v.string(),
    createdAt: v.number(),
  }).index("by_key_hash", ["keyHash"]),

  savedComparisons: defineTable({
    accountId: v.id("accounts"),
    name: v.string(),
    query: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_account", ["accountId"]),

  exchangeRates: defineTable({
    base: v.string(),
    quote: v.string(),
    rate: v.number(),
    sourceName: v.string(),
    sourceUrl: v.string(),
    verifiedAt: v.string(),
    autoUpdatedAt: v.optional(v.string()),
  }).index("by_pair", ["base", "quote"]),
});
