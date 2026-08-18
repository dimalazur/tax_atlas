import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { describeSnapshot, normalizeQuery, parseSnapshot } from "../src/lib/tax/snapshot";

/** an unauthenticated write path is a storage offer; these are its limits */
const MAX_COMPARISONS = 50;
const MAX_NAME_LENGTH = 60;

/** the client hashes its key with SHA-256; nothing else is ever a valid account */
function assertKeyHash(keyHash: string) {
  if (!/^[0-9a-f]{64}$/.test(keyHash)) throw new Error("Invalid account key");
}

const findAccount = (ctx: QueryCtx, keyHash: string) =>
  ctx.db
    .query("accounts")
    .withIndex("by_key_hash", (q) => q.eq("keyHash", keyHash))
    .first();

const comparisonsOf = (ctx: QueryCtx, accountId: Id<"accounts">) =>
  ctx.db
    .query("savedComparisons")
    .withIndex("by_account", (q) => q.eq("accountId", accountId))
    .collect();

/** the comparison identified, only if this account owns it */
async function ownedComparison(ctx: MutationCtx, keyHash: string, id: Id<"savedComparisons">) {
  assertKeyHash(keyHash);
  const account = await findAccount(ctx, keyHash);
  const doc = await ctx.db.get(id);
  if (!account || !doc || doc.accountId !== account._id) throw new Error("Comparison not found");
  return doc;
}

const cleanName = (name: string, query: string) =>
  name.trim().slice(0, MAX_NAME_LENGTH) || describeSnapshot(parseSnapshot(query));

export const list = query({
  args: { keyHash: v.string() },
  handler: async (ctx, { keyHash }) => {
    assertKeyHash(keyHash);
    const account = await findAccount(ctx, keyHash);
    if (!account) return [];
    const saved = await comparisonsOf(ctx, account._id);
    return saved.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

export const save = mutation({
  args: {
    keyHash: v.string(),
    name: v.string(),
    query: v.string(),
    /** present when the visitor is updating the comparison they opened */
    id: v.optional(v.id("savedComparisons")),
  },
  handler: async (ctx, { keyHash, name, query, id }) => {
    assertKeyHash(keyHash);
    const normalized = normalizeQuery(query);
    const now = Date.now();

    if (id) {
      const doc = await ownedComparison(ctx, keyHash, id);
      await ctx.db.patch(doc._id, {
        name: cleanName(name, normalized),
        query: normalized,
        updatedAt: now,
      });
      return doc._id;
    }

    const account =
      (await findAccount(ctx, keyHash)) ??
      (await ctx.db.get(await ctx.db.insert("accounts", { keyHash, createdAt: now })))!;

    const existing = await comparisonsOf(ctx, account._id);
    if (existing.length >= MAX_COMPARISONS) {
      throw new Error(`An account holds at most ${MAX_COMPARISONS} saved comparisons`);
    }

    return await ctx.db.insert("savedComparisons", {
      accountId: account._id,
      name: cleanName(name, normalized),
      query: normalized,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const rename = mutation({
  args: { keyHash: v.string(), id: v.id("savedComparisons"), name: v.string() },
  handler: async (ctx, { keyHash, id, name }) => {
    const doc = await ownedComparison(ctx, keyHash, id);
    await ctx.db.patch(doc._id, { name: cleanName(name, doc.query), updatedAt: Date.now() });
  },
});

export const remove = mutation({
  args: { keyHash: v.string(), id: v.id("savedComparisons") },
  handler: async (ctx, { keyHash, id }) => {
    const doc = await ownedComparison(ctx, keyHash, id);
    await ctx.db.delete(doc._id);
  },
});

/** withdrawing everything: the comparisons and the account row itself */
export const removeAccount = mutation({
  args: { keyHash: v.string() },
  handler: async (ctx, { keyHash }) => {
    assertKeyHash(keyHash);
    const account = await findAccount(ctx, keyHash);
    if (!account) return;
    for (const doc of await comparisonsOf(ctx, account._id)) await ctx.db.delete(doc._id);
    await ctx.db.delete(account._id);
  },
});
