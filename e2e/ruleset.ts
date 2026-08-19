import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * What the database actually holds, asked of it directly rather than through
 * the page. A page that quietly drops rules looks complete on its own terms —
 * only an independent count can say whether "every rule" is really every rule.
 *
 * This is the same backend the browser talks to, so it is not a second source
 * of truth standing in for the real one; it is the real one, read over the
 * query API instead of over the socket the app uses.
 */

/** the deployment the app is pointed at, as Next reads it out of `.env.local` */
function convexUrl(): string {
  if (process.env.NEXT_PUBLIC_CONVEX_URL) return process.env.NEXT_PUBLIC_CONVEX_URL;
  const env = readFileSync(resolve(__dirname, "../.env.local"), "utf8");
  const found = /^NEXT_PUBLIC_CONVEX_URL=(.+)$/m.exec(env);
  if (!found) throw new Error("no NEXT_PUBLIC_CONVEX_URL in the environment or .env.local");
  return found[1].trim();
}

/** the fields of a seeded rule these tests hold the pages to */
export interface SeededRule {
  status: "verified" | "draft" | "stale" | "unreviewed";
  verifiedAt: string;
}

interface Ruleset {
  rules: SeededRule[];
  countries: unknown[];
}

export async function seededRuleset(): Promise<Ruleset> {
  const response = await fetch(`${convexUrl()}/api/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "calculator:getRuleset", args: {}, format: "json" }),
  });
  if (!response.ok) throw new Error(`the Convex backend answered ${response.status}`);
  const body = await response.json();
  if (body.status !== "success") throw new Error(`getRuleset failed: ${JSON.stringify(body)}`);
  return body.value as Ruleset;
}
