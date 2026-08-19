"use client";

import { useMemo, useRef, useState } from "react";
import {
  CHART_HEIGHT,
  CHART_PAD as PAD,
  CHART_ROOT_CLASS,
  CHART_THEME_CSS,
  CHART_WIDTH as W,
  seriesVar,
} from "./chartTheme";

/** the caption a chart with a marked current income can pass as `restCaption` */
export const NEAREST_INCOME = "— nearest your income";

export interface MiniSeries {
  key: string;
  label: string;
  colorSlot: number;
  dashed?: boolean;
  /** rendered before the label in the legend, decoratively (a flag, say) */
  badge?: string;
  points: { x: number; y: number }[];
}

interface Props {
  series: MiniSeries[];
  formatX: (x: number) => string;
  formatY: (y: number) => string;
  /** fixed y-axis max; defaults to the data max */
  yMax?: number;
  currentX?: number;
  /** vertical annotations on the plot — where two lines cross, say */
  markers?: { x: number; label: string }[];
  ariaLabel: string;
  /** plot height in viewBox units */
  height?: number;
  /** x values to label; defaults to five evenly spaced samples */
  xTicks?: number[];
  /** heading above the readout; defaults to the x-axis format */
  formatReadoutX?: (x: number) => string;
  /** what the readout is showing while nobody is hovering; omitted, it says nothing */
  restCaption?: string;
  /** readout columns on a wide viewport */
  readoutColumns?: 2 | 3;
}

export function MiniLineChart({
  series,
  formatX,
  formatY,
  yMax,
  currentX,
  markers,
  ariaLabel,
  height: H = CHART_HEIGHT,
  xTicks,
  formatReadoutX = formatX,
  restCaption,
  readoutColumns = 2,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const xs = series[0]?.points.map((p) => p.x) ?? [];
  const xMin = xs[0] ?? 0;
  const xMax = xs[xs.length - 1] ?? 1;

  const dataYMax = useMemo(
    () => yMax ?? Math.max(...series.flatMap((s) => s.points.map((p) => p.y)), 1e-9),
    [series, yMax],
  );

  const x = (v: number) =>
    PAD.left + ((v - xMin) / (xMax - xMin || 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - (v / dataYMax) * (H - PAD.top - PAD.bottom);

  const yTicks = useMemo(() => {
    const stepRaw = dataYMax / 4;
    const mag = 10 ** Math.floor(Math.log10(stepRaw));
    const step = Math.ceil(stepRaw / mag) * mag;
    const ticks: number[] = [];
    for (let v = 0; v <= dataYMax + 1e-9; v += step) ticks.push(v);
    return ticks;
  }, [dataYMax]);

  const spacedXTicks = useMemo(() => {
    if (xs.length === 0) return [];
    const count = 5;
    const ticks: number[] = [];
    for (let i = 0; i < count; i++) {
      ticks.push(xs[Math.round((i * (xs.length - 1)) / (count - 1))]);
    }
    return [...new Set(ticks)];
  }, [xs]);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || xs.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const frac = (px - PAD.left) / (W - PAD.left - PAD.right);
    const idx = Math.round(frac * (xs.length - 1));
    setHoverIdx(idx >= 0 && idx < xs.length ? idx : null);
  };

  const restIdx = (() => {
    if (xs.length === 0) return 0;
    if (currentX === undefined) return xs.length - 1;
    let best = 0;
    for (let i = 1; i < xs.length; i++) {
      if (Math.abs(xs[i] - currentX) < Math.abs(xs[best] - currentX)) best = i;
    }
    return best;
  })();
  const readoutIdx = hoverIdx ?? restIdx;

  const readout =
    xs.length > 0 && series.length > 0
      ? {
          x: xs[readoutIdx],
          values: series
            .map((s) => ({ s, y: s.points[readoutIdx]?.y ?? 0 }))
            .sort((a, b) => b.y - a.y),
        }
      : null;
  const hover = hoverIdx !== null ? readout : null;
  const currentAt =
    currentX !== undefined && currentX >= xMin && currentX <= xMax ? currentX : null;

  return (
    <div className={CHART_ROOT_CLASS}>
      <style>{CHART_THEME_CSS}</style>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label={ariaLabel}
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
              {formatY(t)}
            </text>
          </g>
        ))}
        {(xs.length === 0 ? [] : (xTicks ?? spacedXTicks)).map((t) => (
          <text
            key={t}
            x={x(t)}
            y={H - PAD.bottom + 16}
            textAnchor="middle"
            className="fill-muted-foreground"
            fontSize={10}
          >
            {formatX(t)}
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

        {currentAt !== null && <Rule at={x(currentAt)} height={H} dash="3 3" />}

        {(markers ?? [])
          .filter((m) => m.x >= xMin && m.x <= xMax)
          .map((m) => {
            const atRight = x(m.x) > W * 0.7;
            return (
              <g key={m.x}>
                <Rule at={x(m.x)} height={H} dash="1 3" />
                <text
                  x={x(m.x) + (atRight ? -5 : 5)}
                  y={PAD.top + 9}
                  textAnchor={atRight ? "end" : "start"}
                  className="fill-muted-foreground"
                  fontSize={10}
                >
                  {m.label}
                </text>
              </g>
            );
          })}

        {series.map((s) => (
          <path
            key={s.key}
            d={s.points
              .map((p, i) => `${i === 0 ? "M" : "L"}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`)
              .join("")}
            fill="none"
            stroke={seriesVar(s.colorSlot)}
            strokeWidth={2}
            strokeDasharray={s.dashed ? "5 4" : undefined}
            strokeLinejoin="round"
          />
        ))}

        {hover && <Rule at={x(hover.x)} height={H} />}
        {readout?.values.map(({ s, y: vy }) => (
          <circle
            key={s.key}
            cx={x(readout.x)}
            cy={y(vy)}
            r={4}
            fill={seriesVar(s.colorSlot)}
            stroke="var(--background)"
            strokeWidth={2}
          />
        ))}
      </svg>

      {readout && (
        <div className="mt-2 rounded-md border bg-card px-3 py-2 text-xs">
          <div className="mb-1 font-medium">
            {formatReadoutX(readout.x)}
            {hoverIdx === null && restCaption && currentX !== undefined && (
              <span className="ml-1.5 font-normal text-muted-foreground">{restCaption}</span>
            )}
          </div>
          <div
            className={`grid gap-x-6 gap-y-0.5 ${
              readoutColumns === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"
            }`}
          >
            {readout.values.map(({ s, y: vy }) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: seriesVar(s.colorSlot) }}
                />
                <span className="text-muted-foreground">{s.label}</span>
                <span className="ml-auto tabular-nums">{formatY(vy)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: seriesVar(s.colorSlot) }}
            />
            {s.badge && <span aria-hidden>{s.badge}</span>}
            <span className="text-muted-foreground">{s.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** a vertical line down the plot: the hovered point, the visitor's income, a crossing */
function Rule({ at, height, dash }: { at: number; height: number; dash?: string }) {
  return (
    <line
      x1={at}
      x2={at}
      y1={PAD.top}
      y2={height - PAD.bottom}
      stroke="var(--viz-axis)"
      strokeWidth={1}
      strokeDasharray={dash}
    />
  );
}
