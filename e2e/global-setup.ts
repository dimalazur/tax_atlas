import { seededRuleset } from "./ruleset";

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
