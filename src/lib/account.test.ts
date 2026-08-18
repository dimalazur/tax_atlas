import { describe, expect, it } from "vitest";
import { generateAccountKey, hashAccountKey, isAccountKey, normalizeAccountKey } from "./account";

// An account is a key its holder keeps. It is generated in the browser and only
// its hash ever reaches the server, so these two functions are the whole of the
// authentication story — and the key has to survive being typed by a human.

describe("generateAccountKey", () => {
  it("produces a key of its own accepted shape", () => {
    expect(isAccountKey(generateAccountKey())).toBe(true);
  });

  it("does not repeat itself", () => {
    const keys = new Set(Array.from({ length: 50 }, generateAccountKey));
    expect(keys.size).toBe(50);
  });

  it("avoids characters a reader could confuse", () => {
    const key = generateAccountKey();
    expect(key).not.toMatch(/[01ILOU]/);
  });
});

describe("normalizeAccountKey", () => {
  const key = "ABCD2345-EFGH6789-JKMN2345-PQRS6789";

  it("accepts the key as generated", () => {
    expect(normalizeAccountKey(key)).toBe(key);
  });

  it("forgives case, spacing and missing dashes", () => {
    expect(normalizeAccountKey(" abcd2345 efgh6789 jkmn2345 pqrs6789 ")).toBe(key);
    expect(normalizeAccountKey("ABCD2345EFGH6789JKMN2345PQRS6789")).toBe(key);
  });

  it("rejects anything that is not a key", () => {
    expect(normalizeAccountKey("")).toBe("");
    expect(normalizeAccountKey("hunter2")).toBe("");
    expect(normalizeAccountKey(key.slice(0, -1))).toBe("");
    expect(normalizeAccountKey(`${key}5`)).toBe("");
    expect(normalizeAccountKey(key.replace("A", "0"))).toBe("");
  });
});

describe("isAccountKey", () => {
  it("only accepts a normalized key", () => {
    expect(isAccountKey("ABCD2345-EFGH6789-JKMN2345-PQRS6789")).toBe(true);
    expect(isAccountKey("abcd2345-efgh6789-jkmn2345-pqrs6789")).toBe(false);
    expect(isAccountKey(null)).toBe(false);
    expect(isAccountKey(42)).toBe(false);
  });
});

describe("hashAccountKey", () => {
  it("is a sha-256 digest in hex", async () => {
    expect(await hashAccountKey(generateAccountKey())).toMatch(/^[0-9a-f]{64}$/);
  });

  it("is stable for one key and different for another", async () => {
    const a = generateAccountKey();
    const b = generateAccountKey();
    expect(await hashAccountKey(a)).toBe(await hashAccountKey(a));
    expect(await hashAccountKey(a)).not.toBe(await hashAccountKey(b));
  });

  it("hashes what the user typed the same as what was generated", async () => {
    const key = generateAccountKey();
    expect(await hashAccountKey(key.toLowerCase().replace(/-/g, " "))).toBe(
      await hashAccountKey(key),
    );
  });

  it("refuses to hash something that is not a key", async () => {
    await expect(hashAccountKey("hunter2")).rejects.toThrow();
  });
});
