"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { GATEWAY_COMPANIES, gatewayCompany, gatewayMatchup, matchupPath, POPULAR_MATCHUPS } from "../../lib/gateway-matchup";
import { MatchupView } from "./matchup-view";
import { SharePanel } from "../share/share-panel";
import styles from "./gateway-matchup-board.module.css";

/** Pick any two gateways, see how they differ, send it to someone. */
export function GatewayMatchupBoard({ initial }: { initial: [string, string] }) {
  const [pair, setPair] = useState<[string, string]>(initial);
  const [sharing, setSharing] = useState(false);
  const a = gatewayCompany(pair[0]);
  const b = gatewayCompany(pair[1]);
  const ready = a && b && a !== b;

  function choose(next: [string, string]) {
    setPair(next);
    setSharing(false);
    window.history.replaceState(null, "", `/app/compare?type=gateways&a=${next[0]}&b=${next[1]}`);
  }

  const picker = (index: 0 | 1, label: string) => (
    <label className={styles.picker}>
      <span>{label}</span>
      <select value={pair[index]} onChange={(event) => choose(index === 0 ? [event.target.value, pair[1]] : [pair[0], event.target.value])}>
        {GATEWAY_COMPANIES.filter((company) => company.slug !== pair[index === 0 ? 1 : 0]).map((company) => (
          <option key={company.slug} value={company.slug}>{company.name}</option>
        ))}
      </select>
    </label>
  );

  return (
    <section className={styles.board} aria-label="Compare payment gateways">
      <div className={styles.setup}>
        <div className={styles.pickers}>
          {picker(0, "First gateway")}
          <button type="button" aria-label="Swap gateways" onClick={() => choose([pair[1], pair[0]])}><ArrowLeftRight size={16} aria-hidden /></button>
          {picker(1, "Second gateway")}
        </div>
        <div className={styles.popular} aria-label="Popular matchups">
          {POPULAR_MATCHUPS.map(([first, second]) => (
            <button key={`${first}-${second}`} type="button" aria-pressed={first === pair[0] && second === pair[1]} onClick={() => choose([first, second])}>
              {gatewayCompany(first)?.name} vs {gatewayCompany(second)?.name}
            </button>
          ))}
        </div>
      </div>

      {ready ? (
        <>
          <div className={styles.resultHead}>
            <h2>{a.name} vs {b.name}</h2>
            <button type="button" aria-expanded={sharing} onClick={() => setSharing((open) => !open)}>Share comparison</button>
          </div>
          {sharing ? <SharePanel key={`${a.slug}-${b.slug}`} path={matchupPath(a.slug, b.slug)} title={`${a.name} vs ${b.name}`} /> : null}
          <MatchupView a={a} b={b} matchup={gatewayMatchup(a, b)} />
        </>
      ) : null}
    </section>
  );
}
