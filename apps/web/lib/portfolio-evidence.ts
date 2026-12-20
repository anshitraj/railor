import { cadence, HOUR, legacyPlan, planned, ticketId, type Ticket } from "./collection-plan";
import type { Observation, Rail, WindowRecord } from "./intraday";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { quoteBlocker } from "./quote-evidence";

export type Terms = Ticket & {
  payIn: Exclude<Rail, "Unknown">;
  payOut: Exclude<Rail, "Unknown">;
  exclude: string;
};

const closeTo = (stamp:string, target:number) => {
  const diff = Date.parse(stamp) - target;
  return diff >= -15*60_000 && diff <= 60_000;
};

function matches(t:Terms, record:WindowRecord) {
  const p = record.payload;
  const stamp = Date.parse(p.capturedAt);
  const slot = Date.parse(record.slot);
  const plan = planned(t);
  // A quote from an earlier cadence cannot establish repeatability under the new one.
  const recorded = p.schedule===undefined ? legacyPlan(t) : p.schedule;
  return !!plan && recorded?.every===plan.every && recorded.offset===plan.offset &&
    (slot/HOUR)%plan.every===plan.offset &&
    p.version === 1 && p.direction === "send" && ticketId(t) === ticketId(p.ticket) &&
    p.origin === CURRENCY_HOME_COUNTRY[t.from] && p.destination === CURRENCY_HOME_COUNTRY[t.to] &&
    stamp >= slot && stamp < slot + HOUR;
}

// An unmarked offer is not a guarantee that a customer qualifies. Never infer
// a promotion or a recurring price from a negative observed cost.
function assess(t:Terms, win:WindowRecord, at:number) {
  const {rows, reference, capturedAt} = win.payload;
  const observed = Date.parse(capturedAt);
  const candidates = rows.filter(q=>q.payIn===t.payIn && q.payOut===t.payOut && q.slug!==t.exclude);
  // Keep one valid quote for inspection even when it cannot support a ranking.
  // quoteBlocker excludes ambiguous products before the minimum count is tested.
  const group = candidates.filter(q=>q.offer==="unmarked" && !q.reason);
  const excluded = new Set<string>();
  if (candidates.some(q=>q.offer!=="unmarked")) excluded.add("Promotional terms");
  if (candidates.some(q=>q.reason)) excluded.add("Incomplete quote");
  if (!reference || !reference.source || !Number.isFinite(reference.rate) || reference.rate<=0 ||
    !closeTo(reference.observedAt,observed)) {
    return {peers:[],excluded:["Missing or stale reference"]};
  }
  const peers = group.filter(q=>{
    const skip = (why:string) => { excluded.add(why); return false; };
    const issue=quoteBlocker(win,q,at);
    return issue?skip(issue):true;
  }).sort((a,b)=>b.payout-a.payout);
  if (peers.length<2) excluded.add("Need two distinct providers on the same terms");
  return {peers,excluded:[...excluded]};
}

const product = (q:Observation) => JSON.stringify([q.slug,q.product]);
type Previous={at:string; costs:{slug:string;costBps:number|null;fee:number|null;feeCurrency:string|null}[]};
export function evaluateEvidence(t:Terms, windows:WindowRecord[], now:number) {
  const list = windows.filter(w=>matches(t,w)).sort((a,b)=>Date.parse(b.slot)-Date.parse(a.slot));
  const latest = list[0];
  const interval=cadence(t)*HOUR;
  const receipt = latest && {id:latest.id,at:latest.payload.capturedAt,ref:latest.payload.reference};
  let prior:Previous|null=null;
  const result = (reason:string, excluded:string[]=[], peers:Observation[]=[], repeats=0) =>
    ({receipt:receipt??null, reason, excluded, peers, repeats,prior:prior as Previous|null,
      checkBy:latest && peers.length?Math.min(Date.parse(latest.slot)+interval,
        ...peers.map(p=>p.expiresAt?Date.parse(p.expiresAt):Infinity)):null});
  if(!latest)return result("No recent checks for this route");
  const slot=Date.parse(latest.slot);
  const age=now-Date.parse(latest.payload.capturedAt);
  if (age<0 || slot+interval<=now)return result("Waiting for the latest scheduled check");
  const {peers,excluded}=assess(t,latest,now);
  if(peers.length<2)return result("Waiting for comparable quotes",excluded,peers);
  const ref = latest.payload.reference!;
  const seen = new Set<number>();
  let previous = false;
  // Check every current competitor against the same product and benchmark.
  // Extra providers on a prior day do not disqualify a matched observation.
  for(const w of list) {
    const stamp=Date.parse(w.slot);
    if(stamp>slot || stamp<=slot-24*HOUR || (slot-stamp)%interval!==0 || w.payload.reference?.source!==ref.source)continue;
    const earlier=assess(t,w,Date.parse(w.payload.capturedAt)).peers;
    if(peers.every(p=>earlier.some(q=>product(q)===product(p)))) {
      seen.add(stamp);
      if(stamp===slot-interval) {
        previous=true;
        prior={at:w.payload.capturedAt,costs:earlier.filter(q=>peers.some(p=>product(q)===product(p)))
          .map(({slug,costBps,fee,feeCurrency})=>({slug,costBps,fee,feeCurrency}))};
      }
    }
  }
  return result(previous && seen.size>=3 ? "" : "Need three matched checks in 24h, including the last two",excluded,peers,seen.size);
}
export type Evidence = Omit<ReturnType<typeof evaluateEvidence>,"prior"> & {prior?:Previous|null};
