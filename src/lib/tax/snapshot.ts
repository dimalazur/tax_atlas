import { parseHousing } from "./cost";
import { currencies } from "./countries";
import type { EmploymentType, MaritalStatus } from "./types";

/**
 * The currencies the URL scheme accepts: exactly the ones a country module
 * says it uses. Adding a country therefore cannot ship a currency the parser
 * would reject.
 */
export const SUPPORTED_CURRENCIES = currencies;

/**
 * Which question the comparison is answering. The three are the same countries
 * and the same household seen from three sides: what the worker keeps, what the
 * payer spends, and what gross a wanted net costs.
 */
export type ComparisonView = "net" | "cost" | "gross";

const VIEWS: ComparisonView[] = ["net", "cost", "gross"];

/**
 * The household inputs as the address bar carries them. Saved comparisons store
 * the same query string, so this module is both the URL serializer and the
 * validator for anything read back out of the database.
 */
export interface HouseholdSnapshot {
  income: string;
  currency: string;
  employmentType: EmploymentType;
  maritalStatus: MaritalStatus;
  spouseIncome: string;
  children: string;
  /** empty = latest available tax year */
  taxYear: string;
  regions: Record<string, string>;
  regimes: Record<string, string>;
  yearsResident: string;
  recentlyResident: "" | "yes" | "no";
  declared: string[];
  adjustPrices: boolean;
  housing: string;
  view: ComparisonView;
  /** the net the gross-for-net view solves for; ignored by the other two */
  targetNet: string;
}

export const DEFAULT_SNAPSHOT: HouseholdSnapshot = {
  income: "60000",
  currency: "EUR",
  employmentType: "employee",
  maritalStatus: "single",
  spouseIncome: "0",
  children: "0",
  taxYear: "",
  regions: {},
  regimes: {},
  yearsResident: "",
  recentlyResident: "",
  declared: [],
  adjustPrices: false,
  housing: "",
  view: "net",
  /** €3,000 a month, the figure a negotiation is usually conducted in */
  targetNet: "36000",
};

/** as many self-declared conditions as every modeled regime could ever ask for */
const MAX_DECLARATIONS = 20;

const digits = (value: string | null, max: number, fallback: string) =>
  value && new RegExp(`^\\d{1,${max}}$`).test(value) ? value : fallback;

function parsePerCountry(raw: string | null, pattern: RegExp): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of (raw ?? "").split(",")) {
    const m = pattern.exec(pair);
    if (m) out[m[1].toUpperCase()] = m[2];
  }
  return out;
}

const serializePerCountry = (map: Record<string, string>) =>
  Object.keys(map)
    .sort()
    .map((c) => `${c}:${map[c]}`)
    .join(",");

