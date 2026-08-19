import { calculate } from "./engine";
import type { HouseholdInput, TaxRuleDoc } from "./types";

/**
 * How close the search must bring net to the target before it stops, in the
 * country's own currency. Well below anything the product prints, and far
 * enough above floating-point noise that the loop always terminates.
 */
const TOLERANCE = 0.005;

/** enough halvings to close any bracket this product can open, to well under the tolerance */
const MAX_STEPS = 200;

/**
 * The gross income that yields a given household net, found by searching the
 * engine rather than by inverting seventeen tax systems by hand. Net rises with
 * gross in every country modeled — the engine's sanity battery asserts it — so
 * bisection cannot get stuck on the way.
 *
 * Everything is in the country's own currency, as the engine works. Only the
 * primary earner's gross moves: a spouse's income is part of the household the
 * target is measured against, not part of what is being solved for.
 *
 * Null when no gross is the answer: a target of nothing, a household that
 * already nets more than it asked for, or a country whose net stops rising
 * before the target — which no country modeled here does, but a top rate of
 * 100% would, and the search has to end whatever it is handed.
 */
export function grossForNet(
  rule: TaxRuleDoc,
  input: HouseholdInput,
  targetNet: number,
): number | null {
  if (!(targetNet > 0)) return null;

  const netAt = (gross: number) => calculate(rule, { ...input, grossAnnual: gross }).netAnnual;

  let low = 0;
  const floor = netAt(low);
  if (floor > targetNet + TOLERANCE) return null;

  let high = Math.max(targetNet, 1);
  let reached = netAt(high);
  while (reached < targetNet) {
    const next = high * 2;
    const nextNet = netAt(next);
    // net that no longer climbs when gross doubles is net that never gets there
    if (!Number.isFinite(nextNet) || nextNet <= reached) return null;
    [high, reached] = [next, nextNet];
  }

  for (let step = 0; step < MAX_STEPS && high - low > TOLERANCE; step++) {
    const mid = (low + high) / 2;
    if (netAt(mid) < targetNet) low = mid;
    else high = mid;
  }

  return high;
}
