/// <reference types="vite/client" />
// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { STALE_AFTER_DAYS } from "../src/lib/tax/provenance";
import type { RuleStatus } from "../src/lib/tax/types";

// The monthly job that stops a verification claim from ageing quietly.
// provenance.test.ts settles which rules *ought* to go stale; every case here
// is about the write that follows — that the verdict lands on those rows and
// on no others. The two are not the same test: a job that patched every row it
// walked past would satisfy the predicate and still wreck the table, which is
// why the statuses ageing cannot touch are worth re-stating against the
// mutation rather than only against `isStale`.

const modules = import.meta.glob("./**/*.*s");

const DAY_MS = 24 * 60 * 60 * 1000;

// The job reads the clock itself, so ages are measured from the real now —
// pinning a date here instead would pass today and fail tomorrow. Rules carry
// a date, not an instant, so a stamp written `days` ago is that many days old
// plus however far into the day it now is.
const daysBefore = (days: number) =>
  new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

const rule = (countryCode: string, status: RuleStatus, verifiedAt: string) => ({
  countryCode,
  taxYear: 2025,
  employmentType: "employee" as const,
  regimeName: `${countryCode} general regime`,
  params: {},
  sourceName: "Ministry of Finance",
  sourceUrl: "https://example.invalid/",
  verifiedAt,
  status,
  assumptions: [],
});

/**
 * seeds the rules, runs the job, and reports each country's status afterwards.
 * Give every rule its own country code — the report is keyed by it, and two
 * rules sharing one would quietly report only the second.
 */
async function flag(seed: ReturnType<typeof rule>[]) {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    for (const r of seed) await ctx.db.insert("taxRules", r);
  });
  const result = await t.mutation(internal.freshness.flagStaleRules, {});
  const after = await t.run(async (ctx) => await ctx.db.query("taxRules").collect());
  const status = Object.fromEntries(after.map((r) => [r.countryCode, r.status]));
  expect(Object.keys(status), "one rule per country code").toHaveLength(after.length);
  return { flagged: result.flagged, status };
}

// Day 180 is the changeover rather than a whole day of grace. A rule dated 180
// days ago is exactly 180 days old at midnight — which the window spares, the
// comparison being strict — and older than that for every instant after, which
// it does not. Since the job supplies its own clock, that case turns on when
// the cron happens to fire, so the two days either side are what is asserted
// here; provenance.test.ts pins midnight itself, where the clock is a
// parameter.
describe("flagging rules whose verification has aged out", () => {
  it("makes a verified rule stale once it is past the window", async () => {
    const { flagged, status } = await flag([
      rule("DE", "verified", daysBefore(STALE_AFTER_DAYS + 1)),
    ]);
    expect(flagged).toBe(1);
    expect(status.DE).toBe("stale");
  });

  it("leaves a verified rule alone while it is still inside the window", async () => {
    const { flagged, status } = await flag([
      rule("DE", "verified", daysBefore(STALE_AFTER_DAYS - 1)),
    ]);
    expect(flagged).toBe(0);
    expect(status.DE).toBe("verified");
  });

  it("flags each aged rule and counts them, touching nothing else", async () => {
    const { flagged, status } = await flag([
      rule("DE", "verified", daysBefore(400)),
      rule("FR", "verified", daysBefore(400)),
      rule("ES", "verified", daysBefore(10)),
    ]);
    expect(flagged).toBe(2);
    expect(status).toEqual({ DE: "stale", FR: "stale", ES: "verified" });
  });
});

describe("the statuses ageing cannot touch", () => {
  it("never stales a draft, which never claimed to be current", async () => {
    const { flagged, status } = await flag([rule("DE", "draft", daysBefore(3000))]);
    expect(flagged).toBe(0);
    expect(status.DE).toBe("draft");
  });

  it("never stales what automation wrote, since no person has checked it", async () => {
    // `unreviewed` is already the weaker claim; staling it would say a person's
    // verification had expired, and there was never one to expire
    const { flagged, status } = await flag([rule("DE", "unreviewed", daysBefore(3000))]);
    expect(flagged).toBe(0);
    expect(status.DE).toBe("unreviewed");
  });

  it("does not re-flag what is already stale, so the count is what changed", async () => {
    const { flagged, status } = await flag([rule("DE", "stale", daysBefore(3000))]);
    expect(flagged).toBe(0);
    expect(status.DE).toBe("stale");
  });

  it("leaves a rule whose date cannot be read verified, rather than guessing", async () => {
    // an unreadable date is a data problem, and staling on it would blame the
    // rule for a bug in its own transcription
    const { flagged, status } = await flag([rule("DE", "verified", "not a date")]);
    expect(flagged).toBe(0);
    expect(status.DE).toBe("verified");
  });
});

describe("running the job again", () => {
  it("settles: a second run finds nothing left to flag", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("taxRules", rule("DE", "verified", daysBefore(400)));
      await ctx.db.insert("taxRules", rule("FR", "verified", daysBefore(10)));
    });
    expect((await t.mutation(internal.freshness.flagStaleRules, {})).flagged).toBe(1);
    expect((await t.mutation(internal.freshness.flagStaleRules, {})).flagged).toBe(0);
  });

  it("reports nothing to do on an empty table", async () => {
    const t = convexTest(schema, modules);
    expect((await t.mutation(internal.freshness.flagStaleRules, {})).flagged).toBe(0);
  });
});
