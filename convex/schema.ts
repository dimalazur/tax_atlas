import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // legacy starter table, kept until removed explicitly
  tasks: defineTable({
    text: v.string(),
    isCompleted: v.boolean(),
  }),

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
    // special-regime identifier; absent = the country's general regime
    regime: v.optional(v.string()),
    regimeName: v.string(),
    // structured conditions the regime is granted under; absent = nothing to check
    eligibility: v.optional(v.any()),
    // country-specific parameter object consumed by the calculation engine
    params: v.any(),
    sourceName: v.string(),
    sourceUrl: v.string(),
    // the day a person last checked this rule against its source
    verifiedAt: v.string(),
    // the day automation last wrote to it, which is never the same thing
    autoUpdatedAt: v.optional(v.string()),
    status: v.union(
      v.literal("draft"),
      v.literal("verified"),
      v.literal("stale"),
      // written by automation through the update gate; no person has checked it
      v.literal("unreviewed"),
    ),
    assumptions: v.array(v.string()),
  })
    .index("by_country", ["countryCode"])
    .index("by_status", ["status"]),

  // every automated proposal, applied or refused, with what it displaced
  ruleRevisions: defineTable({
    ruleId: v.id("taxRules"),
    countryCode: v.string(),
    at: v.number(),
    decision: v.union(v.literal("applied"), v.literal("refused"), v.literal("reverted")),
    // the guardrail that refused it; absent when it was applied
    guardrail: v.optional(v.string()),
    reason: v.optional(v.string()),
    changes: v.array(v.object({ path: v.string(), from: v.number(), to: v.number() })),
    sourceName: v.string(),
    sourceUrl: v.string(),
    fetchedAt: v.string(),
    // the rule as it stood before an applied change, so reverting is restoring
    previousParams: v.optional(v.any()),
    previousStatus: v.optional(v.string()),
  })
    .index("by_rule", ["ruleId"])
    .index("by_time", ["at"]),

  costOfLiving: defineTable({
    countryCode: v.string(),
    // Eurostat comparative price level for household consumption, EU27 = 100
    priceLevel: v.number(),
    referenceYear: v.number(),
    // market rent estimates by location and dwelling size, with their own source
    rents: v.optional(v.any()),
    sourceName: v.string(),
    sourceUrl: v.string(),
    verifiedAt: v.string(),
    status: v.union(v.literal("draft"), v.literal("verified"), v.literal("stale")),
  }).index("by_country", ["countryCode"]),

  // an account is a key its holder keeps; the server stores only its hash
  accounts: defineTable({
    keyHash: v.string(),
    createdAt: v.number(),
  }).index("by_key_hash", ["keyHash"]),

  savedComparisons: defineTable({
    accountId: v.id("accounts"),
    name: v.string(),
    // the same query string the address bar carries, normalized before storage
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
    // the ECB reference day this rate came from, when automation wrote it
    autoUpdatedAt: v.optional(v.string()),
  }).index("by_pair", ["base", "quote"]),
});
