import { describe, expect, it } from "vitest";
import { rules, type RuleSeed } from "./data";
import { MAX_AMOUNT_MOVE, paramPattern, reviewUpdate, type RuleProposal } from "./updates";
import { paramKinds } from "./countries";
import type { TaxRuleDoc } from "./types";

// The gate every automated write comes through. Automation may move numbers
// inside a shape a person approved, from the source that person vetted, by an
// amount that is neither individually nor collectively absurd — and nothing
// else. Each refusal has to name the guardrail that produced it, because the
// refusals are what a maintainer reads.

const asDoc = (r: RuleSeed): TaxRuleDoc => ({
  ...r,
  params: r.params as Record<string, unknown>,
  verifiedAt: "2026-08-18",
  status: r.status ?? "verified",
});

const current = rules
  .map(asDoc)
  .find((r) => r.countryCode === "DE" && r.taxYear === 2025 && r.employmentType === "employee")!;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** every number in a parameter object, at the path the gate names it at */
function numbersIn(value: unknown, path = "", out: [string, number][] = []): [string, number][] {
  if (typeof value === "number") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((e, i) => numbersIn(e, path ? `${path}.${i}` : `${i}`, out));
  else if (value !== null && typeof value === "object")
    for (const [k, v] of Object.entries(value)) numbersIn(v, path ? `${path}.${k}` : k, out);
  return out;
}

const setAt = (params: Record<string, unknown>, path: string, value: number) => {
  const keys = path.split(".");
  let cursor = params as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) cursor = cursor[key] as Record<string, unknown>;
  cursor[keys[keys.length - 1]] = value;
};

/** a proposal that changes nothing, which each test then edits into its case */
function proposal(edit: (params: Record<string, unknown>) => void = () => {}): RuleProposal {
  const params = clone(current.params);
  edit(params);
  return {
    countryCode: current.countryCode,
    taxYear: current.taxYear,
    employmentType: current.employmentType,
    regime: current.regime,
    params,
    sourceName: current.sourceName,
    sourceUrl: current.sourceUrl,
    fetchedAt: "2026-08-18T06:00:00.000Z",
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const social = (p: Record<string, unknown>) => p.social as Record<string, number>;
const zones = (p: Record<string, unknown>) => p.zones as any[];
const regions = (p: Record<string, unknown>) => p.regions as any[];

describe("an accepted update", () => {
  it("accepts a proposal that changes nothing, and says nothing changed", () => {
    const verdict = reviewUpdate(current, proposal());
    expect(verdict.decision).toBe("apply");
    expect(verdict.changes).toEqual([]);
  });

  it("accepts a moved number and names it with the value it replaces", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        social(p).pensionRate = 0.1;
      }),
    );
    expect(verdict.decision).toBe("apply");
    expect(verdict.changes).toEqual([{ path: "social.pensionRate", from: 0.093, to: 0.1 }]);
  });

  it("reaches numbers nested inside arrays", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        zones(p)[0].upTo = 12300;
      }),
    );
    expect(verdict.decision).toBe("apply");
    expect(verdict.changes).toEqual([{ path: "zones.0.upTo", from: 12096, to: 12300 }]);
  });
});

describe("the shape guardrail", () => {
  it("refuses a parameter nobody wrote a calculator for", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        (p as Record<string, unknown>).solidaritySurcharge = 0.055;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("shape");
    expect(verdict.reason).toContain("solidaritySurcharge");
  });

  it("refuses a dropped parameter", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        delete social(p).careRate;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("shape");
    expect(verdict.reason).toContain("social.careRate");
  });

  it("refuses a number that arrives as a string", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        (social(p) as Record<string, unknown>).pensionRate = "0.093";
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("shape");
  });

  it("refuses a bracket added or removed", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        zones(p).pop();
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("shape");
    expect(verdict.reason).toContain("zones");
  });

  it("refuses a changed word, because automation moves numbers and nothing else", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        regions(p)[0].name = "Kirchensteuer (neu)";
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("shape");
  });
});

describe("the bounds guardrail", () => {
  it("refuses a rate above one", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        social(p).careRate = 1.8;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("bounds");
    expect(verdict.reason).toContain("social.careRate");
  });

  it("refuses a negative amount", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        social(p).healthCeiling = -66150;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("bounds");
  });

  it("refuses bracket ceilings that stop ascending", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        zones(p)[1].upTo = 11000;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("bounds");
    expect(verdict.reason).toContain("zones");
  });
});

describe("the movement guardrail", () => {
  const allowance = current.params.employeeAllowance as number;

  it("accepts a move just inside the bound", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        p.employeeAllowance = Math.floor(allowance * (1 + MAX_AMOUNT_MOVE) - 1);
      }),
    );
    expect(verdict.decision).toBe("apply");
  });

  it("refuses a move just outside it", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        p.employeeAllowance = Math.ceil(allowance * (1 + MAX_AMOUNT_MOVE) + 1);
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("movement");
    expect(verdict.reason).toContain("employeeAllowance");
  });

  it("refuses a shifted decimal point", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        social(p).pensionCeiling = 966000;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("movement");
  });
});

