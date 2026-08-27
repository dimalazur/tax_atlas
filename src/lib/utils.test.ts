import { describe, expect, it } from "vitest";
import { signedDeduction } from "./utils";

// A deduction is normally subtracted, and rendering it is normally a minus
// sign. Czechia's daňový bonus is the case that breaks the shortcut: the child
// credit can exceed the tax, so income tax comes out negative and the
// household is owed money. Three pages draw that figure, and all three used to
// print a minus in front of it.

const money = (n: number) => `CZK ${n.toLocaleString("en-US")}`;

describe("signedDeduction", () => {
  it("subtracts an ordinary deduction", () => {
    expect(signedDeduction(27840, money)).toBe("− CZK 27,840");
  });

  it("adds one that has come out negative", () => {
    expect(signedDeduction(-32364, money)).toBe("+ CZK 32,364");
  });

  it("leaves nothing owed either way", () => {
    expect(signedDeduction(0, money)).toBe("− CZK 0");
  });
});
