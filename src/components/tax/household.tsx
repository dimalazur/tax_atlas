"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { HOUSING_CHOICES } from "@/lib/tax/cost";
import { selectRegion } from "@/lib/tax/engine";
import { DEFAULT_SNAPSHOT, parseSnapshot, snapshotToQuery } from "@/lib/tax/snapshot";
import type { ComparisonView, HouseholdSnapshot } from "@/lib/tax/snapshot";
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
  /** which side of the same comparison is being asked for */
  view: ComparisonView;
  setView: (v: ComparisonView) => void;
  /** the net the gross-for-net view solves for, in the input currency */
  targetNetStr: string;
  setTargetNetStr: (v: string) => void;
  /** current inputs as one value, the shape the tax layer and the URL both take */
  snapshot: HouseholdSnapshot;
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
  const [view, setView] = useState<ComparisonView>(DEFAULT_SNAPSHOT.view);
  const [targetNetStr, setTargetNetStr] = useState(DEFAULT_SNAPSHOT.targetNet);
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
    const s = parseSnapshot(window.location.search);
    setIncomeStr(s.income);
    setInputCurrency(s.currency);
    setEmploymentType(s.employmentType);
    setMaritalStatus(s.maritalStatus);
    setSpouseIncomeStr(s.spouseIncome);
    setChildren(s.children);
    setTaxYearStr(s.taxYear);
    setRegions(s.regions);
    setRegimes(s.regimes);
    setYearsResidentStr(s.yearsResident);
    setRecentlyResidentStr(s.recentlyResident);
    setDeclaredMap(Object.fromEntries(s.declared.map((id) => [id, true])));
    setAdjustPrices(s.adjustPrices);
    setHousingStr(s.housing);
    setView(s.view);
    setTargetNetStr(s.targetNet);
    setUrlReady(true);
  }, [setRegions, setRegimes]);

  /** the form's whole state as one value: what the URL carries and what the tax layer computes from */
  const snapshot: HouseholdSnapshot = useMemo(
    () => ({
      income: incomeStr,
      currency: inputCurrency,
      employmentType,
      maritalStatus,
      spouseIncome: spouseIncomeStr,
      children,
      taxYear: taxYearStr,
      regions,
      regimes,
      yearsResident: yearsResidentStr,
      recentlyResident: recentlyResidentStr as HouseholdSnapshot["recentlyResident"],
      declared: Object.keys(declared),
      adjustPrices,
      housing: housingStr,
      view,
      targetNet: targetNetStr,
    }),
    [incomeStr, inputCurrency, employmentType, maritalStatus, spouseIncomeStr, children, taxYearStr, regions, regimes, yearsResidentStr, recentlyResidentStr, declared, adjustPrices, housingStr, view, targetNetStr],
  );

  const search = useMemo(() => snapshotToQuery(snapshot), [snapshot]);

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
    view,
    setView,
    targetNetStr,
    setTargetNetStr,
    snapshot,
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

/** an annual amount as the month it is usually thought in */
const perMonth = (annual: string, currency: string) =>
  new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format((Number(annual) || 0) / 12);

