"use client";

import { useEffect, useRef } from "react";
import { Chart, LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler } from "chart.js";
import styles from "./provider-history.module.css";

Chart.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler);

const lineColor = "#007a5c";

export function formatRate(value: number) {
  const abs = Math.abs(value);
  const digits = abs === 0 || abs >= .05 ? 4 : abs >= .005 ? 5 : abs >= .0005 ? 6 : abs >= .00005 ? 7 : 8;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function formatAxisTick(value: number, span: number, max: number) {
  const digits = span < .1 ? Math.min(10, Math.max(3, 1 - Math.floor(Math.log10(span || 1)))) :
    max < 100 || span < 10 ? 2 : span < 100 ? 1 : 0;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function dateLabel(day: string) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

type LineChart = Chart<"line", (number | null)[], string>;
export function ProviderHistoryPlot({ dates, values, index, onSelect, description }: {
  dates: string[]; values: (number | null)[]; index: number; onSelect: (index: number) => void; description: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const instance = useRef<LineChart | null>(null);
  const cursor = useRef(index);
  useEffect(() => {
    cursor.current = index;
    instance.current?.draw();
  }, [index]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const recorded = values.filter((v): v is number => v != null);
    const max = Math.max(...recorded);
    const min = Math.min(...recorded);
    const span = max - min || Math.max(Math.abs(max) * .002, .00000001);
    const axis = { color: "#746e67", font: { size: 11, family: "Inter, system-ui, sans-serif" } };
    const chart: LineChart = new Chart(el, {
      type: "line",
      data: {
        labels: dates.map(dateLabel),
        datasets: [{
          data: values, borderColor: lineColor, borderWidth: 2.4,
          borderJoinStyle: "round", pointBackgroundColor: lineColor,
          pointBorderColor: "#fff", pointBorderWidth: 1.4,
          pointRadius: values.map((_, k) => dates.length <= 7 || values[k-1] == null || values[k+1] == null ? 3.8 : 0),
          spanGaps: false, cubicInterpolationMode: "monotone", fill: "start",
          backgroundColor: ({ chart }) => {
            const area = chart.chartArea;
            if (!area) return "transparent";
            const gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            gradient.addColorStop(0, "#00a47c36");
            gradient.addColorStop(1, "#00a47c02");
            return gradient;
          },
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, events: [],
        layout: { padding: { top: 9, right: 0, left: 4 } },
        scales: {
          x: { offset: dates.length <= 2, border: { display: false }, grid: { display: false },
            ticks: { ...axis, maxRotation: 0, autoSkip: false, padding: 6,
              callback(value) {
                const last = dates.length - 1;
                const intervals = Math.min(last, Math.max(2, Math.floor((this.chart.width - 90) / 95)));
                if (!last) return this.getLabelForValue(0);
                const nearest = Math.round(Number(value) * intervals / last);
                return Math.round(nearest * last / intervals) === Number(value)
                  ? this.getLabelForValue(Number(value)) : "";
              } } },
          y: { position: "right", suggestedMin: min - span * .08, suggestedMax: max + span * .08,
            border: { display: false, dash: [3, 4] }, grid: { color: "#e1e5e1", drawTicks: false },
            ticks: { ...axis, maxTicksLimit: 5, padding: 8, callback: v => formatAxisTick(Number(v), span, max) } },
        },
      },
      plugins: [{
        id: "selectedDay",
        afterDatasetsDraw(c) {
          const { ctx, chartArea: area, scales } = c;
          const x = scales.x!.getPixelForValue(cursor.current);
          ctx.save();
          const value = values[cursor.current];
          if (cursor.current < dates.length - 1 || value == null) {
            ctx.strokeStyle = "#879b93";
            ctx.setLineDash([3, 4]);
            ctx.beginPath(); ctx.moveTo(x, area.top); ctx.lineTo(x, area.bottom); ctx.stroke();
            ctx.setLineDash([]);
          }
          if (value != null) {
            const y = scales.y!.getPixelForValue(value);
            ctx.beginPath(); ctx.arc(x, y, 10, 0, 2 * Math.PI);
            ctx.fillStyle = "#007a5c20"; ctx.fill();
            ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI);
            ctx.fillStyle = lineColor; ctx.fill();
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
          }
          ctx.restore();
        },
      }],
    });
    instance.current = chart;
    return () => { instance.current = null; chart.destroy(); };
  }, [dates, values]);

  function inspect(event: React.PointerEvent<HTMLCanvasElement>) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const i = instance.current?.scales.x?.getValueForPixel(x);
    if (i != null && i >= 0 && i < dates.length) onSelect(i);
  }

  return <div className={styles.plot}>
    <canvas ref={canvas} role="slider" aria-label="Inspect daily prices" tabIndex={0}
      aria-valuemin={1} aria-valuemax={dates.length} aria-valuenow={index + 1} aria-valuetext={description}
      onKeyDown={e => {
        const next = { Home: 0, End: dates.length - 1, ArrowRight: index + 1, ArrowLeft: index - 1, ArrowUp: index + 1, ArrowDown: index - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        onSelect(Math.max(0, Math.min(dates.length - 1, next)));
      }}
      onPointerMove={inspect}
      onPointerDown={inspect}
    />
  </div>;
}
