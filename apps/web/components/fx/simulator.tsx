"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Download, Info, LockKeyhole } from "lucide-react";
import type { ProviderHistory } from "../../lib/provider-history";
import { fmt, type Insights } from "../../lib/fx-insights";
import { backtest, median, positionLimits, scenario, type Snapshot } from "../../lib/market-benchmark";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { amountLabel, dateLabel } from "./plot";
import { saveSheet, snapshotRows } from "./market-export";
import s from "./fx.module.css";
import m from "./market.module.css";

type Props = {
  history: ProviderHistory; market: Snapshot; report: Insights; focus: string; canExport: boolean; sheet: string;
};

function RankHistory({ audit, dates }: {
  audit: NonNullable<ReturnType<typeof backtest>>["audit"]; dates: string[];
}) {
  const [active,setActive] = useState<string>();
  const values=new Map(audit.map(d=>[d.date,d]));
  const date=active && dates.includes(active) ? active : audit.at(-1)!.date;
  const entry=values.get(date);
  return <div className={m.rankHistory}>
    <div className={s.between}><h3>How often would you lead?</h3><small>{audit.length} matched days</small></div>
    <div className={m.heatmap}>
      {dates.map(d=>{
        const day=values.get(d);
        const label=day ? "Current rank "+day.before+", proposed rank "+day.after : "No matched quotes";
        return <div key={d} className={m.heatDay} data-active={date===d}
          onPointerEnter={()=>setActive(d)} onPointerDown={()=>setActive(d)} title={d+" · "+label}>
          {(["before","after"] as const).map(k=><i key={k}
            data-rank={!day?"missing":day[k]===1?"first":day[k]<=3?"top":"other"}/>)}
        </div>;
      })}
    </div>
    <div className={s.between}><small>{dateLabel(dates[0]!)}</small><small>{dateLabel(dates.at(-1)!)}</small></div>
    <label className={m.scrub}>{dateLabel(date)}
      <input type="range" min={0} max={dates.length-1} value={dates.indexOf(date)} aria-label="Review replay date"
        aria-valuetext={date+(entry?" · Current rank "+entry.before+" · Proposed rank "+entry.after:" · No match")}
        onChange={e=>setActive(dates[Number(e.target.value)])}/>
      <b>{entry ? "Current #"+entry.before+" → Proposed #"+entry.after : "No match"}</b>
    </label>
    <small>Current above, proposed below. Green marks first place, blue marks second or third. Stripes show missing data.</small>
  </div>;
}

function number(value: string, decimals: number, allowZero = false) {
  if (!/^\d+(?:\.\d*)?$/.test(value) || (value.split(".")[1]?.length ?? 0) > decimals) return undefined;
  const n = Number(value);
  return n <= 1e12 && (allowZero ? n>=0 : n>0) ? n : undefined;
}

