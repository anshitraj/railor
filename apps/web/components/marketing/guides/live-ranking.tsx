import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { onQuota } from "../../../lib/public-availability";
import { loadPricePage } from "../../../lib/pricing";
import { convertHref, guideOrigin } from "../../../lib/guides/destinations";
import { providerWordmark } from "../../../lib/provider-wordmarks";
import { rankProviders, type RankedProvider } from "../../../lib/guides/ranking";
import { ProviderWordmark } from "../../app/provider-wordmark";
import styles from "./guides.module.css";

export const RANK_AMOUNTS = [100, 500, 1_000, 5_000, 10_000] as const;
export const DEFAULT_RANK_AMOUNT = 1_000;

/** A wordmark is a picture, so its name also goes in as text for readers that skip images. */
function RankedName({ provider }: { provider: RankedProvider }) {
  const pictured = Boolean(providerWordmark(provider.slug));
  return (
    <>
      <ProviderWordmark slug={provider.slug} name={provider.name} src={provider.logoUrl} decorative={pictured} />
      {pictured ? <span className="sr-only">{provider.name}</span> : null}
    </>
  );
}

/** The amount a visitor picked, limited to the amounts offered so the page can't be asked for anything else. */
export function rankAmount(value: string | undefined): number {
  const amount = Number(value);
  return (RANK_AMOUNTS as readonly number[]).includes(amount) ? amount : DEFAULT_RANK_AMOUNT;
}

const money = (value: number, currency: string) => `${currency === "INR" ? "₹" : ""}${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency === "INR" ? "" : ` ${currency}`}`;

/** How far the delivered amount sits from the mid-market rate; an offer can land above it. */
const costText = (fraction: number) => `${(Math.abs(fraction) * 100).toFixed(2)}% ${fraction >= 0 ? "below" : "above"} mid-market`;

export function RankingSkeleton() {
  return (
    <div className={styles.live} aria-busy="true" aria-label="Checking providers">
      <div className={styles.rank}>{Array.from({ length: 5 }, (_, index) => <div key={index} className={styles.skeleton} />)}</div>
    </div>
  );
}

/**
 * Today's live ranking for any supported corridor from Railor's own price check, open to
 * everyone: the order and what arrives, each labelled with where its price comes from.
 */
export async function LiveRanking({
  amount,
  signedIn,
  from = "USD",
  to = "INR",
  destinationCountry = "IN",
  destinationName = "India",
}: {
  amount: number;
  signedIn: boolean;
  from?: string;
  to?: string;
  destinationCountry?: string;
  destinationName?: string;
}) {
  const originCountry = guideOrigin(from);
  const page = await loadPricePage(
    { from, to, amount: String(amount), destinationCountry, direction: "send", country: originCountry, profile: "personal", purpose: "personal", market: "1" },
    null, null, "personal",
  ).catch(onQuota(null));
  if (!page) return <p role="status">Live prices are temporarily unavailable.</p>;
  const generatedAt = page.result?.generatedAt ?? new Date().toISOString();
  const providers = rankProviders(page.result, Date.now());
  const ranked = providers.filter(provider => provider.comparable);
  const references = providers.filter(provider => !provider.comparable);
  const stamp = new Date(generatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const compare = convertHref({ code: destinationCountry, currency: to }, { signedIn, from, amount });

  return (
    <div className={styles.live}>
      <div className={styles.liveHead}>
        <h2>{`Sending ${amount.toLocaleString("en-US")} ${from} to ${destinationName}`}</h2>
        <span className={styles.liveStamp}>{ranked.length ? `Checked ${stamp} UTC` : ""}</span>
      </div>
      <nav className={styles.amounts} aria-label="Amount to send">
        {RANK_AMOUNTS.map((option) => (
          <Link key={option} href={`?amount=${option}`} scroll={false} aria-current={option === amount ? "true" : undefined}>{option.toLocaleString("en-US")} {from}</Link>
        ))}
      </nav>

      {ranked.length === 0 ? (
        <p className={styles.liveNote}>{page.error ?? "No comparable payout is available for this transfer right now."}</p>
      ) : (
        <ol className={styles.rank}>
          {ranked.map((provider, index) => (
            <li key={provider.slug} className={styles.rankRow} data-first={index === 0 ? "" : undefined}>
              <span className={styles.rankNum}>{index + 1}</span>
              <span className={styles.rankName}>
                <strong><RankedName provider={provider} /></strong>
                <small>
                  <span className={styles.tag} data-kind={provider.offer ? "offer" : undefined}>{provider.label}</span>
                  <span>Transfer fee {provider.fee ?? "unconfirmed"}</span>
                  <time dateTime={provider.observedAt}>{provider.collected}</time>
                  {provider.delivery ? <span>{provider.delivery}</span> : null}
                  {provider.costPct !== null ? <span>{costText(provider.costPct)}</span> : null}
                </small>
              </span>
              <span className={styles.rankAmount}>{money(provider.amount, to)}<small>arrives</small></span>
            </li>
          ))}
        </ol>
      )}

      {references.length ? (
        <p className={styles.liveNote}>Excluded from ranking · {references.map(provider => `${provider.name} (${provider.label})`).join(", ")}. Confirm fees and eligibility with the provider.</p>
      ) : null}
      {ranked.length ? <p className={styles.liveNote}>Prices come from provider calculators or published fees. Check the collection time and confirm the final payout before sending.</p> : null}
      {from === "USD" && to === "INR" && destinationCountry === "IN" && amount === 1000 &&
        <div><Link href="/prices/usd-to-inr-personal" className={styles.moreLink}>Current $1,000 US to India quotes, fees and sources<ArrowRight size={16} aria-hidden /></Link></div>}
      <Link href={compare} className={styles.moreLink}>Compare with your own amount<ArrowRight size={16} aria-hidden /></Link>
    </div>
  );
}
