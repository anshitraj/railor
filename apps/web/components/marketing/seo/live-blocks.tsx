import Link from "next/link";
import { loadPricePage } from "../../../lib/pricing";
import { priceView } from "../../../lib/price-view";
import { priceCollectedLabel, pricingSourceLabel, providerIdentity } from "../../../lib/price-display";
import { benchmarkPayoutDifference, formatPayoutDifference } from "../../../lib/price-cost";
import { feeLevel, feeMoney, feePercent } from "../../../lib/fee-level";
import { ProviderWordmark } from "../../app/provider-wordmark";

const USD_INR = { from: "USD", to: "INR", destinationCountry: "IN", direction: "send", country: "US", profile: "personal", purpose: "personal", market: "1" } as const;
const SAMPLE_AMOUNTS = [100, 500, 1_000, 5_000, 10_000] as const;

const inr = (value: number) => `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const stamp = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function LiveBlockSkeleton({ label }: { label: string }) {
  return <div className="h-56 animate-pulse rounded-2xl border border-[var(--color-line)] bg-[var(--color-sand)]" aria-busy="true" aria-label={label} />;
}

const FEE_TEXT = { low: "text-[var(--color-ok)]", moderate: "text-[#8a6d00]", high: "text-[var(--color-bad)]" } as const;
const tableClasses = "w-full border-collapse text-left text-[14px] tabular-nums";
const cell = "border-b border-[var(--color-line)] px-3 py-2.5";

/**
 * The live mid-market USD to INR rate with its source and the time it was read,
 * and what common amounts come to at that rate. Nothing is typed in: if the rate
 * can't be read, the block says so instead of showing a number.
 */
export async function UsdInrRate() {
  const page = await loadPricePage({ ...USD_INR, amount: "1000" }, null, null, "personal").catch(() => null);
  const reference = page?.result?.reference ?? null;
  if (!reference?.rate) {
    return <p className="rounded-2xl border border-[var(--color-line)] p-5 text-[14px] text-[var(--color-muted)]">The live USD to INR rate can’t be read right now. Open the comparison to try again.</p>;
  }
  return (
    <section aria-labelledby="live-rate-title" className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-5 sm:p-6">
      <h2 id="live-rate-title" className="text-[13px] font-semibold uppercase tracking-[.08em] text-[var(--color-muted)]">Live mid-market rate</h2>
      <p className="mt-2 font-display text-[clamp(1.8rem,4vw,2.6rem)] font-semibold tracking-[-0.03em] tabular-nums">1 USD = {reference.rate.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} INR</p>
      <p className="mt-1 text-[13px] text-[var(--color-muted)]">{reference.source} · read {stamp(reference.observedAt)} UTC</p>
      <div className="mt-4 overflow-x-auto">
        <table className={tableClasses}>
          <caption className="sr-only">US dollars converted to Indian rupees at the live mid-market rate</caption>
          <thead><tr className="text-[12px] text-[var(--color-muted)]"><th scope="col" className={cell}>You send</th><th scope="col" className={cell}>At the mid-market rate</th></tr></thead>
          <tbody>
            {SAMPLE_AMOUNTS.map((amount) => (
              <tr key={amount}><th scope="row" className={`${cell} font-semibold`}>{amount.toLocaleString("en-US")} USD</th><td className={cell}>{inr(amount * reference.rate)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--color-muted)]">These are mid-market figures, before any provider’s fee or markup. What actually arrives is lower; the ranking below shows by how much.</p>
    </section>
  );
}

/**
 * The providers' stated fees for $1,000 next to the full cost against the mid-market
 * rate. A fee that isn't published is shown as not published, never as zero.
 */
export async function UsdInrFeeTable() {
  const amount = 1_000;
  const page = await loadPricePage({ ...USD_INR, amount: String(amount) }, null, null, "personal").catch(() => null);
  const result = page?.result ?? null;
  const rate = result?.reference?.rate ?? null;
  const generatedAt = result?.generatedAt ?? new Date().toISOString();
  const { quotes } = priceView(result, Date.parse(generatedAt) || Date.now());
  const seen = new Set<string>();
  const rows = quotes
    .filter((row) => row.recipientAmount !== null)
    .sort((a, b) => b.recipientAmount! - a.recipientAmount!)
    .filter((row) => {
      const id = providerIdentity(row.providerSlug);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, 8);

  if (!rows.length) {
    return <p className="rounded-2xl border border-[var(--color-line)] p-5 text-[14px] text-[var(--color-muted)]">Provider fees can’t be loaded right now. Open the comparison to try again.</p>;
  }
  return (
    <section aria-labelledby="fee-table-title" className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-5 sm:p-6">
      <h2 id="fee-table-title" className="text-[18px] font-semibold tracking-[-0.02em]">Stated fees for sending 1,000 USD to India</h2>
      <p className="mt-1 text-[13px] text-[var(--color-muted)]">Checked {stamp(generatedAt)} UTC. Best amount received first.</p>
      <div className="mt-4 overflow-x-auto">
        <table className={tableClasses}>
          <caption className="sr-only">Provider fee and total cost against the mid-market rate for 1,000 USD to INR</caption>
          <thead>
            <tr className="text-[12px] text-[var(--color-muted)]">
              <th scope="col" className={cell}>Provider</th>
              <th scope="col" className={cell}>Stated fee</th>
              <th scope="col" className={cell}>Cost vs mid-market</th>
              <th scope="col" className={cell}>Arrives</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const level = feeLevel(row.feeAmount, row.feeCurrency, "USD", amount);
              const difference = benchmarkPayoutDifference(row.recipientAmount, amount, rate, "INR");
              return (
                <tr key={`${row.providerSlug}/${row.basis}`}>
                  <th scope="row" className={`${cell} font-semibold`}>
                    <ProviderWordmark slug={providerIdentity(row.providerSlug)} name={row.providerName.split(" · ")[0]!} src={row.logoUrl} />
                    <span className="mt-0.5 block text-[11.5px] font-normal text-[var(--color-muted)]">{pricingSourceLabel(row)} · {priceCollectedLabel(row)}</span>
                  </th>
                  <td className={cell}>
                    {row.feeAmount === null ? <span className="text-[var(--color-muted)]">Not published</span> : (
                      <>
                        <span className={`font-semibold ${level ? FEE_TEXT[level.level] : ""}`}>{row.feeCurrency === "USD" ? feeMoney(row.feeAmount, "USD") : `${row.feeAmount.toFixed(2)} ${row.feeCurrency ?? ""}`}</span>
                        {level ? <span className="block text-[11.5px] text-[var(--color-muted)]">{level.label} · {level.bps} bps ({feePercent(level.share)})</span> : null}
                      </>
                    )}
                  </td>
                  <td className={cell}>{difference.kind === "cost" ? formatPayoutDifference(difference) : <span className="text-[var(--color-muted)]">Not calculated</span>}</td>
                  <td className={`${cell} font-semibold`}>{inr(row.recipientAmount!)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--color-muted)]">
        A fee is only part of the cost; the exchange-rate margin is included in “Cost vs mid-market”. Prices come from each provider’s own calculator or published fees and change through the day. Confirm the final amount with the provider before you send.{" "}
        <Link href="/docs/pricing" className="underline underline-offset-2">How prices are sourced</Link>
      </p>
    </section>
  );
}