/** an amount of money and the currency it is entered in, the form's one money control */
function MoneyField({
  id,
  label,
  value,
  onChange,
  currency,
  currencies,
  onCurrencyChange,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  currency: string;
  currencies?: string[];
  onCurrencyChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
        />
        <Select value={currency} onValueChange={onCurrencyChange}>
          <SelectTrigger className="w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(currencies ?? ["EUR"]).map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * The three sides of the same comparison, and — story by story the point of the
 * switch — what the one in force is answering, named on screen so that no one
 * reads a payer's cost as a worker's take-home.
 */
export function ViewSwitch({ state }: { state: HouseholdState }) {
  const { view, setView, employmentType, maritalStatus, spouseIncomeStr } = state;
  const payer = employmentType === "employee" ? "an employer" : "a client";
  const twoEarners = maritalStatus === "married" && Number(spouseIncomeStr) > 0;
  const options: { value: ComparisonView; label: string; says: string }[] = [
    {
      value: "net",
      label: "What the worker keeps",
      says: `Ranked by what this household takes home. You enter the gross ${
        employmentType === "employee" ? "salary" : "invoice total"
      }.`,
    },
    {
      value: "cost",
      label: `What ${payer} spends`,
      says:
        employmentType === "employee"
          ? "Ranked by what an employer parts with altogether for this gross — cheapest hire first. You enter the gross, and the employer's own contributions are added to it."
          : "A client owes nothing on top of an invoice, so the same invoice costs the same everywhere: these are ordered by what you keep of it, not by what the client spends.",
    },
    {
      value: "gross",
      label: "The gross a net costs",
      says: `Ranked by the gross needed to reach the take-home you want — the country where it costs least first. You enter the net, and each country also states what the same net would cost ${
        employmentType === "employee" ? "as a contractor" : "as an employee"
      }.`,
    },
  ];

  return (
    <div className="mb-4 grid gap-2 text-sm">
      <RadioGroup
        value={view}
        onValueChange={(v) => setView(v as ComparisonView)}
        className="flex flex-wrap gap-x-5 gap-y-2"
      >
        {options.map((o) => (
          <div key={o.value} className="flex items-center gap-2">
            <RadioGroupItem value={o.value} id={`view-${o.value}`} />
            <Label htmlFor={`view-${o.value}`} className="font-normal">
              {o.label}
            </Label>
          </div>
        ))}
      </RadioGroup>
      <p className="text-xs text-muted-foreground">
        {options.find((o) => o.value === view)?.says}
        {/* the engine costs a household, not a hire: with two earners, two employers pay */}
        {view === "cost" && twoEarners && (
          <>
            {" "}
            Both incomes are counted, so this is what both {payer === "an employer" ? "employers" : "clients"} spend together.
          </>
        )}
      </p>
    </div>
  );
}

/**
 * What a net figure is compared on: nominal euro, purchasing power, or what is
 * left once the rent is paid. Both the ranking and the pair view sort on the
 * figure these produce, so they are set in one place and read the same way on
 * either page.
 */
export function AdjustmentControls({
  state,
  /** how the page uses the figure: the ranking sorts on it, the pair view differences it */
  lead = "Ranked by",
}: {
  state: HouseholdState;
  lead?: string;
}) {
  const { adjustPrices, setAdjustPrices, housingStr, setHousingStr } = state;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-emerald-600"
          checked={adjustPrices}
          onChange={(e) => setAdjustPrices(e.target.checked)}
        />
        <span>Adjust for local prices (purchasing power)</span>
      </label>
      <label className="flex items-center gap-2">
        <span>Subtract rent for</span>
        <select
          aria-label="Subtract rent for"
          className="rounded-md border bg-background px-2 py-1 text-sm"
          value={housingStr}
          onChange={(e) => setHousingStr(e.target.value)}
        >
          <option value="">no housing</option>
          {HOUSING_CHOICES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      {(adjustPrices || housingStr) && (
        <span className="w-full text-xs text-muted-foreground">
          {lead} {comparedFigure(state)}.
          {adjustPrices && housingStr && (
            <> The price index already includes housing, so the two adjustments overlap.</>
          )}
        </span>
      )}
    </div>
  );
}

/** what the figure being compared actually is, in the one wording both pages use */
export function comparedFigure({ adjustPrices, housingStr }: HouseholdState): string {
  const base = housingStr ? "net income after rent" : "net income";
  return adjustPrices ? `${base} restated in EU-average prices` : base;
}

export function HouseholdForm({
  state,
  years,
  currencies,
  region,
  regime,
  eligibility,
  incomeField = "gross",
}: {
  state: HouseholdState;
  years?: number[];
  /** currencies an income may be entered in; defaults to the euro alone */
  currencies?: string[];
  region?: { countryCode: string; options: RegionOption[]; label: string };
  regime?: { countryCode: string; options: TaxRuleDoc[] };
  /** show the shared eligibility questions — only where a special regime is offered */
  eligibility?: boolean;
  /**
   * Which figure the visitor is being asked for. Only the gross-for-net view
   * asks for a net, and only the comparison page offers that view — everywhere
   * else the money in this form is a gross.
   */
  incomeField?: "gross" | "target";
}) {
  const {
    incomeStr,
    setIncomeStr,
    inputCurrency,
    setInputCurrency,
    targetNetStr,
    setTargetNetStr,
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
        {incomeField === "target" ? (
          <MoneyField
            id="target-net"
            label="Net income you want"
            value={targetNetStr}
            onChange={setTargetNetStr}
            currency={inputCurrency}
            currencies={currencies}
            onCurrencyChange={setInputCurrency}
            hint={`${perMonth(targetNetStr, inputCurrency)} a month, take-home`}
          />
        ) : (
          <MoneyField
            id="income"
            label="Gross annual income"
            value={incomeStr}
            onChange={setIncomeStr}
            currency={inputCurrency}
            currencies={currencies}
            onCurrencyChange={setInputCurrency}
          />
        )}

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
