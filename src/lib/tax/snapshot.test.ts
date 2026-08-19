import { describe, expect, it } from "vitest";
import {
  DEFAULT_SNAPSHOT,
  describeSnapshot,
  normalizeQuery,
  parseSnapshot,
  snapshotToQuery,
} from "./snapshot";

// A household snapshot is the query string the address bar already carries.
// Saved comparisons store exactly that, so this module is both the URL
// serializer and the validator for anything read back out of the database.

const full =
  "?income=90000&currency=PLN&type=self_employed&marital=married&spouse=30000" +
  "&children=2&year=2024&region=ES:MD&regime=ES:beckham&resident=3&prior=no" +
  "&declare=es-beckham-activity&col=1&housing=capital-2&view=gross&net=42000";

describe("parseSnapshot", () => {
  it("returns the defaults for an empty query", () => {
    expect(parseSnapshot("")).toEqual(DEFAULT_SNAPSHOT);
    expect(parseSnapshot("?")).toEqual(DEFAULT_SNAPSHOT);
  });

  it("reads every input the calculator carries", () => {
    expect(parseSnapshot(full)).toEqual({
      income: "90000",
      currency: "PLN",
      employmentType: "self_employed",
      maritalStatus: "married",
      spouseIncome: "30000",
      children: "2",
      taxYear: "2024",
      regions: { ES: "MD" },
      regimes: { ES: "beckham" },
      yearsResident: "3",
      recentlyResident: "no",
      declared: ["es-beckham-activity"],
      adjustPrices: true,
      housing: "capital-2",
      view: "gross",
      targetNet: "42000",
    });
  });

  it("knows only the three views there are", () => {
    for (const view of ["net", "cost", "gross"] as const) {
      expect(parseSnapshot(`?view=${view}`).view).toBe(view);
    }
    expect(parseSnapshot("?view=employer").view).toBe("net");
  });

  // The target is what the gross-for-net view solves for and is meaningless to
  // the other two, so it travels only with the view that asks for it: a link
  // from the ranking can never arrive carrying a target nobody chose.
  it("carries the wanted net only in the view that solves for it", () => {
    expect(snapshotToQuery({ ...DEFAULT_SNAPSHOT, targetNet: "48000" })).not.toContain("net=");
    expect(
      snapshotToQuery({ ...DEFAULT_SNAPSHOT, view: "gross", targetNet: "48000" }),
    ).toContain("net=48000");
  });

  it("accepts a URLSearchParams as well as a string", () => {
    expect(parseSnapshot(new URLSearchParams("income=70000"))).toEqual({
      ...DEFAULT_SNAPSHOT,
      income: "70000",
    });
  });

  it("uppercases country and region codes but leaves regime ids alone", () => {
    const s = parseSnapshot("?region=es:md,de:9&regime=pt:ifici");
    expect(s.regions).toEqual({ ES: "MD", DE: "9" });
    expect(s.regimes).toEqual({ PT: "ifici" });
  });

  it("falls back to the default when a value is malformed", () => {
    const s = parseSnapshot(
      "?income=abc&currency=USD&type=freelance&marital=widowed&children=9" +
        "&year=20x5&resident=999&prior=maybe&housing=capital-9&col=yes",
    );
    expect(s).toEqual(DEFAULT_SNAPSHOT);
  });

  it("rejects an income longer than nine digits rather than storing it", () => {
    expect(parseSnapshot("?income=1234567890").income).toBe(DEFAULT_SNAPSHOT.income);
    expect(parseSnapshot("?income=123456789").income).toBe("123456789");
  });

  it("drops declarations that are not plain check ids", () => {
    const s = parseSnapshot("?declare=es-beckham-activity,<script>,pt-ifici-activity");
    expect(s.declared).toEqual(["es-beckham-activity", "pt-ifici-activity"]);
  });

  it("sorts and deduplicates declarations", () => {
    expect(parseSnapshot("?declare=b-check,a-check,b-check").declared).toEqual([
      "a-check",
      "b-check",
    ]);
  });

  it("caps how many declarations one query can carry", () => {
    const many = Array.from({ length: 40 }, (_, i) => `check-${i}`).join(",");
    expect(parseSnapshot(`?declare=${many}`).declared).toHaveLength(20);
  });

  it("ignores a spouse income when the household is not married", () => {
    expect(parseSnapshot("?spouse=30000").spouseIncome).toBe(DEFAULT_SNAPSHOT.spouseIncome);
  });
});

describe("snapshotToQuery", () => {
  it("writes only what differs from the defaults", () => {
    expect(snapshotToQuery(DEFAULT_SNAPSHOT)).toBe("?income=60000");
  });

  it("round-trips every input", () => {
    expect(snapshotToQuery(parseSnapshot(full))).toBe(full);
  });

  it("carries the spouse income only for a married household", () => {
    const married = { ...DEFAULT_SNAPSHOT, maritalStatus: "married" as const, spouseIncome: "20000" };
    expect(snapshotToQuery(married)).toBe("?income=60000&marital=married&spouse=20000");
    expect(snapshotToQuery({ ...married, maritalStatus: "single" })).toBe("?income=60000");
  });

  it("serializes per-country choices in a stable order", () => {
    const q = snapshotToQuery({
      ...DEFAULT_SNAPSHOT,
      regions: { PT: "N", ES: "MD" },
      regimes: { NL: "ruling30", ES: "beckham" },
    });
    expect(q).toBe("?income=60000&region=ES:MD,PT:N&regime=ES:beckham,NL:ruling30");
  });
});

describe("normalizeQuery", () => {
  it("drops parameters the calculator never writes", () => {
    expect(normalizeQuery("?evil=1&income=70000&col=1")).toBe("?income=70000&col=1");
  });

  it("reduces anything unrecognizable to the default household", () => {
    expect(normalizeQuery("not a query at all")).toBe("?income=60000");
    expect(normalizeQuery("")).toBe("?income=60000");
  });

  it("is insensitive to the order parameters arrive in", () => {
    expect(normalizeQuery("?col=1&children=2&income=70000")).toBe(
      normalizeQuery("?income=70000&col=1&children=2"),
    );
  });

  it("is idempotent", () => {
    const once = normalizeQuery(full);
    expect(normalizeQuery(once)).toBe(once);
  });
});

describe("describeSnapshot", () => {
  it("names the household in the terms the form uses", () => {
    expect(describeSnapshot(DEFAULT_SNAPSHOT)).toBe("€60,000 · employee · single");
  });

  it("mentions the children and the tax year when they are set", () => {
    expect(
      describeSnapshot({
        ...DEFAULT_SNAPSHOT,
        income: "90000",
        employmentType: "self_employed",
        maritalStatus: "married",
        children: "2",
        taxYear: "2024",
      }),
    ).toBe("€90,000 · self-employed · married · 2 children · 2024");
  });

  it("counts one child in the singular", () => {
    expect(describeSnapshot({ ...DEFAULT_SNAPSHOT, children: "1" })).toContain("1 child");
  });

  it("uses the currency the income was entered in", () => {
    expect(describeSnapshot({ ...DEFAULT_SNAPSHOT, currency: "PLN", income: "200000" })).toBe(
      // Intl separates a currency code from the amount with a non-breaking space
      "PLN 200,000 · employee · single",
    );
  });
});
