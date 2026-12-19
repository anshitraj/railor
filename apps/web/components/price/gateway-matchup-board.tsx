"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Clock3, Share2 } from "lucide-react";
import { GATEWAY_COMPANIES, gatewayCompany, gatewayMatchup, POPULAR_MATCHUPS } from "../../lib/gateway-matchup";
import { matchupDate } from "./matchup-view";
import { ComparisonRow, ComparisonSummary } from "../app/comparison-layout";
import { CompareTypeTabs } from "../app/compare-type-tabs";
import { ProviderLogo } from "../app/provider-logo";
import s from "../app/provider-workspace.module.css";
import { RouteOptionPicker } from "../app/route-option-picker";
import styles from "./gateway-matchup-board.module.css";

const GatewayShare = dynamic(() => import("../app/comparison-share").then(m => m.GatewayShare));

/** Pick any two gateways, see how they differ, send it to someone. */
export function GatewayMatchupBoard({ initial, base = "/app/compare" }: { initial: [string, string]; base?: string }) {
  const [pair, setPair] = useState<[string, string]>(initial);
  const [sharing, setSharing] = useState(false);
  const top = useRef<HTMLElement>(null);
  const a = gatewayCompany(pair[0]);
  const b = gatewayCompany(pair[1]);

  function choose(next: [string, string]) {
    setPair(next);
    setSharing(false);
    window.history.replaceState(null, "", `${base}?type=gateways&a=${next[0]}&b=${next[1]}`);
  }

  const matchup = useMemo(() => a && b && a !== b ? gatewayMatchup(a, b, 1000) : null, [a, b]);
  if (!a || !b || !matchup) return null;
  const { example } = matchup;
  const sources = [...new Set([...a.entries, ...b.entries].flatMap(entry => entry.sources))];
  const share = <button className={s.share} onClick={() => setSharing(true)}><Share2 size={16}/> Share<span> comparison</span></button>;
  return (
    <section ref={top} className={s.page} aria-label="Compare payment gateways">
      <header className={s.title}><h1>Compare providers</h1>{share}</header>
      <CompareTypeTabs type="gateways" base={base} />
      <div className={s.status}>
        <span><Clock3 size={14} /> Checked {matchupDate(matchup.checkedOn)}</span>
        <button type="button" className={s.link} onClick={() => choose([b.slug, a.slug])}><ArrowLeftRight size={15} /> Swap gateways</button>
      </div>
      <div className={s.grid}>
        <ComparisonSummary
          context={example ? example.where + " · " + example.amount : "Payment gateways"}
          headline={!example ? "Gateway coverage" : example.winner === null ? "Same published fee" :
            <><em>{example.gap}</em> less with {matchup.names[example.winner]}</>}
          detail={example ? "Published fees for this payment method." : matchup.verdict}
          cards={[a,b].map((company,i) => ({
            name: <RouteOptionPicker label={i ? "Second gateway" : "First gateway"} value={company.slug}
              hint={i === 0 ? "Select your own gateway" : undefined} showCode={false} menuWidth={290}
              options={GATEWAY_COMPANIES.filter(item => item.slug !== pair[1 - i]).map(item => ({ value: item.slug, label: item.name }))}
              renderMark={slug => <ProviderLogo slug={slug} name={gatewayCompany(slug)!.name} size={25} />}
              onChange={slug => choose(i === 0 ? [slug, b.slug] : [a.slug, slug])} />,
            label: example ? "Processing fee" : "Markets",
            value: example ? example.fees[i]! : matchup.markets[i]!,
            note: example?.settlement[i],
            winner: example?.winner === i,
          }))}/>
        {matchup.sections.map(section => {
          const rows = section.rows.map(row => <ComparisonRow key={row.label} label={row.label} values={[row.a,row.b]} best={row.better === "a" ? 0 : row.better === "b" ? 1 : undefined}/>);
          const split = section.kycStart;
          return <section key={section.market} className={styles.market}>
            <h3>{section.title}</h3>
            {rows.slice(0,split)}
            <details><summary>KYC &amp; approval</summary>{rows.slice(split)}</details>
          </section>;
        })}
        <div className={styles.sources}>Published rates checked {matchupDate(matchup.checkedOn)}. Contract pricing may vary.
          {sources.map(url => <a key={url} href={url} target="_blank" rel="noreferrer">{new URL(url).hostname} ↗</a>)}
        </div>
      </div>
      <div className={s.bottom}>{share}</div>
      {sharing && <GatewayShare matchup={matchup} close={() => setSharing(false)} />}
      <section className={s.popular}>
        <h2>Popular comparisons</h2>
        <div className={s.routes}>
          {POPULAR_MATCHUPS.map(([first, second]) => {
            const left = gatewayCompany(first)!;
            const right = gatewayCompany(second)!;
            return <button key={first + second} type="button" onClick={() => {
              choose([first, second]);
              top.current?.scrollIntoView({ block: "start" });
            }}>
              <span><ProviderLogo slug={first} name={left.name} size={23} /><ProviderLogo slug={second} name={right.name} size={23} /></span>
              <span>{left.name}<small>vs {right.name}</small></span>
            </button>;
          })}
        </div>
      </section>
    </section>
  );
}
