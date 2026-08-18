"use client";

import { useMemo, useRef, useState } from "react";
import { calculate, selectRule } from "@/lib/tax/engine";
import { rateFor } from "@/lib/tax/currency";
import type {
  EmploymentType,
  ExchangeRateDoc,
  HouseholdInput,
  MaritalStatus,
  TaxRuleDoc,
} from "@/lib/tax/types";

const SERIES_LIGHT = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300"];
const SERIES_DARK = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300"];

const GROSS_MIN = 10000;
const GROSS_MAX = 200000;
const STEP = 5000;

const W = 720;
const H = 340;
const PAD = { top: 16, right: 16, bottom: 34, left: 56 };

interface CountryRef {
  code: string;
  name: string;
  currency: string;
  flag: string;
}

interface Props {
  countries: CountryRef[];
  rules: TaxRuleDoc[];
  employmentType: EmploymentType;
  maritalStatus: MaritalStatus;
  spouseGrossEUR: number;
  children: number;
  rates: ExchangeRateDoc[];
  currentIncomeEUR: number;
  taxYear?: number;
  /** country code → chosen region code */
  regions?: Record<string, string>;
  /** country code → chosen special regime */
  regimes?: Record<string, string>;
}

interface Series {
  country: CountryRef;
  color: number; // slot index
  points: { gross: number; net: number }[];
}

export function SweepChart({
  countries,
  rules,
  employmentType,
  maritalStatus,
  spouseGrossEUR,
  children,
  rates,
  currentIncomeEUR,
  taxYear,
  regions,
  regimes,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const grossValues = useMemo(() => {
    const xs: number[] = [];
    for (let g = GROSS_MIN; g <= GROSS_MAX; g += STEP) xs.push(g);
    return xs;
  }, []);

  const series: Series[] = useMemo(() => {
    const out: Series[] = [];
    countries.forEach((country, i) => {
      const rule =
        selectRule(rules, country.code, employmentType, taxYear, regimes?.[country.code]) ??
        selectRule(rules, country.code, employmentType, taxYear);
      if (!rule) return;
      const localFactor = rateFor(rates, country.currency);
      const points = grossValues.map((gross) => {
        const input: HouseholdInput = {
          grossAnnual: gross * localFactor,
          spouseGrossAnnual: spouseGrossEUR * localFactor,
          maritalStatus,
          children,
          employmentType,
          region: regions?.[country.code],
        };
        return { gross, net: calculate(rule, input).netAnnual / localFactor };
      });
      out.push({ country, color: i % 6, points });
    });
    return out;
  }, [countries, rules, employmentType, maritalStatus, spouseGrossEUR, children, rates, grossValues, taxYear, regions, regimes]);

  const yMax = useMemo(
    () => Math.max(...series.flatMap((s) => s.points.map((p) => p.net)), 1),
    [series],
  );

  const x = (gross: number) =>
    PAD.left + ((gross - GROSS_MIN) / (GROSS_MAX - GROSS_MIN)) * (W - PAD.left - PAD.right);
  const y = (net: number) => H - PAD.bottom - (net / yMax) * (H - PAD.top - PAD.bottom);

  const yTicks = useMemo(() => {
    const stepRaw = yMax / 4;
    const mag = 10 ** Math.floor(Math.log10(stepRaw));
    const step = Math.ceil(stepRaw / mag) * mag;
    const ticks: number[] = [];
    for (let v = 0; v <= yMax; v += step) ticks.push(v);
    return ticks;
  }, [yMax]);

  const xTicks = [10000, 50000, 100000, 150000, 200000];

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const gross = GROSS_MIN + ((px - PAD.left) / (W - PAD.left - PAD.right)) * (GROSS_MAX - GROSS_MIN);
    const idx = Math.round((gross - GROSS_MIN) / STEP);
    setHoverIdx(idx >= 0 && idx < grossValues.length ? idx : null);
  };

  const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`);

  const restIdx = Math.min(
    grossValues.length - 1,
    Math.max(0, Math.round((currentIncomeEUR - GROSS_MIN) / STEP)),
  );
  const readoutIdx = hoverIdx ?? restIdx;

  const readout =
    series.length > 0 && grossValues[readoutIdx] !== undefined
      ? {
          gross: grossValues[readoutIdx],
          values: series
            .map((s) => ({ s, net: s.points[readoutIdx].net }))
            .sort((a, b) => b.net - a.net),
        }
      : null;
  const hover = hoverIdx !== null ? readout : null;

  return (
    <div className="viz-root">
      <style>{`
        .viz-root {
          --viz-grid: rgba(120, 120, 110, 0.18);
          --viz-axis: rgba(120, 120, 110, 0.45);
          ${SERIES_LIGHT.map((c, i) => `--series-${i}: ${c};`).join("\n          ")}
        }
        @media (prefers-color-scheme: dark) {
          .viz-root {
            ${SERIES_DARK.map((c, i) => `--series-${i}: ${c};`).join("\n            ")}
          }
        }
      `}</style>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Net income by gross salary for each country"
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--viz-grid)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(t) + 3}
              textAnchor="end"
              className="fill-muted-foreground"
              fontSize={10}
            >
              €{k(t)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text
            key={t}
            x={x(t)}
            y={H - PAD.bottom + 16}
            textAnchor="middle"
            className="fill-muted-foreground"
            fontSize={10}
          >
            €{k(t)}
          </text>
        ))}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={H - PAD.bottom}
          y2={H - PAD.bottom}
          stroke="var(--viz-axis)"
          strokeWidth={1}
        />

        {currentIncomeEUR >= GROSS_MIN && currentIncomeEUR <= GROSS_MAX && (
          <line
            x1={x(currentIncomeEUR)}
            x2={x(currentIncomeEUR)}
            y1={PAD.top}
            y2={H - PAD.bottom}
            stroke="var(--viz-axis)"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        )}

        {series.map((s) => (
          <path
            key={s.country.code}
            d={s.points
              .map((p, i) => `${i === 0 ? "M" : "L"}${x(p.gross).toFixed(1)},${y(p.net).toFixed(1)}`)
              .join("")}
            fill="none"
            stroke={`var(--series-${s.color})`}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}

        {hover && (
          <line
            x1={x(hover.gross)}
            x2={x(hover.gross)}
            y1={PAD.top}
            y2={H - PAD.bottom}
            stroke="var(--viz-axis)"
            strokeWidth={1}
          />
        )}
        {readout?.values.map(({ s, net }) => (
          <circle
            key={s.country.code}
            cx={x(readout.gross)}
            cy={y(net)}
            r={4}
            fill={`var(--series-${s.color})`}
            stroke="var(--background)"
            strokeWidth={2}
          />
        ))}
      </svg>

      {readout && (
        <div className="mt-2 rounded-md border bg-card px-3 py-2 text-xs">
          <div className="mb-1 font-medium">
            Gross €{k(readout.gross)}
            {hoverIdx === null &&
              currentIncomeEUR >= GROSS_MIN &&
              currentIncomeEUR <= GROSS_MAX && (
                <span className="ml-1.5 font-normal text-muted-foreground">
                  — nearest your income
                </span>
              )}
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 sm:grid-cols-3">
            {readout.values.map(({ s, net }) => (
              <div key={s.country.code} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: `var(--series-${s.color})` }}
                />
                <span className="text-muted-foreground">{s.country.name}</span>
                <span className="ml-auto tabular-nums">€{k(net)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {series.map((s) => (
          <span key={s.country.code} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: `var(--series-${s.color})` }}
            />
            <span aria-hidden>{s.country.flag}</span>
            <span className="text-muted-foreground">{s.country.name}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