export function parseSnapshot(search: string | URLSearchParams): HouseholdSnapshot {
  const q =
    typeof search === "string"
      ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
      : search;

  const maritalStatus: MaritalStatus = q.get("marital") === "married" ? "married" : "single";
  const regions = parsePerCountry(q.get("region"), /^([A-Za-z]{2}):([A-Za-z0-9]{1,8})$/);
  for (const c of Object.keys(regions)) regions[c] = regions[c].toUpperCase();
  const prior = q.get("prior");
  const housing = q.get("housing");
  const year = q.get("year");
  const children = digits(q.get("children"), 1, DEFAULT_SNAPSHOT.children);

  return {
    income: digits(q.get("income"), 9, DEFAULT_SNAPSHOT.income),
    currency: SUPPORTED_CURRENCIES.includes(q.get("currency") ?? "")
      ? (q.get("currency") as string)
      : DEFAULT_SNAPSHOT.currency,
    employmentType:
      q.get("type") === "self_employed" ? "self_employed" : ("employee" as EmploymentType),
    maritalStatus,
    spouseIncome:
      maritalStatus === "married"
        ? digits(q.get("spouse"), 9, DEFAULT_SNAPSHOT.spouseIncome)
        : DEFAULT_SNAPSHOT.spouseIncome,
    children: children && Number(children) <= 5 ? children : DEFAULT_SNAPSHOT.children,
    taxYear: year && /^\d{4}$/.test(year) ? year : DEFAULT_SNAPSHOT.taxYear,
    regions,
    regimes: parsePerCountry(q.get("regime"), /^([A-Za-z]{2}):([a-z0-9]{1,16})$/),
    yearsResident: digits(q.get("resident"), 2, DEFAULT_SNAPSHOT.yearsResident),
    recentlyResident: prior === "yes" || prior === "no" ? prior : "",
    declared: [
      ...new Set(
        (q.get("declare") ?? "").split(",").filter((id) => /^[a-z0-9-]{1,40}$/.test(id)),
      ),
    ]
      .sort()
      .slice(0, MAX_DECLARATIONS),
    adjustPrices: q.get("col") === "1",
    housing: housing && parseHousing(housing) ? housing : DEFAULT_SNAPSHOT.housing,
    view: VIEWS.find((v) => v === q.get("view")) ?? DEFAULT_SNAPSHOT.view,
    targetNet: digits(q.get("net"), 9, DEFAULT_SNAPSHOT.targetNet),
  };
}

export function snapshotToQuery(s: HouseholdSnapshot): string {
  const q = new URLSearchParams();
  q.set("income", s.income || "0");
  if (s.currency !== "EUR") q.set("currency", s.currency);
  if (s.employmentType !== "employee") q.set("type", s.employmentType);
  if (s.maritalStatus !== "single") {
    q.set("marital", s.maritalStatus);
    q.set("spouse", s.spouseIncome || "0");
  }
  if (s.children !== "0") q.set("children", s.children);
  if (s.taxYear) q.set("year", s.taxYear);
  const regionStr = serializePerCountry(s.regions);
  if (regionStr) q.set("region", regionStr);
  const regimeStr = serializePerCountry(s.regimes);
  if (regimeStr) q.set("regime", regimeStr);
  if (s.yearsResident) q.set("resident", s.yearsResident);
  if (s.recentlyResident) q.set("prior", s.recentlyResident);
  const declareStr = [...s.declared].sort().join(",");
  if (declareStr) q.set("declare", declareStr);
  if (s.adjustPrices) q.set("col", "1");
  if (s.housing) q.set("housing", s.housing);
  if (s.view !== DEFAULT_SNAPSHOT.view) q.set("view", s.view);
  // the target is only meaningful to the view that solves for it, so the other
  // two never carry it — a link from them cannot arrive with a stale target
  if (s.view === "gross" && s.targetNet !== DEFAULT_SNAPSHOT.targetNet) {
    q.set("net", s.targetNet || "0");
  }
  // the separators inside per-country and declaration lists stay readable — the
  // URL scheme doubles as the SEO surface, and every value is validated above
  return `?${q.toString().replace(/%3A/g, ":").replace(/%2C/g, ",")}`;
}

/** the only shape a stored query is allowed to take: parsed, validated, rewritten */
export const normalizeQuery = (raw: string) => snapshotToQuery(parseSnapshot(raw));

/** a one-line description of a household, for naming a saved comparison */
export function describeSnapshot(s: HouseholdSnapshot): string {
  const money = (value: string) =>
    new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: s.currency,
      maximumFractionDigits: 0,
    }).format(Number(value || 0));
  const parts = [
    s.view === "gross" ? `${money(s.targetNet)} net wanted` : money(s.income),
    ...(s.view === "cost" ? ["employer cost"] : []),
    s.employmentType === "employee" ? "employee" : "self-employed",
    s.maritalStatus,
  ];
  const kids = Number(s.children);
  if (kids > 0) parts.push(`${kids} ${kids === 1 ? "child" : "children"}`);
  if (s.taxYear) parts.push(s.taxYear);
  return parts.join(" · ");
}
