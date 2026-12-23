import { intradayRanks } from "../../lib/intraday-ranks";
import type { Observation, WindowRecord } from "../../lib/intraday";
import { time } from "./competitor-briefing";
import s from "./fx.module.css";
import w from "./intraday.module.css";

export function RankChanges({current, previous, terms, select}: {
  current: WindowRecord; previous?: WindowRecord; terms: Observation; select: (id:string)=>void;
}) {
  const comparison = intradayRanks(previous, current, terms);
  if (!comparison) return null;
  const {rows, previousId, previousAt} = comparison;
  const moved = rows.filter(q => q.now !== q.before);
  const leaders = rows.filter(q => q.now === 1);
  const headline = leaders.length === 1 && leaders[0]!.before !== 1
    ? leaders[0]!.name + " took the lead"
    : moved.length ? moved.length + (moved.length === 1 ? " rank change" : " rank changes") : "Ranks unchanged";
  return <details key={current.id} className={w.rankChanges}>
    <summary>{headline} <span>· Same {rows.length} providers</span></summary>
    <small>{time(previousAt)} → {time(current.payload.capturedAt)} UTC · Highest payout ranks first. Ties share a rank.</small>
    <ol>{rows.map(q=><li key={q.slug}>
      <span>{q.name}</span>
      <span>{!q.documented && <small>Profile unconfirmed</small>}</span>
      <b data-moved={q.before!==q.now} aria-label={"Rank "+q.before+" to "+q.now}>#{q.before} → #{q.now}</b>
    </li>)}</ol>
    <button type="button" className={s.textLink} onClick={()=>select(previousId)}>View previous check →</button>
  </details>;
}
