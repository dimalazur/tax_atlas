"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { parseHousing } from "@/lib/tax/cost";
import { selectRegion } from "@/lib/tax/engine";
import type {
  EligibilityProfile,
  EmploymentType,
  MaritalStatus,
  RegionOption,
  TaxRuleDoc,
} from "@/lib/tax/types";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface HouseholdState {
  incomeStr: string;
  setIncomeStr: (v: string) => void;
  inputCurrency: string;
  setInputCurrency: (v: string) => void;
  employmentType: EmploymentType;
  setEmploymentType: (v: EmploymentType) => void;
  maritalStatus: MaritalStatus;
  setMaritalStatus: (v: MaritalStatus) => void;
  spouseIncomeStr: string;
  setSpouseIncomeStr: (v: string) => void;
  children: string;
  setChildren: (v: string) => void;
  /** empty string = latest available tax year */
  taxYearStr: string;
  setTaxYearStr: (v: string) => void;
  /** country code → chosen region code; a missing country uses its default region */
  regions: Record<string, string>;
  /** an empty region code returns the country to its default region */
  setRegion: (countryCode: string, regionCode: string) => void;
  /** country code → chosen special regime; a missing country uses its general regime */
  regimes: Record<string, string>;
  /** an empty regime id returns the country to its general regime */
  setRegime: (countryCode: string, regimeId: string) => void;
  /** tax years already spent resident in the destination country; "" = not answered */
  yearsResidentStr: string;
  setYearsResidentStr: (v: string) => void;
  /** "yes" | "no" | "" for not answered */
  recentlyResidentStr: string;
  setRecentlyResidentStr: (v: string) => void;
  /** confirm or withdraw one self-declared eligibility condition */
  setDeclared: (checkId: string, value: boolean) => void;
  /** the eligibility answers as the engine consumes them */
  profile: EligibilityProfile;
  /** rank by purchasing power instead of nominal euros */
  adjustPrices: boolean;
  setAdjustPrices: (v: boolean) => void;
  /** chosen dwelling as a URL value, e.g. "capital-2"; "" = housing not counted */
  housingStr: string;
  setHousingStr: (v: string) => void;
  /** current inputs as a query string, e.g. "?income=60000&type=self_employed" */
  search: string;
}

/** a country-code → choice map, where an empty choice drops the country entirely */
function usePerCountryChoice() {
  const [map, setMap] = useState<Record<string, string>>({});
  const set = useCallback((countryCode: string, value: string) => {
    setMap((prev) => {
      const next = { ...prev };
      if (value) next[countryCode] = value;
      else delete next[countryCode];
      return next;
    });
  }, []);
  return { map, set, setMap };
}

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

