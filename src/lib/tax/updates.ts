import { paramKinds } from "./countries";
import type { ParamKind, ParamKinds } from "./countries/types";
import { calculate } from "./engine";
import { compareParams, type ParamChange } from "./paramShape";
import type { EmploymentType, HouseholdInput, TaxRuleDoc } from "./types";

// the six gates an unattended update has to pass
export type Guardrail = "identity" | "source" | "shape" | "bounds" | "movement" | "effect";

export interface RuleProposal {
  countryCode: string;
  taxYear: number;
  employmentType: EmploymentType;
  regime?: string;
  params: Record<string, unknown>;
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
}

export interface UpdateVerdict {
  decision: "apply" | "refuse";
  changes: ParamChange[];
  guardrail?: Guardrail;
  reason?: string;
}

export const MAX_RATE_MOVE = 0.05;
export const MAX_AMOUNT_MOVE = 0.25;
export const MAX_NET_MOVE = 0.05;
export const PROBE_MULTIPLES = [0.5, 1, 2, 5];

const DEFAULT_REFERENCE_GROSS = 60000;

const isRate = (value: number) => value >= 0 && value <= 1;

export const paramPattern = (path: string) =>
  path.replace(/^\d+(?=\.|$)/, "[]").replace(/\.\d+(?=\.|$)/g, "[]");

const kindOf = (change: ParamChange, declared: ParamKinds | undefined): ParamKind =>
  declared?.[paramPattern(change.path)] ?? (isRate(change.from) ? "rate" : "amount");

const refuse = (guardrail: Guardrail, reason: string, changes: ParamChange[] = []): UpdateVerdict => ({
  decision: "refuse",
  changes,
  guardrail,
  reason,
});

const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key));

function bracketLists(value: unknown, path: string, out: [string, unknown[]][] = []) {
  if (Array.isArray(value)) {
    const bracketish =
      value.length > 0 &&
// "upTo" is what makes a list a band table
      value.every((e) => e !== null && typeof e === "object" && !Array.isArray(e) && "upTo" in e);
    if (bracketish) out.push([path, value]);
    value.forEach((e, i) => bracketLists(e, join(path, i), out));
  } else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      bracketLists(v, join(path, k), out);
  }
  return out;
}

function checkBounds(
  changes: ParamChange[],
  proposedParams: Record<string, unknown>,
  declared: ParamKinds | undefined,
): string | null {
  for (const change of changes) {
    if (kindOf(change, declared) === "rate") {
      if (change.to < 0 || change.to > 1)
        return `${change.path} is a rate and cannot be ${change.to}`;
    } else if (change.to < 0) {
      return `${change.path} is an amount and cannot be negative`;
    }
  }

  for (const [path, list] of bracketLists(proposedParams, "")) {
    let previous = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const ceiling = (list[i] as { upTo: number | null }).upTo;
      if (ceiling === null) {
        if (i !== list.length - 1) return `${path} has an open-ended band before its last one`;
        continue;
      }
      if (typeof ceiling !== "number" || ceiling <= previous)
        return `${path} band ${i} ends at ${ceiling}, which does not follow the band below it`;
      previous = ceiling;
    }
  }

  return null;
}

function checkMovement(changes: ParamChange[], declared: ParamKinds | undefined): string | null {
  for (const change of changes) {
    if (kindOf(change, declared) === "rate") {
      const move = Math.abs(change.to - change.from);
      if (move > MAX_RATE_MOVE)
        return `${change.path} moves ${(move * 100).toFixed(1)} points in one step, past the ${(
          MAX_RATE_MOVE * 100
        ).toFixed(0)}-point limit`;
// nothing comes off zero unattended
    } else if (change.from === 0) {
      return `${change.path} is an amount coming off zero, which no automated step may do`;
    } else {
      const move = Math.abs(change.to - change.from) / Math.abs(change.from);
      if (move > MAX_AMOUNT_MOVE)
        return `${change.path} moves ${(move * 100).toFixed(0)}% in one step, past the ${(
          MAX_AMOUNT_MOVE * 100
        ).toFixed(0)}% limit`;
    }
  }
  return null;
}

