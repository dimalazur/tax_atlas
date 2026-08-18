"use client";

import { useMemo } from "react";
import {
  buildSweepSeries,
  type SweepCountry,
  type SweepHousehold,
} from "@/lib/tax/sweep";
import type { ExchangeRateDoc, TaxRuleDoc } from "@/lib/tax/types";
import { MiniLineChart, NEAREST_INCOME, type MiniSeries } from "./MiniLineChart";
import { SERIES_SLOTS } from "./chartTheme";

const HEIGHT = 340;
const X_TICKS = [10000, 50000, 100000, 150000, 200000];

interface Props {
  countries: SweepCountry[];
  rules: TaxRuleDoc[];
  rates: ExchangeRateDoc[];
  household: SweepHousehold;
  currentIncomeEUR: number;
}

const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`);
const euro = (n: number) => `€${k(n)}`;

export function SweepChart({ countries, rules, rates, household, currentIncomeEUR }: Props) {
  const series: MiniSeries[] = useMemo(
    () =>
      buildSweepSeries(countries, rules, rates, household).map((s) => ({
        key: s.country.code,
        label: s.country.name,
        badge: s.country.flag,
        colorSlot: s.index % SERIES_SLOTS,
        points: s.points,
      })),
    [countries, rules, rates, household],
  );

  return (
    <MiniLineChart
      series={series}
      formatX={euro}
      formatY={euro}
      xTicks={X_TICKS}
      height={HEIGHT}
      currentX={currentIncomeEUR}
      formatReadoutX={(x) => `Gross ${euro(x)}`}
      restCaption={NEAREST_INCOME}
      readoutColumns={3}
      ariaLabel="Net income by gross salary for each country"
    />
  );
}