/** household inputs synced with the shared ?income=…&type=… URL scheme */
export function useHouseholdState(): HouseholdState {
  const [incomeStr, setIncomeStr] = useState("60000");
  const [inputCurrency, setInputCurrency] = useState("EUR");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("employee");
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>("single");
  const [spouseIncomeStr, setSpouseIncomeStr] = useState("0");
  const [children, setChildren] = useState("0");
  const [taxYearStr, setTaxYearStr] = useState("");
  const { map: regions, set: setRegion, setMap: setRegions } = usePerCountryChoice();
  const { map: regimes, set: setRegime, setMap: setRegimes } = usePerCountryChoice();
  const [yearsResidentStr, setYearsResidentStr] = useState("");
  const [recentlyResidentStr, setRecentlyResidentStr] = useState("");
  const [declared, setDeclaredMap] = useState<Record<string, boolean>>({});
  const [adjustPrices, setAdjustPrices] = useState(false);
  const [housingStr, setHousingStr] = useState("");
  const [urlReady, setUrlReady] = useState(false);

  const setDeclared = useCallback((checkId: string, value: boolean) => {
    setDeclaredMap((prev) => {
      const next = { ...prev };
      if (value) next[checkId] = true;
      else delete next[checkId];
      return next;
    });
  }, []);

  const profile: EligibilityProfile = useMemo(
    () => ({
      yearsResident: yearsResidentStr === "" ? undefined : Number(yearsResidentStr),
      recentlyResident: recentlyResidentStr === "" ? undefined : recentlyResidentStr === "yes",
      declared,
    }),
    [yearsResidentStr, recentlyResidentStr, declared],
  );

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const num = (v: string | null) => (v && /^\d+$/.test(v) ? v : null);
    const income = num(q.get("income"));
    if (income) setIncomeStr(income);
    if (q.get("currency") === "PLN") setInputCurrency("PLN");
    if (q.get("type") === "self_employed") setEmploymentType("self_employed");
    if (q.get("marital") === "married") setMaritalStatus("married");
    const spouse = num(q.get("spouse"));
    if (spouse) setSpouseIncomeStr(spouse);
    const kids = num(q.get("children"));
    if (kids && Number(kids) <= 5) setChildren(kids);
    const year = q.get("year");
    if (year && /^\d{4}$/.test(year)) setTaxYearStr(year);
    const parsedRegions = parsePerCountry(q.get("region"), /^([A-Za-z]{2}):([A-Za-z0-9]{1,8})$/);
    for (const c of Object.keys(parsedRegions)) parsedRegions[c] = parsedRegions[c].toUpperCase();
    if (Object.keys(parsedRegions).length > 0) setRegions(parsedRegions);
    const parsedRegimes = parsePerCountry(q.get("regime"), /^([A-Za-z]{2}):([a-z0-9]{1,16})$/);
    if (Object.keys(parsedRegimes).length > 0) setRegimes(parsedRegimes);
    const resident = q.get("resident");
    if (resident && /^\d{1,2}$/.test(resident)) setYearsResidentStr(resident);
    const prior = q.get("prior");
    if (prior === "yes" || prior === "no") setRecentlyResidentStr(prior);
    const declarations = (q.get("declare") ?? "")
      .split(",")
      .filter((id) => /^[a-z0-9-]{1,40}$/.test(id));
    if (declarations.length > 0) {
      setDeclaredMap(Object.fromEntries(declarations.map((id) => [id, true])));
    }
    if (q.get("col") === "1") setAdjustPrices(true);
    const housing = q.get("housing");
    if (housing && parseHousing(housing)) setHousingStr(housing);
    setUrlReady(true);
  }, [setRegions, setRegimes]);

  const search = useMemo(() => {
    const q = new URLSearchParams();
    q.set("income", incomeStr || "0");
    if (inputCurrency !== "EUR") q.set("currency", inputCurrency);
    if (employmentType !== "employee") q.set("type", employmentType);
    if (maritalStatus !== "single") {
      q.set("marital", maritalStatus);
      q.set("spouse", spouseIncomeStr || "0");
    }
    if (children !== "0") q.set("children", children);
    if (taxYearStr) q.set("year", taxYearStr);
    const regionStr = serializePerCountry(regions);
    if (regionStr) q.set("region", regionStr);
    const regimeStr = serializePerCountry(regimes);
    if (regimeStr) q.set("regime", regimeStr);
    if (yearsResidentStr) q.set("resident", yearsResidentStr);
    if (recentlyResidentStr) q.set("prior", recentlyResidentStr);
    const declareStr = Object.keys(declared).sort().join(",");
    if (declareStr) q.set("declare", declareStr);
    if (adjustPrices) q.set("col", "1");
    if (housingStr) q.set("housing", housingStr);
    return `?${q.toString()}`;
  }, [incomeStr, inputCurrency, employmentType, maritalStatus, spouseIncomeStr, children, taxYearStr, regions, regimes, yearsResidentStr, recentlyResidentStr, declared, adjustPrices, housingStr]);

  useEffect(() => {
    if (!urlReady) return;
    window.history.replaceState(null, "", search);
  }, [urlReady, search]);

  return {
    incomeStr,
    setIncomeStr,
    inputCurrency,
    setInputCurrency,
    employmentType,
    setEmploymentType,
    maritalStatus,
    setMaritalStatus,
    spouseIncomeStr,
    setSpouseIncomeStr,
    children,
    setChildren,
    taxYearStr,
    setTaxYearStr,
    regions,
    setRegion,
    regimes,
    setRegime,
    yearsResidentStr,
    setYearsResidentStr,
    recentlyResidentStr,
    setRecentlyResidentStr,
    setDeclared,
    profile,
    adjustPrices,
    setAdjustPrices,
    housingStr,
    setHousingStr,
    search,
  };
}

