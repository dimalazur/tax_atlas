/// <reference types="vite/client" />
// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import type { TaxRuleDoc } from "../src/lib/tax/types";

// The automated write path, from the database's side. updates.test.ts in the
// pure layer settles what the gate decides and is exhaustive about it; nothing
// here re-litigates a guardrail. What is only true down here is what happens
// around the verdict — which row is written, what is kept so the write can be
// undone, what a refusal leaves behind, and the standing a rule may hold on
// each side of a person's approval. A gate that judged perfectly and patched
// the wrong rule would pass every test in the other file.

const modules = import.meta.glob("./**/*.*s");

type Where = {
  countryCode: string;
  taxYear: number;
  employmentType: "employee" | "self_employed";
  regime?: string;
};

const DE: Where = { countryCode: "DE", taxYear: 2025, employmentType: "employee" };
const PL: Where = { countryCode: "PL", taxYear: 2025, employmentType: "employee" };
const NL: Where = { countryCode: "NL", taxYear: 2025, employmentType: "employee" };

/**
 * The real dataset, because the gate judges a proposal against real parameters
 * and computes a real household with them. A hand-built rule would need a
 * calculator to match it, and would be testing this file's fixture rather than
 * the product's data.
 */
async function seeded() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.seed.run, {});
  return t;
}

type Store = Awaited<ReturnType<typeof seeded>>;

const ruleAt = async (t: Store, where: Where): Promise<TaxRuleDoc & { _id: string }> =>
  await t.run(async (ctx) => {
    const all = await ctx.db.query("taxRules").collect();
    return all.find(
      (r) =>
        r.countryCode === where.countryCode &&
        r.taxYear === where.taxYear &&
        r.employmentType === where.employmentType &&
        (r.regime ?? "") === (where.regime ?? ""),
    ) as never;
  });

const revisionsAt = async (t: Store, ruleId: string) =>
  await t.run(async (ctx) => {
    const all = await ctx.db.query("ruleRevisions").collect();
    return all.filter((r) => r.ruleId === ruleId);
  });

/** every rule in the table, keyed by the identity a proposal names it with */
const keyOf = (w: { countryCode: string; taxYear: number; employmentType: string; regime?: string }) =>
  `${w.countryCode} ${w.taxYear} ${w.employmentType}${w.regime ? `:${w.regime}` : ""}`;

