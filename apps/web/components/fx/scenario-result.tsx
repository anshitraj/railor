"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ProviderLogo } from "../app/provider-logo";
import { providerFacts } from "../../lib/provider-facts";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { ArrowRight, Building2, ChevronDown, Download, ShieldCheck, Trophy } from "lucide-react";
import { fmt, type Insights } from "../../lib/fx-insights";
import { backtest, type Snapshot } from "../../lib/market-benchmark";
import type { PricingInput, PricingResult } from "../../lib/pricing-scenario";
import type { ProviderHistory } from "../../lib/provider-history";
import { amountLabel, dateLabel } from "./plot";
import { saveSheet, snapshotRows } from "./market-export";
import c from "./simulator.module.css";

type Props = {
  history: ProviderHistory; market: Snapshot; report: Insights; input: PricingInput; value: PricingResult;
  label: string; isStress: boolean; canExport: boolean; sheet: string; customFunding: boolean;
  onApply: (payout: number) => void; onMargin: () => void; provider:string; id: string; formId: string;
};

export function ScenarioResult({history, market, report, input, value, label, canExport, isStress, sheet, customFunding, onApply, onMargin, provider, id, formId}: Props) {
  const {from,to,amount} = history;
  const reduce=useReducedMotion();
  const {proposed, beforeRank, afterRank, increment, peers, cost, after, cap, affordable} = value;
  const replay = !isStress && backtest(report, market, input.peers, input.current, proposed);
  const money = (n:number) => amountLabel(n)+" "+from;
  const payout = (n:number) => amountLabel(n)+" "+to;
  const full = (n:number) => Number(n.toPrecision(6)).toString();
  const tied = peers.find(q=>Math.round(q.payout*100)===Math.round(proposed*100));
  const leader = peers[0]!;
  const below = after!==null && after < (input.minimum??0)-1e-9;
  const verb = increment>0 ? "more" : "less";
  const change = afterRank===beforeRank ? "Your rank stays at #"+afterRank : "You move from #"+beforeRank+" to #"+afterRank;
  const impact = increment===0 ? "No change" : payout(Math.abs(increment))+" "+verb;
  const title = tied ? "You tie "+tied.name+" for #"+afterRank : afterRank===1 ? "You lead by "+payout(proposed-leader.payout) : change;
  const plan = [...peers.map(p=>({ name:p.name, slug:p.slug, payout:p.payout, own:false })), { name:label, slug:provider, payout:proposed, own:true }]
    .sort((a,b)=>Math.round(b.payout*100)-Math.round(a.payout*100) || Number(b.own)-Number(a.own));
  const index = plan.findIndex(p=>p.own);
  // Always show the leader and the offers closest to the tested price.
  const shown = [...new Set([0,index,index+1,index-1,1,2])].filter(i=>i>=0 && i<plan.length).slice(0,3).sort((a,b)=>a-b);
  const opponent = input.competitor;
  const changed = opponent && peers.find(p=>p.slug===opponent.slug);
  const original = changed && input.peers.find(p=>p.slug===changed.slug);
  const facts=tied ? providerFacts(tied.slug.replace(/^market:/,""),{from,to}):null;
  const limits=facts?.limits?.lines.length?extractTransferLimits(facts.limits.lines,{from,to,amount}):null;
  const restricted=limits?.status==="below_min" || limits?.status==="above_max";
  function exportDecision() {
    saveSheet([
      ["Railor price scenario", market.date,from,to,amount,history.profile,market.rows[0]?.basis??""],
      ["Starting point",label,"Payout",input.current,"Proposed payout",proposed],
      ["Target",input.target.kind,"Value","value" in input.target?input.target.value:null,"Fee",input.ownFee??null,"Customer rate",input.ownRate??null],
      ["FX move (%)",input.fxPct??0,"Payout tracks FX",input.trackFx===false?"No":"Yes","Transfer count change (%)",input.demandPct??0],
      ["Competitor",opponent?.slug??null,"Change",opponent?.kind??null,"Change (%)",opponent?.pct??null],
      ["Original funding rate",input.fundingRate??null,"Source",customFunding?"Entered":"Reference","New funding rate",value.fundingRate],
      ["Rank before",beforeRank,"Rank after",afterRank,"Peer count",peers.length],
      ["Current margin",input.contribution??null,"Minimum",input.minimum??null,"New margin",after],
      ["Current volume",input.volume??null,"Scenario volume",value.projectedVolume,"Extra cost per transfer",cost,"Extra cost at new volume",value.monthlyCost],
      ["Monthly contribution before",value.beforeMonthly,"After",value.afterMonthly,"Change",value.monthlyDelta],
      ["Transfers to preserve contribution",value.breakEvenVolume,"Additional transfers needed",value.extraTransfers],
      ["Payout limit",cap,"Affordable rank",affordable?.rank??null,"Payout at rank",affordable?.payout??null],
      ["Assumptions","Fixed transfer size and other unit costs. Ranks include ties. Volume is an input. No demand prediction."],
      ["Provider","Scenario payout"],...peers.map(p=>[p.name,p.payout]),
      ...(replay ? [
        ["Historical replay","Constant payout ratios, matched dates only","Excluded days",replay.excluded],
        ["Matched days",replay.days,"Led before",replay.ledBefore,"Led after",replay.ledAfter,"Target for 80%",replay.leadPayout],
        ["Date","Reference payout","Leading payout","Previous rank","Test rank"],
        ...replay.audit.map(d=>[d.date,d.reference,d.leader,d.before,d.after])
      ]:[]),
      [],...snapshotRows(history, market)
    ],sheet+"-scenario");
  }

  return <div className={c.result} id={id} tabIndex={-1}>
    <div className={c.resultTop} role="status" aria-atomic="true">
      <div className={c.row}>
        <span>{isStress?"Scenario payout":"Test payout"}</span>
        <b className={c.place} data-best={afterRank===1}><Trophy size={14}/> {tied?"Tied ":""}#{afterRank} of {peers.length+1}</b>
      </div>
      <div className={c.figure}>
        <strong key={proposed}>{amountLabel(proposed)} <small>{to}</small></strong>
        <span data-delta={Math.sign(increment)}>{impact}</span>
      </div>
      <p>From {amountLabel(input.current)} {to} · #{beforeRank} <span aria-hidden>→</span> #{afterRank}</p>
      <span className={c.sr}>{title}</span>
    </div>
    <div className={c.ranking} role="group" aria-label="Selected payout rankings">
      {shown.map((i,position)=>{
        const p=plan[i]!;
        const place=1+plan.findIndex(item=>Math.round(item.payout*100)===Math.round(p.payout*100));
        return <motion.div layout={reduce?false:"position"} initial={reduce?false:{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{delay:reduce?0:position*.035,duration:reduce?0:.22,layout:{type:"spring",stiffness:430,damping:36}}} key={p.slug||"custom-price"} data-own={p.own}>
          <span>#{place}</span>
          {p.slug?<ProviderLogo name={p.name} slug={p.slug} size={27}/>:<Building2 size={19}/>}
          <b>{p.name}{p.own && <em>Test</em>}</b>
          <span>{payout(p.payout)}</span>
        </motion.div>;
      })}
    </div>
    {restricted && <p className={c.error}>{tied?.name} · This transfer is {limits?.status==="below_min"?"below the minimum":"above the maximum"}.</p>}
    {changed && original && <div className={c.rival}><ProviderLogo slug={changed.slug} name={changed.name} size={21}/>
      <b>{changed.name}</b>
      {opponent?.kind==="fee" && changed.fee!==null && original.fee!==null ?
        <span>Fee {money(original.fee)} → {money(changed.fee)}</span> :
        <span>{payout(original.payout)} → {payout(changed.payout)}</span>}
    </div>}
    <div className={c.financial}>
      <div><span>{cost!==null && cost<0?"Saved":"Extra cost"} per transfer</span><b>{cost===null?"Rate needed":money(Math.abs(cost))}</b></div>
      {after!==null ? <div><span>Margin per transfer</span><b data-bad={below}>{money(after)}</b></div>:
        <button className={c.action} onClick={onMargin}>Check my margin <ArrowRight size={15}/></button>}
      {value.monthlyDelta!==null && <div><span>Monthly change</span><b data-bad={value.monthlyDelta<0}>{value.monthlyDelta>0?"+":""}{money(value.monthlyDelta)}</b></div>}
    </div>
    {cost===null && <p>Enter a funding rate under Costs & volume.</p>}
    {(after!==null || value.monthlyCost!==null) && <section className={c.resultsBox}>
      <details className={c.disclosure}><summary>Cost breakdown <ChevronDown size={16}/></summary>
      <dl>
        {value.breakEvenVolume!==null && <div><dt>Volume to keep current margin</dt><dd>{fmt(value.breakEvenVolume)}</dd></div>}
        {value.projectedVolume!==null && <div><dt>Monthly transfers</dt><dd>{fmt(value.projectedVolume)}</dd></div>}
        {value.monthlyCost!==null && <div><dt>{value.monthlyCost<0?"Funding saved":"Extra funding"} at this volume</dt><dd>{money(Math.abs(value.monthlyCost))}</dd></div>}
        {value.beforeMonthly!==null && <div><dt>Current monthly margin</dt><dd>{money(value.beforeMonthly)}</dd></div>}
        {value.afterMonthly!==null && <div><dt>New monthly margin</dt><dd>{money(value.afterMonthly)}</dd></div>}
        {cap!==null && <div><dt>Highest payout at your margin floor</dt><dd>{cap>0?payout(cap):"No positive payout"}</dd></div>}
      </dl></details>
      {below && <p className={c.error}>{after!<0?"This loses money on each transfer.":"This goes below your minimum margin."}</p>}
      {value.extraTransfers!==null && value.extraTransfers>0 && <p>You’d need {fmt(value.extraTransfers)} more transfers each month to keep your current monthly margin.</p>}
      {after!==null && after<=0 && (input.contribution??0)>0 && <p>More transfers alone can’t restore your current margin.</p>}
      {after!==null && !input.volume && value.lift!==null && value.lift>0 && <p>To keep the same monthly margin, volume would need to grow by {fmt(value.lift*100)}%.</p>}
      {affordable && <div className={c.suggestion}><ShieldCheck size={17}/>
        {affordable.payout===proposed ? "Best rank within budget · #"+affordable.rank :
          <button className={c.action} onClick={()=>onApply(affordable.payout)}>Try {payout(affordable.payout)} for #{affordable.rank} within budget <ArrowRight size={14}/></button>}
      </div>}
    </section>}
    {replay && replay.leadPayout!==null && <div className={c.suggestion}>
      <button className={c.action} onClick={()=>onApply(replay.leadPayout!)}>
        Test {payout(replay.leadPayout)} · led or tied on ≥80% of {replay.days} matched days <ArrowRight size={14}/>
      </button>
    </div>}
    {replay && replay.days>0 && <details className={c.disclosure}>
      <summary><span>Past results</span><small>First or tied · {replay.ledAfter}/{replay.days} days</small><ChevronDown size={16}/></summary>
      <div>
        <p>First place went from {replay.ledBefore} to {replay.ledAfter} days. Top three went from {replay.topThreeBefore} to {replay.topThreeAfter}. {replay.excluded} days lacked matching prices or rates.</p>
        <p>We apply both payouts at the same share of each day’s reference rate. This describes the past only.</p>
        <div className={c.audit} tabIndex={0} aria-label="Past rankings"><table>
          <thead><tr><th>Day</th><th>Best payout</th><th>Original</th><th>Test</th></tr></thead>
          <tbody>{[...replay.audit].reverse().map(d=><tr key={d.date}><td>{dateLabel(d.date)}</td><td>{amountLabel(d.leader)}</td><td>#{d.before}</td><td>#{d.after}</td></tr>)}</tbody>
        </table></div>
      </div>
    </details>}
    {!isStress && (!replay || !replay.days) && <small>No comparable history for a replay.</small>}
    <div className={c.foot}>
      <details className={c.hint}>
        <summary>Assumptions & limits</summary>
        <p>{value.fundingRate!==null && <>1 {from} buys {full(value.fundingRate)} {to} · {customFunding?"your rate":"estimated rate"}{isStress?" after FX changes":""}. </>}Other unit costs stay fixed. Ranks use the selected quotes and include ties.</p>
        {tied && (facts?.delivery || limits) && <p>{tied.name} · {[limits?.min&&"Min "+limits.min.formatted,limits?.max&&"Max "+limits.max.formatted+(limits.max.qualifier?" "+limits.max.qualifier:""),facts?.delivery?.label].filter(Boolean).join(" · ")}</p>}
        <p>Calculated in this tab. Exports include your inputs.</p>
      </details>
      {canExport ? <button className={c.action} onClick={exportDecision}><Download size={15}/>Export scenario</button> : <Link className={c.action} href="/app/upgrade">Upgrade to export <ArrowRight size={14}/></Link>}
    </div>
    <a className={c.jump} href={"#"+formId}>Edit assumptions</a>
  </div>;
}
