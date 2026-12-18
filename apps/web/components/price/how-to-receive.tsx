"use client";

import type { MarketCoverageProvider, PriceRow } from "@railor/core";
import { Check, ChevronRight, Coins, ArrowRightLeft, Landmark, ListFilter } from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import { useState } from "react";
import { ProviderLogo } from "../app/provider-logo";
import { howToReceive, localReceiveRail, type ReceiveChannel, type ReceiveChannelGroup, type ReceiveChannelOption } from "../../lib/how-to-receive";
import styles from "./how-to-receive.module.css";

interface HowToReceiveProps {
  selected: PriceRow | null | undefined;
  groups: ReceiveChannelGroup[];
  from: string;
  to: string;
  onSelectProvider?: (slug: string) => void;
  onViewPrice?: (slug: string) => void;
}

type Destination = Exclude<ReceiveChannel, "collection">;
const titles: Record<Destination, string> = { bank: "Bank account", wallet: "Provider wallet", upi_mobile: "Mobile wallet", cash: "Cash pickup" };
const destination = (ch: ReceiveChannel) => ch === "collection" ? "bank" : ch;

function proof(option: ReceiveChannelOption) {
  const label = option.receiptLabel ?? "";
  if (/not |no |unavailable|unconfirmed|unknown|check |may |notified/i.test(label)) return "";
  const match = label.match(/\b(?:free )?(?:e-?)?FIR[AC]\b/i);
  return match?.[0] ?? "";
}

export function ReceivingOptions({ rows, candidates, receiving, ...props }: Omit<HowToReceiveProps, "groups"> & {
  rows: PriceRow[];
  candidates?: () => MarketCoverageProvider[];
  receiving?: boolean;
}) {
  const groups = howToReceive({ rows, candidates: candidates?.(), from: props.from, to: props.to, receiving });
  return <HowToReceive {...props} groups={groups} />;
}

export function HowToReceive({ selected, groups, from, to, onSelectProvider, onViewPrice }: HowToReceiveProps) {
  const channels = [...new Set(groups.map(group => destination(group.channel)))];
  const [chosen, setChosen] = useState<Destination | undefined>(() => {
    const current = groups.find(g => g.providers.some(p => p.slug === selected?.providerSlug));
    return current && destination(current.channel);
  });
  const [filter, setFilter] = useState("All");
  const [expanded, setExpanded] = useState(false);
  const [pricedOnly, setPricedOnly] = useState(false);
  const active = chosen && channels.includes(chosen) ? chosen : channels[0];
  if (!active) return <p>No payout methods listed for {from} → {to}.</p>;
  const methods = groups.filter(g => destination(g.channel) === active);
  const unique = new Map<string, ReceiveChannelOption>();
  for (const option of methods.flatMap(g => g.providers)) {
    const prior = unique.get(option.slug);
    if (!prior || (prior.isCandidateOnly && !option.isCandidateOnly)) unique.set(option.slug, option);
  }
  const options = [...unique.values()].sort((a,b) => (b.recipientAmount ?? -1) - (a.recipientAmount ?? -1));
  const filters = ["All", "No sign-up", ...(options.some(o => /e-?fira/i.test(proof(o))) ? ["eFIRA"] : [])];
  const current = filters.includes(filter) ? filter : "All";
  const shown = options.filter(o => (!pricedOnly || o.recipientAmount != null) &&
    (current === "All" || (current === "No sign-up" ? !o.accountNeeded : /e-?fira/i.test(proof(o)))));
  const flag = currencyFlagCode(to);
  const bank = active === "bank";
  const title = (ch: Destination) => ch === "upi_mobile" && to === "INR" ? "UPI" : titles[ch];
  const details = methods[0]!;
  return (
    <section className={styles.receive} aria-label={`How to receive ${to}`}>
      <header><h2>{flag && <Flag code={flag} size={19} />}Receive {to}</h2><span>{from} → {to}</span></header>
      <p>Where should your money land?</p>
      <div className={styles.methods} role="group" aria-label="Where to receive money">
        {channels.map(ch => <button key={ch} type="button" aria-pressed={active === ch}
          onClick={() => { setChosen(ch); setFilter("All"); setExpanded(false); }}>
          {ch === active && <i><Check size={14} /></i>}
          <span aria-hidden="true" data-method={ch === "upi_mobile" && to === "INR" ? "upi" : ch} />
          {title(ch)}
        </button>)}
      </div>
      <dl>
        <div><dt><Coins />Payout currency</dt><dd>{to}</dd></div>
        <div><dt><Landmark />{bank ? "Bank details" : "You need"}</dt>
          <dd>{bank && to === "INR" ? "Account no. + IFSC" : details.detailsNeeded[0]}</dd>
        </div>
        <div><dt><ArrowRightLeft />{bank ? "Transfer rails" : "Payout method"}</dt>
          <dd>{bank ? localReceiveRail(to) : title(active)}</dd>
        </div>
      </dl>
      <header>
        <h3>Compare {bank ? "bank" : title(active).toLowerCase()} payouts</h3>
        <button type="button" title="Only providers with prices" aria-label="Only providers with prices" aria-pressed={pricedOnly}
          onClick={() => { setPricedOnly(!pricedOnly); setExpanded(false); }}><ListFilter size={18} /></button>
      </header>
      <div className={styles.filters} role="group" aria-label="Provider requirements">
        {filters.map(f => <button type="button" key={f} aria-pressed={current === f} onClick={() => { setFilter(f); setExpanded(false); }}>{f}</button>)}
      </div>
      {pricedOnly && <p>Showing providers with prices</p>}
      {!shown.length ? <p>No matches. Try another filter.</p> :
        <ul>
          {(expanded ? shown : shown.slice(0,3)).map(o => (
            <li key={o.slug}>
              <button type="button" onClick={() => (onViewPrice ?? onSelectProvider)?.(o.slug)}>
                <ProviderLogo slug={o.slug} name={o.provider} size={32} />
                <span><strong>{o.provider.split(" · ")[0]}</strong>
                  <small>{o.accountNeeded ? "Account required" : "No sign-up"}{o.isCandidateOnly && " · Directory only"}</small>
                </span>
                {proof(o) && <b title={o.receiptLabel ?? undefined}>{proof(o)}</b>}
                <ChevronRight size={16}/>
              </button>
            </li>
          ))}
          {shown.length > 3 && <li><button type="button" className={styles.more} aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer ↑" : "View more providers ↓"}</button></li>}
        </ul>}
    </section>
  );
}
