"use client";

import { useEffect, useRef, useState } from "react";
import { type Insights } from "../../lib/fx-insights";
import s from "./fx.module.css";
import h from "./history.module.css";

export type Compare = "mid" | "best" | "none";
const money = new Intl.NumberFormat("en-US",{ minimumFractionDigits:2, maximumFractionDigits:2 });
const short = new Intl.NumberFormat("en-US",{ notation:"compact", maximumFractionDigits:2 });
export const dateLabel = (iso: string) => new Date(iso + "T00:00Z").toLocaleDateString("en-GB", { day:"numeric", month:"short", timeZone:"UTC" });
export const amountLabel = (n: number) => money.format(n);

type Dot = { index: number; value: number };
function segments(values: (number | undefined)[]) {
  const lines: Dot[][] = [];
  values.forEach((value,index) => {
    if (value === undefined) return;
    if (values[index-1] === undefined) lines.push([]);
    lines[lines.length-1]!.push({ index,value });
  });
  return lines;
}

type Props = { report: Insights; slug: string; name: string; compare: Compare; currency: string };
const comparisonLabel = (compare: Compare) => compare === "best" ? "Highest payout" : "Mid-market";
function benchmark(day: Insights["days"][number], compare: Compare) {
  if (compare === "best") return day.rows[0]?.payout;
  if (compare === "mid" && day.reference && Number.isFinite(day.reference) && day.reference > 0) return day.reference;
}
const difference = (value:number) => (value > 0 ? "+" : "") + amountLabel(value);

