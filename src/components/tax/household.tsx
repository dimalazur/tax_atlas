"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { EmploymentType, MaritalStatus, RegionOption } from "@/lib/tax/types";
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
  /** current inputs as a query string, e.g. "?income=60000&type=self_employed" */
  search: string;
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
  const [regions, setRegions] = useState<Record<string, string>>({});
  const [urlReady, setUrlReady] = useState(false);

  const setRegion = useCallback((countryCode: string, regionCode: string) => {
    setRegions((prev) => {
      const next = { ...prev };
      if (regionCode) next[countryCode] = regionCode;
      else delete next[countryCode];
      return next;
    });
  }, []);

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
    const parsedRegions: Record<string, string> = {};
    for (const pair of (q.get("region") ?? "").split(",")) {
      const m = /^([A-Za-z]{2}):([A-Za-z0-9]{1,8})$/.exec(pair);
      if (m) parsedRegions[m[1].toUpperCase()] = m[2].toUpperCase();
    }
    if (Object.keys(parsedRegions).length > 0) setRegions(parsedRegions);
    setUrlReady(true);
  }, []);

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
    const regionStr = Object.keys(regions)
      .sort()
      .map((c) => `${c}:${regions[c]}`)
      .join(",");
    if (regionStr) q.set("region", regionStr);
    return `?${q.toString()}`;
  }, [incomeStr, inputCurrency, employmentType, maritalStatus, spouseIncomeStr, children, taxYearStr, regions]);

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
    search,
  };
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
  if (options.length < 2) return null;
  const fallback = options.find((o) => o.default) ?? options[0];
  const chosen = state.regions[countryCode];
  const value = options.some((o) => o.code === chosen) ? chosen : fallback.code;
  const id = `region-${countryCode.toLowerCase()}`;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value}
        onValueChange={(v) => state.setRegion(countryCode, v === fallback.code ? "" : v)}
      >
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.code} value={o.code}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function HouseholdForm({
  state,
  years,
  region,
}: {
  state: HouseholdState;
  years?: number[];
  region?: { countryCode: string; options: RegionOption[]; label: string };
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

        {region && <RegionSelect {...region} state={state} />}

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