export function Simulator({ history, market, report, focus, canExport, sheet }: Props) {
  const { from, to } = history;
  const [provider,setProvider] = useState(market.rows.length>2 ? focus : "");
  const [own,setOwn] = useState("");
  const [target,setTarget] = useState("first");
  const [custom,setCustom] = useState("");
  const [volume,setVolume] = useState("");
  const [margin,setMargin] = useState("");
  const [rate,setRate] = useState("");
  const [floor,setFloor] = useState("");
  if (market.rows.length<2) return <section className={s.panel}><h2>Two peers required</h2><p>Browse routes with competing prices to model a change.</p></section>;
  const reference = market.reference && market.reference > 0 ? market.reference/history.amount : null;
  const peers = market.rows.filter(q=>q.slug!==provider);
  const selected = market.rows.find(q=>q.slug===provider);
  const current = selected?.payout ?? number(own,2);
  const middle = median(peers.map(p=>p.payout))!;
  const proposed = target==="first" ? peers[0]!.payout : target==="third" ? peers[2]?.payout
    : target==="median" ? Math.ceil(middle*100-1e-7)/100 : number(custom,2);
  const fundingRate = rate ? number(rate,10) : reference ?? undefined;
  const contribution = number(margin,4,true);
  const count = number(volume,0);
  const minimum = number(floor,4,true);
  const invalid = (rate && !fundingRate) || (margin && contribution===undefined) || (volume && !count) ||
    (floor && minimum===undefined) || (!provider && own && !current) || (target==="custom" && custom && !proposed);
  const result = current && proposed && !invalid ? scenario(current,proposed,peers,{ fundingRate,contribution,volume:count }) : null;
  const replay = result && current && proposed ? backtest(report,market,peers,current,proposed) : null;
  const limits = current && !invalid ? positionLimits(current,peers,{fundingRate,contribution},minimum) : null;
  const cap = limits?.cap ?? null;
  const affordable = limits?.affordable;
  const hold = limits?.hold;
  function model(value:number) { setCustom(value.toFixed(2)); setTarget("custom"); }
  const blocked = result?.after!=null && result.after<(minimum??0)-1e-9;
  const targetPeer = target === "first" ? peers[0] : target === "third" ? peers[2] : undefined;
  const peerFacts = targetPeer ? providerFacts(targetPeer.slug, { from, to }) : null;
  const peerLimits = peerFacts?.limits?.lines.length
    ? extractTransferLimits(peerFacts.limits.lines, { from, to, amount: history.amount })
    : null;
  const peerLimitParts: string[] = [];
  if (peerLimits?.min) peerLimitParts.push("Min " + peerLimits.min.formatted);
  if (peerLimits?.max) peerLimitParts.push("Max " + peerLimits.max.formatted + (peerLimits.max.qualifier ? " " + peerLimits.max.qualifier : ""));
  const countLabel = count ? fmt(count)+" transfers" : "Enter monthly transfers";
  const money = (n:number|null)=>n===null ? "—" : amountLabel(n)+" "+from;

  function exportDecision() {
    if (!result || !current || !proposed) return;
    const evidence=snapshotRows(history,market);
    saveSheet([
      ["Railor price scenario",market.date,from,to,history.amount,history.profile,market.rows[0]!.basis],
      ["Baseline",selected?.name??"Own quote","Current payout",current,"Proposed payout",proposed],
      ["Rank now",result.beforeRank,"Rank after",result.afterRank,"Peer count",peers.length],
      ["Funding rate",fundingRate??null,rate?"Entered":"Daily reference","Current contribution",contribution??null,"Minimum",minimum??null],
      ["Transfers per month",count??null,"Extra funding per transfer",result.cost,"Extra funding per month",result.monthlyCost],
      ["Contribution after",result.after,"Additional transfers to break even",result.extraTransfers,"Maximum payout at floor",cap],
      ["Best affordable rank",affordable?.rank??null,"Payout at that rank",affordable?.payout??null,"Hold current rank including ties",hold??null],
      ["Earlier matched days",replay?.days??null,"Days first before",replay?.ledBefore??null,"Days first after",replay?.ledAfter??null],
      ["Excluded earlier dates",replay?.excluded??null,"Payout for 80% of matched dates",replay?.leadPayout??null],
      ["Assumes fixed non-FX costs and ticket size. Replay holds payout ratios constant. Includes ties. No demand prediction."],
      ["Evidence includes the selected provider when used as a baseline. Its quote is excluded from peers."],
      ...evidence,
      ["Replay UTC date","Reference payout","Leading peer payout","Baseline rank","Proposed rank"],
      ...(replay?.audit.map(d=>[d.date,d.reference,d.leader,d.before,d.after])??[]),
    ],sheet+"-scenario");
  }

  return <section className={m.lab}>
    <div className={m.form}>
      <h2>Test a price</h2>
      <label>Starting point<select value={provider} onChange={e=>{setProvider(e.target.value);setTarget("first"); setMargin(""); setCustom("");}}>
        <option value="">Enter my own payout</option>
        {market.rows.length>=3 && market.rows.map(q=><option value={q.slug} key={q.slug}>{q.name} · {fmt(q.payout)} {to}</option>)}
      </select></label>
      {!provider && <label>Current payout · {to}<input inputMode="decimal" value={own} onChange={e=>setOwn(e.target.value)} placeholder="Recipient gets" autoComplete="off"/></label>}
      <label>Target<select aria-label="Target" value={target} onChange={e=>setTarget(e.target.value)}>
        <option value="first">Match first · {peers[0]!.name}</option>
        {peers.length>=3 && <option value="third">Match third · {peers[2]!.name}</option>}
        <option value="median">Match median</option>
        <option value="custom">Enter a new payout</option>
      </select></label>
      {target==="custom" && <label>New payout · {to}<input inputMode="decimal" value={custom} onChange={e=>setCustom(e.target.value)} autoComplete="off"/></label>}
      <div className={m.fields}>
        <label>Monthly transfers<input inputMode="numeric" placeholder="Count at this amount" value={volume} onChange={e=>setVolume(e.target.value)}/></label>
        <label>Funding rate · {to}/{from}<input inputMode="decimal" placeholder={reference ? String(Number(reference.toPrecision(7))) : "Enter rate"} value={rate} onChange={e=>setRate(e.target.value)}/></label>
        <label>Margin per transfer · {from}<input inputMode="decimal" placeholder="Per transfer" value={margin} onChange={e=>setMargin(e.target.value)}/></label>
        <label>Minimum margin · {from}<input inputMode="decimal" placeholder="Optional floor" value={floor} onChange={e=>setFloor(e.target.value)}/></label>
      </div>
      {invalid && <p role="alert">Use positive values, whole transfers and up to two decimals for payouts. Margins can be zero.</p>}
      <details className={m.method}>
        <summary><Info size={14}/> How to estimate your margin</summary>
        <p>Use the amount left from one {fmt(history.amount)} {from} transfer after buying the payout currency and paying variable costs. Enter your actual {to} per {from} to replace the daily reference rate.</p>
      </details>
      {replay && replay.days>1 && <RankHistory audit={replay.audit} dates={report.days.filter(d=>d.date<market.date).map(d=>d.date)}/>}
      <small><LockKeyhole size={13}/> Calculated in this tab. Inputs are included in your scenario export.</small>
    </div>
    <div className={m.outcome} aria-live="polite">
      <div className={s.between}><h2>Price impact</h2><small>{peers.length} peers · {market.date}</small></div>
      {!result || !current || !proposed ? <p>{invalid?"Check your inputs to see the impact.":"Enter your payout to see where you rank and what the target costs."}</p> :
       <>
        <div className={m.reprice}>
          <span>Current · #{result.beforeRank} · {to}<b>{amountLabel(current)}</b></span><ArrowRight size={20}/>
          <span>Proposed · #{result.afterRank} · {to}<b>{amountLabel(proposed)}</b></span>
        </div>
        <p>{result.increment===0?"Payout is unchanged." : amountLabel(Math.abs(result.increment))+" "+to+(result.increment>0?" more":" less")+" to the recipient per transfer."}</p>
        {targetPeer && (peerLimitParts.length > 0 || peerFacts?.delivery?.label) && (
          <small>
            Target ({targetPeer.name}):{" "}
            {peerLimitParts.length > 0 ? <><b>{peerLimitParts.join(" · ")}</b>{peerLimits?.status === "below_min" ? " (ticket below min)" : peerLimits?.status === "above_max" ? " (ticket above max)" : ""}</> : null}
            {peerLimitParts.length > 0 && peerFacts?.delivery?.label ? " · " : null}
            {peerFacts?.delivery?.label ? <>Delivery: <b>{peerFacts.delivery.label}</b></> : null}
          </small>
        )}
        <dl>
          <div><dt>{result.increment<0?"Lower cost":"Extra cost"} per transfer</dt><dd>{money(result.cost===null?null:Math.abs(result.cost))}</dd></div>
          <div><dt>{result.increment<0?"Lower monthly cost":"Extra monthly cost"}<small>{countLabel}</small></dt><dd>{money(result.monthlyCost===null?null:Math.abs(result.monthlyCost))}</dd></div>
          <div><dt>New margin per transfer</dt><dd data-tone={blocked?"up":""}>{money(result.after)}</dd></div>
          {cap!==null && <div><dt>Max payout at minimum margin</dt><dd>{cap>0?amountLabel(cap)+" "+to:"No positive payout"}</dd></div>}
          <div><dt>Extra transfers to break even</dt><dd>{result.cost===null || result.after===null ? "—" :
            result.after<=0 && result.cost>0 ? "No break-even" :
            result.lift===null ? "No extra volume" : "+"+fmt(result.lift*100)+"%"+(result.extraTransfers!==null?" · "+fmt(result.extraTransfers)+" extra":"")}</dd></div>
        </dl>
        {blocked && <p role="alert">This price would leave less than your minimum margin.</p>}
        {affordable && <div className={m.strategy}>
          <b>Best rank within your margin limit · #{affordable.rank}</b>
          <span>{affordable.payout===current ? "Your current payout already reaches this rank." :
            amountLabel(affordable.payout)+" "+to+" per transfer, including ties."}</span>
          {affordable.payout!==proposed && <button className={s.textLink} onClick={()=>model(affordable.payout)}>Test this payout <ArrowRight size={14}/></button>}
        </div>}
        {hold!=null && hold<current && hold!==proposed && (cap===null || hold<=cap) && <button className={s.textLink} onClick={()=>model(hold)}>
          Test a tie at #{result.beforeRank} for {amountLabel(hold)} {to} <ArrowRight size={14}/>
        </button>}
        {replay && replay.days>0 ? <div className={m.replay}>
          <b>Historical replay · {replay.days} earlier {replay.days===1?"day":"days"}</b>
          <span>First place including ties <strong>{replay.ledBefore} → {replay.ledAfter} of {replay.days}</strong></span>
          {peers.length>=3 && <span>Top three <strong>{replay.topThreeBefore} → {replay.topThreeAfter} of {replay.days}</strong></span>}
          {replay.leadPayout!==null && <>
            <div className={m.testPrice}>To lead on at least 80% of matched days, the equivalent payout was <b>{amountLabel(replay.leadPayout)} {to}</b>.</div>
            {cap!==null && replay.leadPayout>cap ? <b>Above your margin limit</b> :
              replay.leadPayout!==proposed && <button className={s.textLink} onClick={()=>model(replay.leadPayout!)}>Test this historical target <ArrowRight size={14}/></button>}
          </>}
          <small>Fixed payout ratios against each day’s reference. {replay.excluded} earlier dates excluded for missing peers or rates.</small>
        </div> : <small>No earlier dates with a reference rate and every selected peer for replay.</small>}
        <small>{rate?"Your funding rate":reference?"Using the daily mid-market rate as a funding estimate":"Enter a funding rate for source-currency costs"}. Other costs stay fixed. Break-even assumes the same transfer size and mix. Ranks include ties.</small>
        {canExport ? <button className={s.chip} onClick={exportDecision}><Download size={15}/>Export scenario</button> :
          <Link className={s.textLink} href="/app/upgrade">Upgrade to export scenario →</Link>}
       </>}
    </div>
  </section>;
}
