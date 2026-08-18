"use client";

import { checkEligibility, eligibilityChecks } from "@/lib/tax/engine";
import type { HouseholdInput, TaxRuleDoc } from "@/lib/tax/types";
import { Badge } from "@/components/ui/badge";
import type { HouseholdState } from "@/components/tax/household";

const VERDICT = {
  eligible: {
    label: "You qualify",
    className: "border-emerald-500 text-emerald-600 dark:text-emerald-400",
  },
  ineligible: {
    label: "You do not qualify",
    className: "border-red-500 text-red-600 dark:text-red-400",
  },
  unknown: {
    label: "Eligibility unknown",
    className: "border-amber-500 text-amber-600 dark:text-amber-400",
  },
} as const;

const MARK = { met: "✓", failed: "✗", unknown: "?" } as const;

/**
 * Judges each regime a country offers against the visitor's own answers.
 * A regime stays selectable whatever the verdict says — the point is to tell
 * the visitor where they stand, not to lock them out of a scenario.
 */
export function RegimeEligibility({
  regimes,
  input,
  state,
}: {
  regimes: TaxRuleDoc[];
  input: HouseholdInput;
  state: HouseholdState;
}) {
  if (regimes.length === 0) return null;

  return (
    <div className="mb-4 rounded-lg border p-3">
      <h3 className="mb-2 text-sm font-semibold">Regime eligibility</h3>
      <div className="flex flex-col gap-4">
        {regimes.map((rule) => {
          const verdict = checkEligibility(rule, input, state.profile);
          const style = VERDICT[verdict.status];
          const declarations = eligibilityChecks(rule).filter((c) => c.kind === "declared");

          return (
            <div key={rule.regime} className="text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{rule.regimeName}</span>
                <Badge variant="outline" className={`font-normal ${style.className}`}>
                  {style.label}
                </Badge>
              </div>
              {verdict.reason && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {verdict.status === "ineligible" ? "Fails: " : "Not yet answered: "}
                  {verdict.reason}
                </p>
              )}
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {verdict.checks.map((c) => (
                  <li key={c.id} className="flex gap-2">
                    <span
                      aria-label={c.status}
                      className={
                        c.status === "met"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : c.status === "failed"
                            ? "text-red-600 dark:text-red-400"
                            : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {MARK[c.status]}
                    </span>
                    <span>{c.label}</span>
                  </li>
                ))}
              </ul>
              {declarations.length > 0 && (
                <div className="mt-2 flex flex-col gap-1.5">
                  {declarations.map((c) => (
                    <label key={c.id} className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-3.5 accent-emerald-600"
                        checked={state.profile.declared?.[c.id] === true}
                        onChange={(e) => state.setDeclared(c.id, e.target.checked)}
                      />
                      <span>I confirm this applies to me</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        A simplified reading of the published conditions — not a determination by the tax
        authority. Conditions it cannot check (nationality and visa status, employer
        registration, application deadlines) are not covered.
      </p>
    </div>
  );
}
