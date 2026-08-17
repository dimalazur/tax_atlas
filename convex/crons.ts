import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.monthly(
  "flag stale tax rules",
  { day: 1, hourUTC: 6, minuteUTC: 0 },
  internal.freshness.flagStaleRules,
);

export default crons;
