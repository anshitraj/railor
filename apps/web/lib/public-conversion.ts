import "server-only";
import { midMarketRate, publicMidMarketRate, sharePublicQuote, type MidMarketRate } from "@railor/core";
import { currentReference } from "./price-view";

/** Shared with the gateway calculator. Only the pair is sent upstream.
 * The requested amount is multiplied here and is never a transfer quote. */
export async function publicConversionRate(from: string, to: string): Promise<MidMarketRate | null> {
  const live = await midMarketRate(from, to).catch(() => null);
  if (live?.from === from && live.to === to) {
    const rate = { rate: live.rate, source: "Wise’s public mid-market rate",
      sourceUrl: "https://wise.com/gb/currency-converter/", observedAt: live.observedAt };
    if (currentReference(rate, Date.now())) return rate;
  }
  const daily = await sharePublicQuote(`mid-market:${from}:${to}`, 45_000,
    () => publicMidMarketRate(from, to)).catch(() => null);
  return daily && currentReference(daily, Date.now()) ? daily : null;
}
