import { calculate } from "./engine";
import type { HouseholdInput, TaxRuleDoc } from "./types";

const TOLERANCE = 0.005;

const MAX_STEPS = 200;

// bisect the engine instead of inverting 31 tax systems
export function grossForNet(
  rule: TaxRuleDoc,
  input: HouseholdInput,
  targetNet: number,
): number | null {
  if (!(targetNet > 0)) return null;

  const netAt = (gross: number) => calculate(rule, { ...input, grossAnnual: gross }).netAnnual;

  let low = 0;
  const floor = netAt(low);
  // zero gross already beats the target
  if (floor > targetNet + TOLERANCE) return null;

  let high = Math.max(targetNet, 1);
  let reached = netAt(high);
  // double until we overshoot
  while (reached < targetNet) {
    const next = high * 2;
    const nextNet = netAt(next);
    // net must keep rising, or there is no answer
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