const household = (rule: TaxRuleDoc, grossAnnual: number): HouseholdInput => ({
  grossAnnual,
  spouseGrossAnnual: 0,
  maritalStatus: "single",
  children: 0,
  employmentType: rule.employmentType,
});

function checkEffect(
  current: TaxRuleDoc,
  proposed: TaxRuleDoc,
  referenceGross: number,
): string | null {
// probe the net at four incomes, not one
  for (const multiple of PROBE_MULTIPLES) {
    const gross = referenceGross * multiple;
    const before = calculate(current, household(current, gross));
    let after;
    try {
      after = calculate(proposed, household(proposed, gross));
    } catch (error) {
      return `the proposed parameters do not compute: ${(error as Error).message}`;
    }
    const move =
      Math.abs(after.netAnnual - before.netAnnual) / (before.netAnnual || gross || 1);
    if (move > MAX_NET_MOVE)
      return `net at a gross of ${Math.round(gross)} moves ${(move * 100).toFixed(
        1,
      )}%, past the ${(MAX_NET_MOVE * 100).toFixed(0)}% limit`;
  }
  return null;
}

const hostOf = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.host : null;
  } catch {
    return null;
  }
};

// in order, and the first refusal wins
export function reviewUpdate(
  current: TaxRuleDoc,
  proposal: RuleProposal,
  options: { referenceGross?: number } = {},
): UpdateVerdict {
  if (
    proposal.countryCode !== current.countryCode ||
    proposal.employmentType !== current.employmentType ||
    (proposal.regime ?? "") !== (current.regime ?? "")
  )
    return refuse("identity", "the proposal is aimed at a different rule than the one it was matched to");

  if (proposal.taxYear !== current.taxYear)
    return refuse(
      "identity",
      `tax year ${proposal.taxYear} is a new rule document for a person to write, not an edit to ${current.taxYear}`,
    );

  const vetted = hostOf(current.sourceUrl);
  const offered = hostOf(proposal.sourceUrl);
  if (!offered)
    return refuse("source", `${proposal.sourceUrl} is not an https address this can be checked at`);
  if (offered !== vetted)
    return refuse(
      "source",
      `${offered} is not the source vetted for this rule (${vetted ?? "none"})`,
    );

  const { changes, shape, rewritten } = compareParams(current.params, proposal.params);
  if (shape) return refuse("shape", shape);
  if (rewritten.length > 0)
    return refuse(
      "shape",
      `${rewritten[0]} is not a number, so an automated update may not change it`,
    );

  const declared = paramKinds[current.countryCode];

  const boundsFailure = checkBounds(changes, proposal.params, declared);
  if (boundsFailure) return refuse("bounds", boundsFailure, changes);

  const movementFailure = checkMovement(changes, declared);
  if (movementFailure) return refuse("movement", movementFailure, changes);

  const proposed: TaxRuleDoc = { ...current, params: proposal.params };
  const effectFailure = checkEffect(
    current,
    proposed,
    options.referenceGross ?? DEFAULT_REFERENCE_GROSS,
  );
  if (effectFailure) return refuse("effect", effectFailure, changes);

  return { decision: "apply", changes };
}

export const MAX_RATE_DRIFT = 0.1;

export function reviewRateUpdate(
  current: { quote: string; rate: number },
  rate: number,
): { decision: "apply" | "refuse"; reason?: string } {
  if (!Number.isFinite(rate) || rate <= 0)
    return { decision: "refuse", reason: `${current.quote} was published as ${rate}` };

  const drift = Math.abs(rate - current.rate) / current.rate;
  if (drift > MAX_RATE_DRIFT)
    return {
      decision: "refuse",
      reason: `${current.quote} moves ${(drift * 100).toFixed(1)}% since the last rate on file, past the ${(
        MAX_RATE_DRIFT * 100
      ).toFixed(0)}% limit`,
    };

  return { decision: "apply" };
}

export { describeChange, type ParamChange } from "./paramShape";
