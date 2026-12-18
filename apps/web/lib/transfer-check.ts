import type { PriceCheckResult } from "@railor/core";
import { displayQuotes } from "./fx-quotes";
import { providerIdentity } from "./price-display";

export function moneyScale(currency: string) {
  const digits = new Intl.NumberFormat("en", {style:"currency",currency}).resolvedOptions().maximumFractionDigits ?? 2;
  return 10 ** digits;
}

// Compare in destination minor units so monthly rounding matches the visible saving.
export function checkTransfer(result: PriceCheckResult, now: number, provider: string, baseline: number | null) {
  const scale = moneyScale(result.input.destinationCurrency);
  const key = (s:string) => s.split(" · ")[0]!.toLowerCase().replace(/[^a-z0-9]/g,"");
  const current = key(provider);
  const reference = baseline && baseline > 0 ? Math.round(baseline * scale) : null;
  const comparable = result.rows.filter(r => r.basis !== "market_estimate" &&
    (!current || (key(providerIdentity(r.providerSlug))!==current && key(r.providerName)!==current)));
  const rows = displayQuotes({...result,rows:comparable},now,Infinity).map(row=>{
    const units = Math.round(row.recipientAmount! * scale);
    const conditional = row.partial || row.profileAssessment?.priceApplicable === false ||
      row.profileAssessment?.status === "unconfirmed";
    return { row, units, conditional, delta: reference === null ? null : units-reference };
  });
  rows.sort((a,b)=>Number(a.conditional)-Number(b.conditional));
  const best = rows.find(r=>!r.conditional);
  const gain = best?.delta && best.delta>0 ? best.delta : 0;
  return { rows:rows.slice(0,3), best, gain, annual:gain*12, reference, scale };
}
