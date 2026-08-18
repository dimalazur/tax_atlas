/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as calculator from "../calculator.js";
import type * as comparisons from "../comparisons.js";
import type * as crons from "../crons.js";
import type * as exchange from "../exchange.js";
import type * as freshness from "../freshness.js";
import type * as seed from "../seed.js";
import type * as tasks from "../tasks.js";
import type * as updates from "../updates.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  calculator: typeof calculator;
  comparisons: typeof comparisons;
  crons: typeof crons;
  exchange: typeof exchange;
  freshness: typeof freshness;
  seed: typeof seed;
  tasks: typeof tasks;
  updates: typeof updates;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
