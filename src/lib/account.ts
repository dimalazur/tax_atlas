/** no 0/1/I/L/O/U — the key gets read aloud and typed by hand */
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

const KEY_CHARS = 32;

const grouped = (chars: string) => (chars.match(/.{1,8}/g) ?? []).join("-");

/** a fresh account key; ~157 bits, generated in the browser and never sent anywhere */
export function generateAccountKey(): string {
  const chars: string[] = [];
  const buf = new Uint8Array(64);
  while (chars.length < KEY_CHARS) {
    crypto.getRandomValues(buf);
    for (const byte of buf) {
      if (chars.length === KEY_CHARS) break;
      // 240 = 8 × 30, so the remainder below stays uniform over the alphabet
      if (byte >= 240) continue;
      chars.push(ALPHABET[byte % ALPHABET.length]);
    }
  }
  return grouped(chars.join(""));
}

/** the canonical form of a key a user typed, or "" if it is not a key at all */
export function normalizeAccountKey(input: string): string {
  const bare = String(input ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (bare.length !== KEY_CHARS) return "";
  if (![...bare].every((c) => ALPHABET.includes(c))) return "";
  return grouped(bare);
}

export function isAccountKey(value: unknown): value is string {
  return typeof value === "string" && normalizeAccountKey(value) === value;
}

/** the only form of the key the server ever sees */
export async function hashAccountKey(key: string): Promise<string> {
  const normalized = normalizeAccountKey(key);
  if (!normalized) throw new Error("Not an account key");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
