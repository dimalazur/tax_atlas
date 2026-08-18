import { seededRuleset } from "./ruleset";

/**
 * The one prerequisite these tests cannot supply for themselves. They read the
 * real dev stack and never write to it, which also means they cannot seed it —
 * and an unseeded backend makes every assertion below fail for the same wrong
 * reason. Better to say so once, here, than seventeen times as a missing card.
 */
export default async function globalSetup(): Promise<void> {
  let ruleset;
  try {
    ruleset = await seededRuleset();
  } catch (cause) {
    throw new Error(
      `Could not reach the Convex backend. Start the dev stack first — \`npx convex dev\` — then re-run.\n${String(cause)}`,
    );
  }
  if (ruleset.rules.length === 0) {
    throw new Error("The Convex backend holds no tax rules. Seed it: `npx convex run seed:run`.");
  }
}
