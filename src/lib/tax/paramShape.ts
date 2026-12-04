import { rules as buildRules } from "./countries";
import type { TaxRuleDoc } from "./types";

export interface ParamChange {
  path: string;
  from: number;
  to: number;
}

export interface ParamComparison {
  changes: ParamChange[];
  shape: string | null;
  rewritten: string[];
}

const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key));

const show = (value: unknown) => (value === null ? "null" : JSON.stringify(value));

const kindOf = (value: unknown) => (value === null ? "null" : typeof value);

// a shape failure stops; a moved number accumulates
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

  if (kindOf(expected) !== kindOf(found))
    return `${path} should be ${show(expected)} and is ${show(found)}`;
  // a non-number somebody rewrote
  if (expected !== found) out.rewritten.push(path);
  return null;
}

export function compareParams(expected: unknown, found: unknown): ParamComparison {
  const out = { changes: [] as ParamChange[], rewritten: [] as string[] };
  const shape = walk(expected, found, "", out);
  return { changes: out.changes, shape, rewritten: out.rewritten };
}

export const describeChange = (c: ParamChange) => `${c.path}: ${c.from} → ${c.to}`;

export interface RuleIdentity {
  countryCode: string;
  taxYear: number;
  employmentType: string;
  regime?: string;
}

export const describeRule = (rule: RuleIdentity) =>
  `${rule.countryCode} ${rule.taxYear} ${rule.employmentType}${rule.regime ? ` (${rule.regime})` : ""}`;

export function buildParams(rule: RuleIdentity): object | undefined {
  const sameRule = buildRules.filter(
    (r) =>
      r.countryCode === rule.countryCode &&
      r.employmentType === rule.employmentType &&
      (r.regime ?? "") === (rule.regime ?? ""),
  );
  // any year's shape beats none
  return (sameRule.find((r) => r.taxYear === rule.taxYear) ?? sameRule[0])?.params;
}

export function unreadableReason(rule: TaxRuleDoc): string | null {
  const expected = buildParams(rule);
  if (!expected) return `this build carries no ${describeRule(rule)} rule`;

  const { shape } = compareParams(expected, rule.params);
  return shape && `the stored parameters do not match this build: ${shape}`;
}

export interface RuleDeparture {
  rule: TaxRuleDoc;
  label: string;
  problem: string;
}

export function unreadableRules(rules: TaxRuleDoc[]): RuleDeparture[] {
  return rules.flatMap((rule) => {
    const problem = unreadableReason(rule);
    return problem ? [{ rule, label: describeRule(rule), problem }] : [];
  });
}

const DRIFT_SHOWN = 3;

export function driftedRules(rules: TaxRuleDoc[]): RuleDeparture[] {
  return rules.flatMap((rule) => {
    // an auto-update is not drift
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
