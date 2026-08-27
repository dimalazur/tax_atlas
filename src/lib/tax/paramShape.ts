import { rules as buildRules } from "./countries";
import type { TaxRuleDoc } from "./types";

/**
 * Parameters are data, so they live in the database, while the calculators that
 * read them live in the build. That is the whole point of the arrangement and
 * also its one hazard: the two drift apart, and nothing between them notices.
 * A parameter added in the build and never seeded reaches its calculator as
 * `undefined`, and the first thing anyone hears about it is a TypeError partway
 * down a country page — which names a property, not a stale database.
 *
 * This is where the two are held up against each other, once, so that a page
 * can say which rule it cannot read and what is wrong with it.
 */

export interface ParamChange {
  /** dotted path into the parameter object, array indices included */
  path: string;
  from: number;
  to: number;
}

export interface ParamComparison {
  /** the numbers the candidate moves */
  changes: ParamChange[];
  /**
   * The first place the candidate's structure departs from the expected one.
   * The walk stops there: past a departure of shape the two objects are no
   * longer describing the same parameters, so anything further is a guess.
   */
  shape: string | null;
  /**
   * Paths where a value that is not a number was rewritten. Kept apart from
   * `shape` because a renamed region still reads perfectly well — it is a
   * disagreement about a word, not about what the object is.
   */
  rewritten: string[];
}

const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key));

const show = (value: unknown) => (value === null ? "null" : JSON.stringify(value));

/** null is an object to `typeof` and a different kind of thing to everyone else */
const kindOf = (value: unknown) => (value === null ? "null" : typeof value);

function walk(
  expected: unknown,
  found: unknown,
  path: string,
  out: { changes: ParamChange[]; rewritten: string[] },
): string | null {
  if (typeof expected === "number") {
    if (typeof found !== "number" || !Number.isFinite(found))
      return `${path} should be a number and is ${show(found)}`;
    if (found !== expected) out.changes.push({ path, from: expected, to: found });
    return null;
  }

  if (Array.isArray(expected)) {
    if (!Array.isArray(found)) return `${path} should be a list`;
    if (found.length !== expected.length)
      return `${path} should be a list of ${expected.length} and has ${found.length}`;
    for (let i = 0; i < expected.length; i++) {
      const failure = walk(expected[i], found[i], join(path, i), out);
      if (failure) return failure;
    }
    return null;
  }

  if (expected !== null && typeof expected === "object") {
    if (found === null || typeof found !== "object" || Array.isArray(found))
      return `${path} should be a group of parameters`;
    const a = expected as Record<string, unknown>;
    const b = found as Record<string, unknown>;
    const missing = Object.keys(a).find((k) => !(k in b));
    if (missing) return `${join(path, missing)} is missing`;
    const extra = Object.keys(b).find((k) => !(k in a));
    if (extra) return `${join(path, extra)} is not a parameter this country's calculator reads`;
    for (const key of Object.keys(a)) {
      const failure = walk(a[key], b[key], join(path, key), out);
      if (failure) return failure;
    }
    return null;
  }

  // Whatever is left is a word, a flag, or an absent bound. A different kind of
  // thing is a departure of shape — an open-ended top band that arrives bounded
  // stops silently, and reads as a number the whole way down — while the same
  // kind of thing spelled differently is only a rewritten word.
  if (kindOf(expected) !== kindOf(found))
    return `${path} should be ${show(expected)} and is ${show(found)}`;
  if (expected !== found) out.rewritten.push(path);
  return null;
}

/**
 * Holds a parameter object up against the one that was expected, and reports
 * the three ways they can differ: numbers moved, structure departed, words
 * rewritten. Every caller wants a different two of those.
 */
export function compareParams(expected: unknown, found: unknown): ParamComparison {
  const out = { changes: [] as ParamChange[], rewritten: [] as string[] };
  const shape = walk(expected, found, "", out);
  return { changes: out.changes, shape, rewritten: out.rewritten };
}

/** a one-line summary of a change, for the review queue */
export const describeChange = (c: ParamChange) => `${c.path}: ${c.from} → ${c.to}`;

/** which rule this is, in the terms the seed names it by */
export interface RuleIdentity {
  countryCode: string;
  taxYear: number;
  employmentType: string;
  regime?: string;
}

export const describeRule = (rule: RuleIdentity) =>
  `${rule.countryCode} ${rule.taxYear} ${rule.employmentType}${rule.regime ? ` (${rule.regime})` : ""}`;

/**
 * The parameters this build holds for a stored rule's identity. A year the
 * build no longer carries falls back to a year it does, because one calculator
 * reads every year of a country's parameters and they therefore share a shape —
 * which is the only thing being asked about here.
 */
export function buildParams(rule: RuleIdentity): object | undefined {
  const sameRule = buildRules.filter(
    (r) =>
      r.countryCode === rule.countryCode &&
      r.employmentType === rule.employmentType &&
      (r.regime ?? "") === (rule.regime ?? ""),
  );
  return (sameRule.find((r) => r.taxYear === rule.taxYear) ?? sameRule[0])?.params;
}

/**
 * Why this build cannot read a stored rule's parameters, or null when it can.
 * Numbers that merely differ are not an answer to this question — the database
 * is allowed to hold newer numbers than the build, and does.
 */
export function unreadableReason(rule: TaxRuleDoc): string | null {
  const expected = buildParams(rule);
  if (!expected) return `this build carries no ${describeRule(rule)} rule`;

  const { shape } = compareParams(expected, rule.params);
  return shape && `the stored parameters do not match this build: ${shape}`;
}

export interface RuleDeparture {
  rule: TaxRuleDoc;
  /** the rule in the terms the seed names it by, e.g. "CZ 2025 employee" */
  label: string;
  problem: string;
}

/** every stored rule this build cannot read, and what is wrong with each */
export function unreadableRules(rules: TaxRuleDoc[]): RuleDeparture[] {
  return rules.flatMap((rule) => {
    const problem = unreadableReason(rule);
    return problem ? [{ rule, label: describeRule(rule), problem }] : [];
  });
}

/** how many drifted numbers a report names before it starts counting them instead */
const DRIFT_SHOWN = 3;

/**
 * Stored numbers that differ from the build's with nothing to explain the
 * difference. A difference is ordinary where automation wrote it, and says so
 * by dating the write; without that date the likeliest explanation is a
 * parameter corrected in the build and never seeded, which is the one failure
 * that has no symptom — the page goes on showing the old figure as though it
 * were current, and an audit against a published source quietly checks the
 * wrong number.
 */
export function driftedRules(rules: TaxRuleDoc[]): RuleDeparture[] {
  return rules.flatMap((rule) => {
    if (rule.autoUpdatedAt) return [];
    const expected = buildParams(rule);
    if (!expected) return [];

    const { changes, shape } = compareParams(expected, rule.params);
    if (shape || changes.length === 0) return [];

    const shown = changes
      .slice(0, DRIFT_SHOWN)
      .map((c) => `${c.path} is ${c.to} in the database where this build has ${c.from}`);
    const rest = changes.length - shown.length;
    return [
      {
        rule,
        label: describeRule(rule),
        problem: [...shown, ...(rest > 0 ? [`and ${rest} more`] : [])].join("; "),
      },
    ];
  });
}
