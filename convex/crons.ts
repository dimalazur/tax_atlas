import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.monthly(
  "flag stale tax rules",
  { day: 1, hourUTC: 6, minuteUTC: 0 },
  internal.freshness.flagStaleRules,
);

// the ECB publishes around 16:00 CET; this reads the day after, unattended
crons.daily("refresh exchange rates", { hourUTC: 6, minuteUTC: 30 }, internal.exchange.refresh);

export default crons;