/** Full dates, exact amounts and missing entries are also readable without chart interaction. */
export function PayoutValues({ report, slug, name, compare, currency }: Props) {
  return <div className={h.daily} tabIndex={0} role="region" aria-label={"Daily values for "+name+" in "+currency}>
    <table>
      <thead><tr><th>Date (UTC)</th><th>{name} · {currency}</th>
        {compare!=="none" && <><th>{comparisonLabel(compare)}</th><th>Difference</th></>}
      </tr></thead>
      <tbody>{[...report.days].reverse().map(day=>{
        const payout = day.rows.find(q=>q.slug===slug)?.payout;
        const base = benchmark(day,compare);
        return <tr key={day.date}>
          <th scope="row">{day.date}</th>
          <td>{payout === undefined ? "No quote" : amountLabel(payout)}</td>
          {compare!=="none" && <>
            <td>{base === undefined ? "—" : amountLabel(base)}</td>
            <td>{payout === undefined || base === undefined ? "—" : difference(payout-base)}</td>
          </>}
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

export function PayoutPlot({ report, slug, name, compare, currency }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [size,setSize] = useState({ width:640,height:266 });
  const [hover,setHover] = useState<number | null>(null);
  const [pin,setPin] = useState<number | null>(null);
  const drag = useRef<{ start:number; moved:boolean } | null>(null);
  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [report.covered]);
  // Remove only the empty edges. A missing date inside the series must break the line.
  const first = report.days.findIndex(d => d.rows.length);
  if (first < 0) return <p className={s.note}>No recorded payouts in this period.</p>;
  const last = report.days.reduce((i,d,j) => d.rows.length ? j : i,first);
  const days = report.days.slice(first,last+1);
  const own = days.map(d => d.rows.find(q => q.slug === slug)?.payout);
  const comparison = days.map(d => benchmark(d,compare));
  const values = [...own,...comparison].filter((v): v is number => v !== undefined);
  if (!values.length) return <p className={s.note}>No recorded payouts in this period.</p>;
  const high = Math.max(...values), low = Math.min(...values);
  const pad = Math.max((high-low)*0.12, high===low ? high*0.005 : 0, .01);
  const min = Math.max(0,low-pad), max = high+pad;
  const {width,height} = size;
  // Never collapse a narrow range to the same abbreviated label on every tick.
  const compact = amountLabel(max).length*7 + 14 > width*0.42
    && short.format(max) !== short.format(max - (max - min)/4);
  const axisPrice = (n:number) => compact ? short.format(n) : amountLabel(n);
  const currencyWidth = Math.max(58, axisPrice(max).length*7+14);
  const right = Math.max(36,width-currencyWidth-9), bottom = height-30;
  const x = (i:number) => days.length===1 ? right/2 : 6+(right-12)*i/(days.length-1);
  const y = (v:number) => 12+(max-v)/(max-min)*(bottom-17);
  // Keep the outside labels flush with the plot and leave room for their full width.
  const ticks = [days.length-1];
  const spacing = Math.max(1, Math.ceil(76 * (days.length-1) / Math.max(1,right-12)));
  for (let i=days.length-1-spacing; i>0; i-=spacing) {
    if (x(i)-x(0)>=76) ticks.unshift(i);
  }
  if (days.length>1 && right>106) ticks.unshift(0);
  const indexAt = (px:number) => Math.max(0,Math.min(days.length-1,Math.round((px-6)/(right-12)*(days.length-1))));
  const pointer = pin ?? hover;
  const cursor = pointer === null ? null : Math.min(pointer,days.length-1);
  const newest = own.reduce<number>((prev,n,i)=> n !== undefined ? i : prev,0);
  const active = cursor ?? newest;
  const current = own[active];
  const ref = comparison[active];
  const selected = days[active]!;
  const label = comparisonLabel(compare);
  const marker = current ?? ref;
  function renderLine(vals:(number|undefined)[], primary:boolean) {
    const sparse = vals.filter(v=>v!==undefined).length<=5;
    return segments(vals).map(points => {
      const start = points[0]!;
      const shape = points.map((p,i) => (i ? "L" : "M")+x(p.index)+" "+y(p.value)).join(" ");
      const line = primary ? "var(--plot)" : "var(--benchmark)";
      if (points.length === 1) return <circle key={start.index} cx={x(start.index)} cy={y(start.value)} r="3.5" fill={line}/>;
      return <g key={start.index}>
        <path d={shape} fill="none" stroke={line} strokeWidth={primary ? 2.6 : 1.8} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={primary ? undefined : "5 5"}/>
        {sparse && points.map(p=><circle key={p.index} cx={x(p.index)} cy={y(p.value)} r="3" fill={line}/>)}
      </g>;
    });
  }
  const ticksY = width < 480 ? 4 : 5;
  return <div className={s.plot+" "+h.plot} ref={root} role="slider" tabIndex={0} aria-label={"Daily payout for "+name+" in "+currency}
    aria-valuemin={1} aria-valuemax={days.length} aria-valuenow={active+1}
    aria-valuetext={selected.date + ", " + (current === undefined ? "no quote" : amountLabel(current)+" "+currency) +
      (compare==="none" ? "" : ", "+label+" "+(ref===undefined?"unavailable":amountLabel(ref))) +
      (ref!==undefined && current!==undefined ? ", difference "+difference(current-ref) : "")}
    onPointerDown={e=>{drag.current={start:e.clientX,moved:false};}}
    onPointerCancel={()=>{drag.current=null;setHover(null);}}
    onPointerMove={e => {
      const i = indexAt(e.clientX-e.currentTarget.getBoundingClientRect().left);
      if (e.buttons===1 && drag.current && Math.abs(e.clientX-drag.current.start)>4) {
        drag.current.moved=true;
        setPin(i);
      } else if (e.pointerType!=="touch") setHover(i);
    }}
    onPointerLeave={() => setHover(null)}
    onClick={e => {
      if (drag.current?.moved) { drag.current=null; return; }
      const index=indexAt(e.clientX-e.currentTarget.getBoundingClientRect().left);
      setPin(pin===index ? null : index);
    }}
    onBlur={() => {setPin(null);setHover(null);}}
    onKeyDown={e => {
      if (e.key==="Escape") {setPin(null);setHover(null);return;}
      const next = ({ ArrowLeft:active-1,ArrowDown:active-1,ArrowRight:active+1,ArrowUp:active+1,Home:0,End:days.length-1,PageUp:active+7,PageDown:active-7 } as Record<string,number>)[e.key];
      if (typeof next === "number") { e.preventDefault();setPin(Math.max(0,Math.min(days.length-1,next))); }
    }}>
    <svg width="100%" height="100%" aria-hidden="true">
      {Array.from({length:ticksY},(_,i)=>{
        const value = min+(max-min)*i/(ticksY-1);
        return <g key={i}>
          <line x1={0} y1={y(value)} x2={right} y2={y(value)} stroke="var(--grid)"/>
          {(marker === undefined || Math.abs(y(marker)-y(value))>18) && <text x={width-4} y={y(value)+4} textAnchor="end">{axisPrice(value)}</text>}
        </g>;
      })}
      {ticks.map((i,n)=>{
        return <g key={i}>
          <text x={x(i)} y={height-6} textAnchor={days.length===1 ? "middle" : n===ticks.length-1 ? "end" : n===0 ? "start" : "middle"}>{dateLabel(days[i]!.date)}</text>
        </g>;
      })}
      <g className={h.lines}>{renderLine(comparison,false)}{renderLine(own,true)}</g>
      {cursor !== null && <line x1={x(active)} x2={x(active)} y1="7" y2={bottom} stroke="var(--muted)" strokeDasharray="3 4"/>}
      {marker !== undefined && <g>
        <line x1={cursor === null ? x(active) : 0} y1={y(marker)} x2={right+5} y2={y(marker)} stroke={current===undefined?"var(--benchmark)":"var(--plot)"} strokeDasharray="3 4" opacity=".65"/>
        <rect x={right+7} y={y(marker)-11} width={currencyWidth} height={22} rx="5" fill={current === undefined ? "var(--benchmark)" : "var(--hot)"}/>
        <text x={width-2-currencyWidth/2} y={y(marker)+4} className={s.priceLabel} textAnchor="middle">{axisPrice(marker)}</text>
      </g>}
      {ref !== undefined && cursor !== null && <circle cx={x(active)} cy={y(ref)} r="4" fill="var(--benchmark)" stroke="var(--paper)" strokeWidth="2"/>}
      {current !== undefined && <g>
        <circle cx={x(active)} cy={y(current)} r="9" fill="var(--plot)" opacity=".15"/>
        <circle cx={x(active)} cy={y(current)} r="5" fill="var(--plot)" stroke="var(--paper)" strokeWidth="2"/>
      </g>}
    </svg>
    {cursor !== null && <div className={s.tooltip+" "+h.tip} style={{ left:Math.max(0,Math.min(width-210,x(active)+225<width ? x(active)+13 : x(active)-218)),
      top:width<470 && marker!==undefined && y(marker)<height/2 ? height-131 : 5 }}>
      <small>{selected.date} · {currency}</small>
      <div><span>{name}</span><b>{current === undefined ? "No quote" : amountLabel(current)}</b></div>
      {compare !== "none" && <div><span>{label}</span><b>{ref === undefined ? "—" : amountLabel(ref)}</b></div>}
      {current !== undefined && ref !== undefined && <div><span>Difference</span><b>{difference(current-ref)}</b></div>}
    </div>}
  </div>;
}