describe("the source guardrail", () => {
  it("refuses a proposal from a host nobody vetted", () => {
    const verdict = reviewUpdate(current, {
      ...proposal(),
      sourceUrl: "https://steuer-blog.example.com/tabellen-2026",
    });
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("source");
  });

  // Read off the rule's own source rather than written down: the vetted host is
  // whichever one the seed currently cites, and typing one here freezes a
  // coincidence — this test failed the day Germany's citation moved from the
  // ministry's calculator to the ministry's Programmablaufplan, though nothing
  // about the guardrail had changed.
  it("accepts another page on the vetted host", () => {
    const elsewhere = new URL(current.sourceUrl);
    elsewhere.pathname = "/eine-andere-seite";
    elsewhere.search = "";
    const verdict = reviewUpdate(current, { ...proposal(), sourceUrl: elsewhere.toString() });
    expect(verdict.decision).toBe("apply");
  });

  it("refuses a source that is not a fetchable https URL", () => {
    const verdict = reviewUpdate(current, {
      ...proposal(),
      sourceUrl: new URL(current.sourceUrl).host,
    });
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("source");
  });
});

describe("the effect guardrail", () => {
  it("refuses numbers that are individually plausible but collectively absurd", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        const s = social(p);
        s.pensionRate += 0.04;
        s.unemploymentRate += 0.04;
        s.healthRate += 0.04;
        s.careRate += 0.04;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("effect");
    expect(verdict.reason).toMatch(/net/i);
  });

  it("catches a change that only bites at incomes above the reference", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        zones(p)[4].rate += 0.04;
      }),
      { referenceGross: 60000 },
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("effect");
  });
});

describe("the identity guardrail", () => {
  it("refuses a proposal for a tax year the rule does not cover", () => {
    const verdict = reviewUpdate(current, { ...proposal(), taxYear: 2026 });
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("identity");
    expect(verdict.reason).toMatch(/new rule/i);
  });

  it("refuses a proposal aimed at another country or another employment type", () => {
    expect(reviewUpdate(current, { ...proposal(), countryCode: "AT" }).guardrail).toBe("identity");
    expect(reviewUpdate(current, { ...proposal(), employmentType: "self_employed" }).guardrail).toBe(
      "identity",
    );
  });
});

describe("every refusal", () => {
  it("names its guardrail and gives a reason a maintainer can act on", () => {
    const refusals = [
      proposal((p) => {
        (p as Record<string, unknown>).newThing = 1;
      }),
      proposal((p) => {
        social(p).careRate = 2;
      }),
      proposal((p) => {
        social(p).pensionCeiling = 1;
      }),
      { ...proposal(), sourceUrl: "https://elsewhere.example/x" },
      { ...proposal(), taxYear: 2031 },
    ];
    for (const p of refusals) {
      const verdict = reviewUpdate(current, p);
      expect(verdict.decision).toBe("refuse");
      expect(verdict.guardrail).toBeTruthy();
      expect(verdict.reason!.length).toBeGreaterThan(10);
    }
  });
});

// ---------------------------------------------------------------------------

describe("what kind of number a parameter is", () => {
  // The gate bounds a rate and an amount differently, so it has to know which
  // one it is holding, and reading that off the value is wrong wherever a
  // parameter is allowed to be zero. Germany's §32a constant term is euros in
  // both quadratic zones and zero in the first of them.

  it("does not call a euro constant a rate because it is zero in one band", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        zones(p)[1].c = 24.5;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.reason).not.toContain("is a rate");
    expect(verdict.guardrail).toBe("movement");
    expect(verdict.reason).toContain("zero");
  });

  it("holds a declared rate to one wherever in a list it sits", () => {
    const verdict = reviewUpdate(
      current,
      proposal((p) => {
        zones(p)[4].rate = 1.2;
      }),
    );
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("bounds");
    expect(verdict.reason).toContain("is a rate");
  });

  it("goes on reading kind off the value for a country that has not said", () => {
    const undeclared = rules
      .map(asDoc)
      .find((r) => !paramKinds[r.countryCode] && r.taxYear === 2025)!;
    const params = clone(undeclared.params);
    const [path, value] = numbersIn(params).find(([, v]) => v > 0 && v < 1)!;
    setAt(params, path, 1.8);
    const verdict = reviewUpdate(undeclared, {
      countryCode: undeclared.countryCode,
      taxYear: undeclared.taxYear,
      employmentType: undeclared.employmentType,
      regime: undeclared.regime,
      params,
      sourceName: undeclared.sourceName,
      sourceUrl: undeclared.sourceUrl,
      fetchedAt: "2026-08-19T06:00:00.000Z",
    });
    expect(value).toBeLessThan(1);
    expect(verdict.decision).toBe("refuse");
    expect(verdict.guardrail).toBe("bounds");
    expect(verdict.reason).toContain("is a rate");
  });

  it("accounts for every number a declaring country holds, in every year", () => {
    // A declaration is all-or-nothing: a parameter the country forgot would
    // fall back to the guess this file exists to replace, and silently.
    for (const [code, declared] of Object.entries(paramKinds)) {
      const held = new Set(
        rules
          .filter((r) => r.countryCode === code)
          .flatMap((r) => numbersIn(r.params as Record<string, unknown>))
          .map(([path]) => paramPattern(path)),
      );
      expect([...held].sort(), `${code} holds a number it has not said the kind of`).toEqual(
        Object.keys(declared).sort(),
      );
    }
  });
});
