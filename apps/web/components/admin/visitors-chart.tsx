"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { VisitDay, VisitHour } from "../../lib/visits";

const RANGES = ["24H", "7D", "30D"] as const;
export type Range = (typeof RANGES)[number];
export interface Point { key: string; label: string; tick: string; visitors: number; views: number }

const number = (n: number) => n.toLocaleString("en-US");
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;

/** Oldest first: hour by hour for 24H and 7D, day by day for 30D. `tick` is the time-axis label, if any. */
export function pointsFor(range: Range, days: VisitDay[], hours: VisitHour[]): Point[] {
  if (range === "30D") {
    const ordered = [...days].reverse();
    return ordered.map((d, i) => ({ key: d.day, label: shortDay(d.day), tick: (ordered.length - 1 - i) % 7 === 0 ? shortDay(d.day) : "", visitors: d.visitors, views: d.views }));
  }
  return hours.slice(range === "24H" ? -24 : -168).map((h) => {
    const day = shortDay(h.hour.slice(0, 10));
    const at = Number(h.hour.slice(11));
    const labelled = range === "7D" ? at === 0 : at % 4 === 0;
    return { key: h.hour, label: `${day}, ${clock(at)}`, tick: labelled ? (at === 0 ? day : clock(at)) : "", visitors: h.visitors, views: h.views };
  });
}

/** Round steps for the value scale, with a little room above the highest point. */
export function ticksFor(peak: number): number[] {
  const need = Math.max(peak, 1) * 1.08;
  const raw = need / 5;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((times) => times * power).find((s) => s >= raw && Number.isInteger(s)) ?? 1);
  return Array.from({ length: Math.ceil(need / step) + 1 }, (_, i) => i * step);
}

/** Labels near either end open inwards, so they stay on the card. */
const shift = (x: number) => (x < 8 ? "0" : x > 92 ? "-100%" : "-50%");

const TAG = "tabular absolute whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold text-white";

/** A market-style line of visitors over time, with a crosshair: point anywhere to read that hour or day. */
export function VisitorsChart({ days, hours, initialRange = "24H" }: { days: VisitDay[]; hours: VisitHour[]; initialRange?: Range }) {
  const [range, setRange] = useState<Range>(initialRange);
  const [hover, setHover] = useState<number | null>(null);
  const fill = `visitors${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const points = pointsFor(range, days, hours);
  const last = points.length - 1;
  if (last < 1) return null;

  const ticks = ticksFor(Math.max(...points.map((p) => p.visitors)));
  const top = ticks.at(-1)!;
  const x = (i: number) => (i / last) * 100;
  const y = (value: number) => 100 - (value / top) * 100;
  const at = points.map((p, i) => `${x(i).toFixed(2)} ${y(p.visitors).toFixed(2)}`);
  const active = Math.min(hover ?? last, last);
  const point = points[active]!;
  const latest = points[last]!.visitors;
  const unit = range === "30D" ? "day" : "hour";
  const labelled = points.map((p, i) => ({ ...p, i })).filter((p) => p.tick);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setHover(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * last));
  };
  const step = (event: KeyboardEvent) => {
    const by = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!by) return;
    event.preventDefault();
    setHover(Math.min(last, Math.max(0, active + by)));
  };

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p aria-live="polite" className="flex flex-col gap-1">
          <span className="tabular text-[28px] font-semibold leading-none">
            {number(point.visitors)} <span className="text-[13px] font-normal text-[var(--color-muted)]">{`visitors that ${unit}`}</span>
          </span>
          <span className="tabular text-[12px] text-[var(--color-muted)]">
            {`${point.label}${active === last ? " · so far" : ""} · ${number(point.views)} pages`}
          </span>
        </p>
        <div role="group" aria-label="Time range" className="flex gap-1 rounded-lg border border-[var(--color-line)] p-1">
          {RANGES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={range === option}
              onClick={() => { setRange(option); setHover(null); }}
              className={`rounded-md px-3 py-1 text-[12px] font-semibold ${range === option ? "bg-[var(--color-ink)] text-white" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"}`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <div className="pb-7 pr-12 pt-2">
        <div
          role="group"
          aria-label={`Visitors per ${unit}. Use the left and right arrow keys to read each one.`}
          tabIndex={0}
          onKeyDown={step}
          onBlur={() => setHover(null)}
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={() => setHover(null)}
          className="relative h-64 cursor-crosshair touch-pan-y"
        >
          {ticks.map((tick) => (
            <div key={tick} aria-hidden className="absolute inset-x-0 border-t border-[var(--color-line)]" style={{ top: `${y(tick)}%` }}>
              {/* Left out where the latest-value tag sits over it. */}
              {Math.abs(y(tick) - y(latest)) > 6 ? <span className="tabular absolute left-full top-0 ml-2 -translate-y-1/2 text-[11px] text-[var(--color-faint)]">{number(tick)}</span> : null}
            </div>
          ))}
          {labelled.map((p, n) => (
            <span
              key={p.key}
              aria-hidden
              className={`absolute top-full mt-2 whitespace-nowrap text-[11px] text-[var(--color-faint)] ${n % 2 && range !== "30D" ? "hidden sm:block" : ""}`}
              style={{ left: `${x(p.i)}%`, transform: `translateX(${shift(x(p.i))})` }}
            >
              {p.tick}
            </span>
          ))}

          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <defs>
              <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--color-orange-deep)", stopOpacity: 0.28 }} />
                <stop offset="1" style={{ stopColor: "var(--color-orange-deep)", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <path d={`M${at.join(" L")} L100 100 L0 100 Z`} fill={`url(#${fill})`} />
            <path d={`M${at.slice(0, -1).join(" L")}`} fill="none" stroke="var(--color-orange-deep)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {/* The newest hour or day is still counting, so its stretch is dashed. */}
            <path d={`M${at[last - 1]} L${at[last]}`} fill="none" stroke="var(--color-orange-deep)" strokeWidth={2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          </svg>

          <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--color-orange-deep)] opacity-60" style={{ top: `${y(latest)}%` }} />
          <span aria-hidden className={`${TAG} left-full ml-1 -translate-y-1/2 bg-[var(--color-orange-deep)]`} style={{ top: `${y(latest)}%` }}>
            {number(latest)}
          </span>

          {hover !== null ? (
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute inset-y-0 border-l border-dashed border-[var(--color-faint)]" style={{ left: `${x(active)}%` }} />
              <div className="absolute inset-x-0 border-t border-dashed border-[var(--color-faint)]" style={{ top: `${y(point.visitors)}%` }} />
              <span className={`${TAG} left-full ml-1 -translate-y-1/2 bg-[var(--color-ink)]`} style={{ top: `${y(point.visitors)}%` }}>{number(point.visitors)}</span>
              <span className={`${TAG} top-full mt-1 bg-[var(--color-ink)]`} style={{ left: `${x(active)}%`, transform: `translateX(${shift(x(active))})` }}>{point.label}</span>
            </div>
          ) : null}
          <span
            aria-hidden
            className="pointer-events-none absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--color-orange-deep)] ring-2 ring-[var(--color-surface)]"
            style={{ left: `${x(active)}%`, top: `${y(point.visitors)}%` }}
          />
        </div>
      </div>
    </figure>
  );
}
