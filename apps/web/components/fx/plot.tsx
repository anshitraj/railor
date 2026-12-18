"use client";

import { useEffect, useId, useRef, useState } from "react";
import { type Insights } from "../../lib/fx-insights";
import s from "./fx.module.css";

export type Compare = "mid" | "best" | "none";
export const dateLabel = (iso: string) => new Date(iso + "T00:00Z").toLocaleDateString("en-GB", { day:"numeric", month:"short", timeZone:"UTC" });
export const amountLabel = (n: number) => n.toLocaleString("en-US",{ minimumFractionDigits:2, maximumFractionDigits:2 });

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
export function PayoutPlot({ report, slug, name, compare, currency }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [size,setSize] = useState({ width:640,height:266 });
  const [hover,setHover] = useState<number | null>(null);
  const [pin,setPin] = useState<number | null>(null);
  const gradient = useId().replaceAll(":","");
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  // Remove only the empty edges. A missing date inside the series must break the line.
  const first = report.days.findIndex(d => d.rows.length);
  const last = report.days.reduce((i,d,j) => d.rows.length ? j : i,first);
  const days = report.days.slice(first,last+1);
  const own = days.map(d => d.rows.find(q => q.slug === slug)?.payout);
  const comparison = days.map(d => compare === "best" ? d.rows[0]?.payout : compare === "mid" ? d.reference ?? undefined : undefined);
  const values = [...own,...comparison].filter((v): v is number => v !== undefined);
  const high = Math.max(...values), low = Math.min(...values);
  const pad = Math.max((high-low)*0.12, high===low ? high*0.005 : 0, .01);
  const min = low-pad, max = high+pad;
  const {width,height} = size;
  const decimals = Math.min(6, Math.max(2, Math.ceil(-Math.log10((max-min)/4))));
  const axisPrice = (n:number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const currencyWidth = Math.max(62, axisPrice(max).length*7+14);
  const right = width-currencyWidth-9, bottom = height-30;
  const x = (i:number) => days.length===1 ? right/2 : 6+(right-12)*i/(days.length-1);
  const y = (v:number) => 10+(max-v)/(max-min)*(bottom-15);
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
  const label = compare === "best" ? "Highest payout" : "Mid-market";
  const marker = current ?? ref;
  function renderLine(vals:(number|undefined)[], fill:boolean) {
    return segments(vals).map(points => {
      const start = points[0]!, end = points[points.length-1]!;
      const shape = points.map((p,i) => (i ? "L" : "M")+x(p.index)+" "+y(p.value)).join(" ");
      const line = fill ? "var(--plot)" : "var(--benchmark)";
      if (points.length === 1) return <circle key={start.index} cx={x(start.index)} cy={y(start.value)} r="3.5" fill={line}/>;
      return <g key={start.index}>
        {fill && <path d={shape+" L"+x(end.index)+" "+bottom+" H"+x(start.index)+" Z"} fill={"url(#"+gradient+")"}/>}
        <path d={shape} fill="none" stroke={line} strokeWidth={fill ? 2.4 : 1.8} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={fill ? undefined : "5 5"}/>
      </g>;
    });
  }
  return <div className={s.plot} ref={root} role="slider" tabIndex={0} aria-label={"Daily payout for "+name+" in "+currency}
    aria-valuemin={1} aria-valuemax={days.length} aria-valuenow={active+1}
    aria-valuetext={selected.date + ", " + (current === undefined ? "no quote" : amountLabel(current)+" "+currency) + (ref === undefined ? "" : ", "+label+" "+amountLabel(ref))}
    onPointerMove={e => { if(e.pointerType !== "touch") setHover(indexAt(e.clientX-e.currentTarget.getBoundingClientRect().left)); }}
    onPointerLeave={() => setHover(null)}
    onClick={e => { const index=indexAt(e.clientX-e.currentTarget.getBoundingClientRect().left); setPin(pin===index ? null : index); }}
    onBlur={() => {setPin(null);setHover(null);}}
    onKeyDown={e => {
      if (e.key==="Escape") {setPin(null);setHover(null);return;}
      const next = ({ ArrowLeft:active-1,ArrowDown:active-1,ArrowRight:active+1,ArrowUp:active+1,Home:0,End:days.length-1 } as Record<string,number>)[e.key];
      if (typeof next === "number") { e.preventDefault();setPin(Math.max(0,Math.min(days.length-1,next))); }
    }}>
    <svg width="100%" height="100%" aria-hidden="true">
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="var(--plot)" stopOpacity=".19"/><stop offset="100%" stopColor="var(--plot)" stopOpacity=".01"/>
      </linearGradient></defs>
      {Array.from({length:5},(_,i)=>{
        const value = min+(max-min)*i/4;
        return <g key={i}>
          <line x1={0} y1={y(value)} x2={right} y2={y(value)} stroke="var(--grid)"/>
          {(marker === undefined || Math.abs(y(marker)-y(value))>18) && <text x={width-4} y={y(value)+4} textAnchor="end">{axisPrice(value)}</text>}
        </g>;
      })}
      {ticks.map((i,n)=>{
        return <g key={i}>
          <line x1={x(i)} x2={x(i)} y1="8" y2={bottom} stroke="var(--grid)"/>
          <text x={x(i)} y={height-6} textAnchor={days.length===1 ? "middle" : n===ticks.length-1 ? "end" : n===0 ? "start" : "middle"}>{dateLabel(days[i]!.date)}</text>
        </g>;
      })}
      {renderLine(comparison,false)}{renderLine(own,true)}
      {cursor !== null && <line x1={x(active)} x2={x(active)} y1="7" y2={bottom} stroke="var(--muted)" strokeDasharray="3 4"/>}
      {marker !== undefined && <g>
        <line x1={cursor === null ? x(active) : 0} y1={y(marker)} x2={right+5} y2={y(marker)} stroke="var(--plot)" strokeDasharray="3 4" opacity=".65"/>
        <rect x={right+7} y={y(marker)-11} width={currencyWidth} height={22} rx="5" fill={current === undefined ? "var(--benchmark)" : "var(--hot)"}/>
        <text x={width-2-currencyWidth/2} y={y(marker)+4} className={s.priceLabel} textAnchor="middle">{amountLabel(marker)}</text>
      </g>}
      {ref !== undefined && cursor !== null && <circle cx={x(active)} cy={y(ref)} r="4" fill="var(--benchmark)" stroke="var(--paper)" strokeWidth="2"/>}
      {current !== undefined && <g>
        <circle cx={x(active)} cy={y(current)} r="9" fill="var(--plot)" opacity=".15"/>
        <circle cx={x(active)} cy={y(current)} r="5" fill="var(--plot)" stroke="var(--paper)" strokeWidth="2"/>
      </g>}
    </svg>
    {cursor !== null && <div className={s.tooltip} style={{ left:Math.max(0,Math.min(width-210,x(active)+225<width ? x(active)+13 : x(active)-218)),
      top:width<470 && marker!==undefined && y(marker)<height/2 ? height-131 : 5 }}>
      <small>{selected.date} · {currency}</small>
      <div><span>{name}</span><b>{current === undefined ? "No quote" : amountLabel(current)}</b></div>
      {compare !== "none" && <div><span>{label}</span><b>{ref === undefined ? "—" : amountLabel(ref)}</b></div>}
      {current !== undefined && ref !== undefined && <div><span>Difference</span><b>{amountLabel(current-ref)}</b></div>}
    </div>}
  </div>;
}
