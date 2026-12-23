import { fmt } from "../../lib/fx-insights";
import type { Snapshot } from "../../lib/market-benchmark";
import type { ProviderHistory } from "../../lib/provider-history";
import { priceComposition } from "../../lib/price-composition";
import m from "./market.module.css";

const signed = (value: number) => (value > 0 ? "+" : "") + fmt(value);
const percent = (bps: number) => (bps / 100).toFixed(2) + "%";

export function CostBreakdown({row, history}: {
  row: Snapshot["rows"][number]; history: ProviderHistory;
}) {
  const day = history.days.find(d => d.date === row.date);
  const parts = priceComposition(history, row, day?.midMarket ?? null, row.bps);
  const {move, components} = row;
  return <section className={m.costBreakdown} aria-label="Cost breakdown">
    <div>
      <strong>Cost vs mid-market</strong>
      {row.bps !== null && <b>{percent(row.bps)}</b>}
    </div>
    {parts ? <dl>
      <div><dt>Transfer fee</dt><dd>{percent(parts.feeBps)}</dd></div>
      <div><dt>FX margin</dt><dd>{percent(parts.fxBps)}</dd></div>
    </dl> : <p>{row.bps === null ? "A reference rate is needed to measure cost." :
      "The fee and exchange rate could not be verified against the payout. Only the total is shown."}</p>}
    {move && <div>
      <strong>Cost change since {row.previous?.date}</strong>
      <b data-tone={move.changeBps > 0 ? "up" : move.changeBps < 0 ? "down" : "flat"}>{signed(move.changeBps)} bp</b>
    </div>}
    {move && (components ? <dl>
      <div><dt>Fee effect</dt><dd>{signed(components.feeBps)} bp</dd></div>
      <div><dt>FX margin effect</dt><dd>{signed(components.fxBps)} bp</dd></div>
    </dl> : <p>Both dates need matching sources and fees that reconcile with the payout to explain this change.</p>)}
    {move && <small>Lower cost means the recipient gets more relative to mid-market. 10 bp is 0.10 percentage points.</small>}
  </section>;
}
