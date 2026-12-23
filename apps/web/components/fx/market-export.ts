import type { ProviderHistory } from "../../lib/provider-history";
import { csvCell } from "../../lib/fx-insights";
import type { Snapshot } from "../../lib/market-benchmark";
import { extractTransferLimits } from "../../lib/format-provider-facts";
import { providerFacts } from "../../lib/provider-facts";
import { priceComposition } from "../../lib/price-composition";

export function saveSheet(rows: (string|number|null)[][], filename: string) {
  const data = rows.map(row => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([data], {type:"text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename + ".csv";
  link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function snapshotRows(history: ProviderHistory, market: Snapshot) {
  return [
    ["utc_date","from","to","amount","profile","basis","provider","rank","payout","gap_to_first","median_payout",
      "fee","fee_currency","quote_rate","reference_payout","cost_bps","previous_utc_date","cost_change_bps",
      "payout_delta","fx_component","relative_component","matched_rank_change","source","reference_series",
      "reference_url","providers","matched_providers","competing_days","window_days",
      "full_peer_days","min_limit","max_limit","limit_status","delivery_speed",
      "fee_bps","fx_margin_bps","fee_change_bps","fx_margin_change_bps",
      "prior_payout","prior_fee","prior_fee_currency","prior_rate","prior_source"],
    ...market.rows.map(q=>{
      const parts = priceComposition(history, q, market.reference, q.bps);
      const facts = providerFacts(q.slug, { from: history.from, to: history.to });
      const lim = facts?.limits?.lines.length
        ? extractTransferLimits(facts.limits.lines, { from: history.from, to: history.to, amount: history.amount })
        : null;
      const minLimit = lim?.min?.formatted ?? null;
      const maxLimit = lim?.max ? `${lim.max.formatted}${lim.max.qualifier ? ` ${lim.max.qualifier}` : ""}` : null;
      return [
        market.date,history.from,history.to,history.amount,history.profile,q.basis,q.name,q.rank,q.payout,q.gap,
        market.medianPayout,q.fee,q.feeCurrency,q.rate,market.reference,q.bps,q.previous?.date??null,q.move?.changeBps??null,
        q.move?.delta??null,q.move?.fx??null,q.move?.relative??null,q.rankChange,q.url,history.reference.source,
        history.reference.sourceUrl,market.rows.length,market.matched,market.comparableDays,history.days.length,
        market.fullPeerDays,minLimit,maxLimit,lim?.status??null,facts?.delivery?.label??null,
        parts?.feeBps??null,parts?.fxBps??null,q.components?.feeBps??null,q.components?.fxBps??null,
        q.previous?.payout??null,q.previous?.fee??null,q.previous?.feeCurrency??null,q.previous?.rate??null,q.previous?.url??null,
      ];
    }),
  ];
}