/** one country's choice among named options, where picking the default clears the URL entry */
function PerCountryChoice({
  id,
  label,
  options,
  value,
  fallbackValue,
  onChange,
}: {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
  fallbackValue: string;
  onChange: (value: string) => void;
}) {
  if (options.length < 2) return null;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={(v) => onChange(v === fallbackValue ? "" : v)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** region picker for one country; renders nothing when the country has no regional variation */
export function RegionSelect({
  countryCode,
  options,
  label,
  state,
}: {
  countryCode: string;
  options: RegionOption[];
  label: string;
  state: HouseholdState;
}) {
  return (
    <PerCountryChoice
      id={`region-${countryCode.toLowerCase()}`}
      label={label}
      options={options.map((o) => ({ value: o.code, label: o.name }))}
      value={selectRegion(options, state.regions[countryCode])?.code ?? ""}
      fallbackValue={selectRegion(options)?.code ?? ""}
      onChange={(v) => state.setRegion(countryCode, v)}
    />
  );
}

/** the picker's stand-in for "no special regime" — Radix rejects an empty option value */
const GENERAL_REGIME = "general";

/** stand-in for an unanswered question, for the same reason */
const UNANSWERED = "unanswered";

/** special-regime picker for one country; renders nothing when the country offers none */
export function RegimeSelect({
  countryCode,
  options,
  state,
}: {
  countryCode: string;
  options: TaxRuleDoc[];
  state: HouseholdState;
}) {
  const chosen = state.regimes[countryCode] ?? "";
  return (
    <PerCountryChoice
      id={`regime-${countryCode.toLowerCase()}`}
      label="Tax regime"
      options={[
        { value: GENERAL_REGIME, label: "General regime" },
        ...options.map((r) => ({ value: r.regime as string, label: r.regimeName })),
      ]}
      value={options.some((r) => r.regime === chosen) ? chosen : GENERAL_REGIME}
      fallbackValue={GENERAL_REGIME}
      onChange={(v) => state.setRegime(countryCode, v)}
    />
  );
}

/** the shared answers every regime's eligibility is judged from */
export function EligibilityQuestions({ state }: { state: HouseholdState }) {
  const {
    yearsResidentStr,
    setYearsResidentStr,
    recentlyResidentStr,
    setRecentlyResidentStr,
  } = state;

  return (
    <>
      <div className="grid gap-2">
        <Label htmlFor="years-resident">Years already tax-resident there</Label>
        <Select
          value={yearsResidentStr || UNANSWERED}
          onValueChange={(v) => setYearsResidentStr(v === UNANSWERED ? "" : v)}
        >
          <SelectTrigger id="years-resident">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNANSWERED}>Not answered</SelectItem>
            <SelectItem value="0">Arriving this year</SelectItem>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((n) => (
              <SelectItem key={n} value={n}>
                {n} {n === "1" ? "year" : "years"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-2">
        <Label>Tax-resident there in the years before the move?</Label>
        <RadioGroup
          value={recentlyResidentStr || UNANSWERED}
          onValueChange={(v) => setRecentlyResidentStr(v === UNANSWERED ? "" : v)}
          className="flex flex-wrap gap-4 pt-1"
        >
          {[
            { value: UNANSWERED, label: "Not answered" },
            { value: "no", label: "No" },
            { value: "yes", label: "Yes" },
          ].map((o) => (
            <div key={o.value} className="flex items-center gap-2">
              <RadioGroupItem value={o.value} id={`prior-${o.value}`} />
              <Label htmlFor={`prior-${o.value}`} className="font-normal">
                {o.label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>
    </>
  );
}

export function HouseholdForm({
  state,
  years,
  region,
  regime,
  eligibility,
}: {
  state: HouseholdState;
  years?: number[];
  region?: { countryCode: string; options: RegionOption[]; label: string };
  regime?: { countryCode: string; options: TaxRuleDoc[] };
  /** show the shared eligibility questions — only where a special regime is offered */
  eligibility?: boolean;
}) {
  const {
    incomeStr,
    setIncomeStr,
    inputCurrency,
    setInputCurrency,
    employmentType,
    setEmploymentType,
    maritalStatus,
    setMaritalStatus,
    spouseIncomeStr,
    setSpouseIncomeStr,
    children,
    setChildren,
    taxYearStr,
    setTaxYearStr,
  } = state;

  return (
    <Card className="mb-8">
      <CardContent className="grid gap-6 pt-2 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="income">Gross annual income</Label>
          <div className="flex gap-2">
            <Input
              id="income"
              inputMode="numeric"
              value={incomeStr}
              onChange={(e) => setIncomeStr(e.target.value.replace(/[^0-9]/g, ""))}
            />
            <Select value={inputCurrency} onValueChange={setInputCurrency}>
              <SelectTrigger className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="PLN">PLN</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-2">
          <Label>Employment type</Label>
          <RadioGroup
            value={employmentType}
            onValueChange={(v) => setEmploymentType(v as EmploymentType)}
            className="flex gap-4 pt-1"
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="employee" id="emp" />
              <Label htmlFor="emp" className="font-normal">Employee</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="self_employed" id="se" />
              <Label htmlFor="se" className="font-normal">Self-employed</Label>
            </div>
          </RadioGroup>
        </div>

        <div className="grid gap-2">
          <Label>Marital status</Label>
          <RadioGroup
            value={maritalStatus}
            onValueChange={(v) => setMaritalStatus(v as MaritalStatus)}
            className="flex gap-4 pt-1"
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="single" id="single" />
              <Label htmlFor="single" className="font-normal">Single</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="married" id="married" />
              <Label htmlFor="married" className="font-normal">Married</Label>
            </div>
          </RadioGroup>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="children">Children</Label>
          <Select value={children} onValueChange={setChildren}>
            <SelectTrigger id="children">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["0", "1", "2", "3", "4", "5"].map((n) => (
                <SelectItem key={n} value={n}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {years && years.length > 1 && (
          <div className="grid gap-2">
            <Label htmlFor="tax-year">Tax year</Label>
            <Select
              value={taxYearStr || String(years[0])}
              onValueChange={(v) => setTaxYearStr(v === String(years[0]) ? "" : v)}
            >
              <SelectTrigger id="tax-year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                    {y === years[0] ? " (current)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {regime && <RegimeSelect {...regime} state={state} />}

        {region && <RegionSelect {...region} state={state} />}

        {eligibility && <EligibilityQuestions state={state} />}

        {maritalStatus === "married" && (
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="spouse">Spouse gross annual income ({inputCurrency})</Label>
            <Input
              id="spouse"
              inputMode="numeric"
              value={spouseIncomeStr}
              onChange={(e) => setSpouseIncomeStr(e.target.value.replace(/[^0-9]/g, ""))}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