const everyRule = async (t: Store) =>
  await t.run(async (ctx) => {
    const all = await ctx.db.query("taxRules").collect();
    return Object.fromEntries(all.map((r) => [keyOf(r), r]));
  });

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** a proposal from the rule's own vetted source, changing whatever the caller edits */
async function propose(
  t: Store,
  where: Where,
  edit: (params: Record<string, unknown>) => void = () => {},
) {
  const rule = await ruleAt(t, where);
  const params = clone(rule.params);
  edit(params);
  return await t.mutation(internal.updates.propose, {
    ...where,
    params,
    sourceName: rule.sourceName,
    sourceUrl: rule.sourceUrl,
    fetchedAt: "2026-08-19T06:12:00.000Z",
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const social = (p: Record<string, unknown>) => p.social as Record<string, number>;
const plEmployee = (p: Record<string, unknown>) => p.employee as Record<string, any>;

describe("proposing an automated write", () => {
  it("applies what the gate allows and marks the rule as nobody's work", async () => {
    const t = await seeded();
    const before = await ruleAt(t, DE);
    expect(before.status).toBe("verified");

    const result = await propose(t, DE, (p) => {
      social(p).pensionRate = 0.095;
    });
    expect(result.decision).toBe("applied");

    const after = await ruleAt(t, DE);
    expect((after.params as any).social.pensionRate).toBe(0.095);
    expect(after.status).toBe("unreviewed");
    // the day automation wrote, which is not the day anyone checked
    expect(after.autoUpdatedAt).toBe("2026-08-19");
    expect(after.verifiedAt).toBe(before.verifiedAt);
  });

  it("keeps what it displaced, so the write can be undone", async () => {
    const t = await seeded();
    const before = await ruleAt(t, DE);
    await propose(t, DE, (p) => {
      social(p).pensionRate = 0.095;
    });

    const [revision] = await revisionsAt(t, before._id);
    expect(revision.decision).toBe("applied");
    expect(revision.previousParams).toEqual(before.params);
    expect(revision.previousStatus).toBe("verified");
    expect(revision.changes).toEqual([{ path: "social.pensionRate", from: 0.093, to: 0.095 }]);
  });

  it("leaves the rule as it stood when a guardrail refuses, and records why", async () => {
    const t = await seeded();
    const before = await ruleAt(t, DE);

    const result = await propose(t, DE, (p) => {
      social(p).careRate = 1.8;
    });
    expect(result.decision).toBe("refused");

    const after = await ruleAt(t, DE);
    expect(after.params).toEqual(before.params);
    expect(after.status).toBe("verified");
    expect(after.autoUpdatedAt).toBeUndefined();

    const [revision] = await revisionsAt(t, before._id);
    expect(revision.decision).toBe("refused");
    expect(revision.guardrail).toBe("bounds");
    expect(revision.reason).toContain("social.careRate");
    // nothing was displaced, so there is nothing to put back
    expect(revision.previousParams).toBeUndefined();
  });

  it("says nothing happened when the feed agrees with what is published", async () => {
    const t = await seeded();
    const before = await ruleAt(t, DE);

    const result = await propose(t, DE);
    expect(result.decision).toBe("unchanged");

    const after = await ruleAt(t, DE);
    expect(after.status).toBe("verified");
    expect(after.autoUpdatedAt).toBeUndefined();
    // a feed confirming the published number every morning is it working, not
    // an event; a queue full of those would bury the writes worth reading
    expect(await revisionsAt(t, before._id)).toHaveLength(0);
  });

  it("refuses a proposal for a rule that is not there, and records nothing", async () => {
    const t = await seeded();
    const rule = await ruleAt(t, DE);
    const result = await t.mutation(internal.updates.propose, {
      ...DE,
      taxYear: 2031,
      params: rule.params,
      sourceName: rule.sourceName,
      sourceUrl: rule.sourceUrl,
      fetchedAt: "2026-08-19T06:12:00.000Z",
    });
    expect(result.decision).toBe("refused");
    expect(result.guardrail).toBe("identity");

    const revisions = await t.run(async (ctx) => await ctx.db.query("ruleRevisions").collect());
    expect(revisions).toHaveLength(0);
  });

  it("writes to the rule the proposal names and to no other", async () => {
    // Every way one rule is told from another, from both sides — a lookup
    // ignoring employment type would find the employee rule whichever was
    // asked for, and be invisible from the employee side; one ignoring regime
    // would write the 30% ruling when asked for the general rule. Everything
    // else in the table is held identical, not just this country's other rows.
    const employerRate = (p: Record<string, unknown>) => {
      p.employerRate = 0.181;
    };
    const targets = [
      { where: DE, edit: (p: Record<string, unknown>) => (social(p).pensionRate = 0.095) },
      {
        where: { ...DE, employmentType: "self_employed" } as Where,
        edit: (p: Record<string, unknown>) =>
          ((p.selfEmployed as Record<string, number>).healthCareRate = 0.209),
      },
      { where: NL, edit: employerRate },
      { where: { ...NL, regime: "ruling30" } as Where, edit: employerRate },
    ];

    for (const { where, edit } of targets) {
      const t = await seeded();
      const before = await everyRule(t);
      const result = await propose(t, where, edit);
      expect(result.decision, `${where.employmentType}`).toBe("applied");

      const target = keyOf(where);
      for (const [key, rule] of Object.entries(await everyRule(t))) {
        if (key === target) {
          expect(rule.params, `${target} was not written`).not.toEqual(before[key].params);
          continue;
        }
        expect(rule.params, `${key} moved while ${target} was written`).toEqual(before[key].params);
        expect(rule.status, key).toBe(before[key].status);
      }
    }
  });

  it("measures the effect on a household in the country's own money", async () => {
    // 60,000 is a euro figure. Probed as 60,000 złoty it would be a different
    // household entirely, and the guardrail would be reporting a Poland nobody
    // earns in.
    const t = await seeded();
    const result = await propose(t, PL, (p) => {
      plEmployee(p).zusRate += 0.04;
      plEmployee(p).healthRate += 0.04;
    });
    expect(result.decision).toBe("refused");
    expect(result.guardrail).toBe("effect");

    const gross = Number(/gross of (\d+)/.exec(result.reason ?? "")?.[1]);
    expect(gross).toBeGreaterThan(100_000);
  });
});

describe("approving an automated write", () => {
  it("promotes it and dates the day the person checked", async () => {
    const t = await seeded();
    await propose(t, DE, (p) => {
      social(p).pensionRate = 0.095;
    });

    const { verifiedAt } = await t.mutation(internal.updates.approve, {
      ...DE,
      verifiedAt: "2026-08-20",
    });
    expect(verifiedAt).toBe("2026-08-20");

    const after = await ruleAt(t, DE);
    expect(after.status).toBe("verified");
    expect(after.verifiedAt).toBe("2026-08-20");
    // what automation did is still on the record; approval is a second date
    expect(after.autoUpdatedAt).toBe("2026-08-19");
  });

  it("promotes only what automation wrote", async () => {
    // approval means "I checked this machine write against the source". A rule
    // no machine touched has nothing here to approve, and letting this stand in
    // for the verification pass would be the badge awarding itself again.
    const t = await seeded();
    for (const status of ["draft", "verified", "stale"] as const) {
      const rule = await ruleAt(t, DE);
      await t.run(async (ctx) => await ctx.db.patch(rule._id as never, { status }));
      await expect(t.mutation(internal.updates.approve, DE)).rejects.toThrow(status);
    }
  });

  it("refuses a rule that is not there", async () => {
    const t = await seeded();
    await expect(
      t.mutation(internal.updates.approve, { ...DE, taxYear: 2031 }),
    ).rejects.toThrow("No such rule");
  });
});

describe("reverting an automated write", () => {
  it("puts back the parameters and the standing it displaced", async () => {
    const t = await seeded();
    const before = await ruleAt(t, DE);
    await propose(t, DE, (p) => {
      social(p).pensionRate = 0.095;
    });

    const result = await t.mutation(internal.updates.revert, DE);
    expect(result.restoredTo).toBe("verified");

    const after = await ruleAt(t, DE);
    expect(after.params).toEqual(before.params);
    expect(after.status).toBe("verified");
    expect(after.autoUpdatedAt).toBeUndefined();

    const [revision] = await revisionsAt(t, before._id);
    expect(revision.decision).toBe("reverted");
  });

  it("unwinds applied writes one at a time, newest first", async () => {
    const t = await seeded();
    const before = await ruleAt(t, DE);
    await propose(t, DE, (p) => {
      social(p).pensionRate = 0.095;
    });
    await propose(t, DE, (p) => {
      social(p).pensionRate = 0.097;
    });

    await t.mutation(internal.updates.revert, DE);
    expect(((await ruleAt(t, DE)).params as any).social.pensionRate).toBe(0.095);

    await t.mutation(internal.updates.revert, DE);
    expect((await ruleAt(t, DE)).params).toEqual(before.params);

    await expect(t.mutation(internal.updates.revert, DE)).rejects.toThrow(/nothing/i);
  });

  it("has nothing to undo when the only proposal was refused", async () => {
    const t = await seeded();
    await propose(t, DE, (p) => {
      social(p).careRate = 1.8;
    });
    await expect(t.mutation(internal.updates.revert, DE)).rejects.toThrow(/nothing/i);
  });

  it("can still undo a write a person has since approved", async () => {
    // approval is a judgement, and a judgement can be wrong; the material to
    // undo it is kept by the proposal, not by the standing that followed
    const t = await seeded();
    const before = await ruleAt(t, DE);
    await propose(t, DE, (p) => {
      social(p).pensionRate = 0.095;
    });
    await t.mutation(internal.updates.approve, { ...DE, verifiedAt: "2026-08-20" });

    const result = await t.mutation(internal.updates.revert, DE);
    expect(result.restoredTo).toBe("verified");

    const after = await ruleAt(t, DE);
    expect(after.params).toEqual(before.params);
    expect(after.autoUpdatedAt).toBeUndefined();
  });

  it("refuses a rule that is not there", async () => {
    const t = await seeded();
    await expect(t.mutation(internal.updates.revert, { ...DE, taxYear: 2031 })).rejects.toThrow(
      "No such rule",
    );
  });
});
