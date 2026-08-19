import { paramKinds } from "./countries";
import type { ParamKind, ParamKinds } from "./countries/types";
import { calculate } from "./engine";
import type { EmploymentType, HouseholdInput, TaxRuleDoc } from "./types";

/**
 * The gate every automated write to a tax rule comes through. Human
 * re-verification is no longer the only write path, but it is still the only
 * trusted one: what passes this gate lands as `unreviewed`, never as verified.
 */

export type Guardrail = "identity" | "source" | "shape" | "bounds" | "movement" | "effect";

/** a replacement parameter set, as a machine read it from a published source */
export interface RuleProposal {
  countryCode: string;
  taxYear: number;
  employmentType: EmploymentType;
  regime?: string;
  params: Record<string, unknown>;
  sourceName: string;
  sourceUrl: string;
  /** ISO timestamp at which the proposing feed read its source */
  fetchedAt: string;
}

export interface ParamChange {
  /** dotted path into the parameter object, array indices included */
  path: string;
  from: number;
  to: number;
}

export interface UpdateVerdict {
  decision: "apply" | "refuse";
  /** what the proposal moves; on a refusal, what it would have moved */
  changes: ParamChange[];
  guardrail?: Guardrail;
  reason?: string;
}

/** how far a rate may move in one automated step, in absolute points */
export const MAX_RATE_MOVE = 0.05;
/** how far an amount may move in one automated step, relative to its old value */
export const MAX_AMOUNT_MOVE = 0.25;
/** how far a reference household's net may move as a result of one update */
export const MAX_NET_MOVE = 0.05;
/** the incomes the effect guardrail probes, as multiples of the reference gross */
export const PROBE_MULTIPLES = [0.5, 1, 2, 5];

const DEFAULT_REFERENCE_GROSS = 60000;

/**
 * The gate bounds a rate and an amount differently, so it has to know which one
 * it is holding. A country that has declared the kind of its parameters is
 * taken at its word; for one that has not, a value currently between zero and
 * one is read as a rate and anything else as an amount.
 *
 * Reading kind off the current value is wrong wherever a parameter is allowed
 * to be zero — §32a's constant term is euros in every zone of the German
 * formula and zero in the first of them — which is what a declaration fixes.
 */
const isRate = (value: number) => value >= 0 && value <= 1;

/**
 * The path a parameter is declared at: the path the gate names it at with list
 * indices collapsed, because the third band of a table holds the same kind of
 * number as the first.
 */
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

/**
 * Collects the numbers the proposal moves, or the first place its shape departs
 * from the approved one. Anything that is not a number has to be identical:
 * automation moves numbers and nothing else.
 */
function diff(
  current: unknown,
  proposed: unknown,
  path: string,
  changes: ParamChange[],
): string | null {
  if (typeof current === "number") {
    if (typeof proposed !== "number" || !Number.isFinite(proposed))
      return `${path} is a number in the approved parameters and is not one here`;
    if (proposed !== current) changes.push({ path, from: current, to: proposed });
    return null;
  }

  if (Array.isArray(current)) {
    if (!Array.isArray(proposed)) return `${path} is a list in the approved parameters`;
    if (proposed.length !== current.length)
      return `${path} has ${proposed.length} entries where the approved parameters have ${current.length}`;
    for (let i = 0; i < current.length; i++) {
      const failure = diff(current[i], proposed[i], join(path, i), changes);
      if (failure) return failure;
    }
    return null;
  }

  if (current !== null && typeof current === "object") {
    if (proposed === null || typeof proposed !== "object" || Array.isArray(proposed))
      return `${path} is a group of parameters in the approved parameters`;
    const a = current as Record<string, unknown>;
    const b = proposed as Record<string, unknown>;
    const missing = Object.keys(a).find((k) => !(k in b));
    if (missing) return `${join(path, missing)} is missing`;
    const extra = Object.keys(b).find((k) => !(k in a));
    if (extra) return `${join(path, extra)} is not a parameter this country's calculator reads`;
    for (const key of Object.keys(a)) {
      const failure = diff(a[key], b[key], join(path, key), changes);
      if (failure) return failure;
    }
    return null;
  }

  if (current !== proposed)
    return `${path} is not a number, so an automated update may not change it`;
  return null;
}

/** every list of bracket-shaped entries in a parameter object, by path */
function bracketLists(value: unknown, path: string, out: [string, unknown[]][] = []) {
  if (Array.isArray(value)) {
    const bracketish =
      value.length > 0 &&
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
    } else if (change.from === 0) {
      // An amount has no size to move relative to while it is nothing, and a
      // parameter switched on for the first time is a rule change rather than a
      // drift, which is a person's to write.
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

/**
 * Judges a proposal against the rule as it stands. The guardrails run in the
 * order a failure is most likely, and the first one to refuse names itself.
 */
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

  const changes: ParamChange[] = [];
  const shapeFailure = diff(current.params, proposal.params, "", changes);
  if (shapeFailure) return refuse("shape", shapeFailure);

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

/** how far an exchange rate may move between two automated refreshes */
export const MAX_RATE_DRIFT = 0.1;

/**
 * The same gate, for the one feed that publishes machine-readable numbers of
 * its own. There is no shape to check — a rate is a single number — so what is
 * left is that it is a rate at all, and that it has not moved further than a
 * currency moves.
 */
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

/** a one-line summary of a change, for the review queue */
export const describeChange = (c: ParamChange) => `${c.path}: ${c.from} → ${c.to}`;
