"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { PAY_FROM, payrollPlatforms, platformNames, type PayrollAccess, type PayrollChoice, type PayrollImport, type PayrollPlatform, type ImportedPay } from "../../lib/payroll-platform";
import p from "./payroll-pricing.module.css";

export type ConnectionProps = {
  platforms: PayrollAccess;
  sourceCurrency: string;
  onCurrency: (currency: string) => void;
  onImport: (name: string, rows: ImportedPay[]) => void;
};

async function request(provider: PayrollPlatform, data: Record<string, string>, signal?: AbortSignal): Promise<PayrollImport> {
  const response = await fetch("/api/payroll/connect/" + provider, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data), signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.step) throw new Error(result?.error ?? "Couldn’t reach payroll. Try again or upload a sheet.");
  return result;
}

export function PayrollConnections({ platforms, sourceCurrency, onCurrency, onImport, disabled, busy, setBusy }: ConnectionProps & {
  disabled: boolean; busy: boolean; setBusy: (busy: boolean) => void;
}) {
  const [provider, setProvider] = useState<PayrollPlatform | null>(null);
  const [entities, setEntities] = useState<PayrollChoice[]>([]);
  const [entity, setEntity] = useState("");
  const [runs, setRuns] = useState<PayrollChoice[]>([]);
  const [run, setRun] = useState("");
  const [needsCurrency, setNeedsCurrency] = useState(false);
  const [currency, setCurrency] = useState("");
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    const status = window.location.hash.match(/^#payroll-(deel|remote|cancelled|failed)$/)?.[1];
    if (!status) return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    try {
      const saved = sessionStorage.getItem("payroll-pay-from");
      sessionStorage.removeItem("payroll-pay-from");
      if (saved && PAY_FROM.includes(saved)) onCurrency(saved);
    } catch { /* Storage may be disabled. */ }
    if (status === "deel" || status === "remote") setProvider(status);
    else setError(status === "cancelled" ? "Connection cancelled. No payroll was imported." : "Authorization failed or expired. Connect again.");
  }, [onCurrency]);

  useEffect(() => {
    if (!provider) return;
    const controller = new AbortController();
    setBusy(true);
    request(provider, { action: "list" }, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (result.step === "entities") {
        setEntities(result.options);
        if (!result.options.length) setError("No Global Payroll entities are available in Deel.");
      } else if (result.step === "runs") {
        setRuns(result.options);
        if (!result.options.length) setError("No completed pay runs are available in Remote.");
      }
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [provider, setBusy]);

  async function send(platform: PayrollPlatform, data: Record<string, string>) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    setBusy(true);
    try {
      const result = await request(platform, data, controller.signal);
      if (controller.signal.aborted) return;
      if (result.step === "authorize") {
        try { sessionStorage.setItem("payroll-pay-from", sourceCurrency); } catch { /* Optional preference. */ }
        window.location.assign(result.url);
      } else if (result.step === "runs") {
        setRuns(result.options);
        if (!result.options.length) setError("No closed pay runs for this entity.");
      } else if (result.step === "currency") {
        setNeedsCurrency(true);
      } else if (result.step === "ready") {
        onImport([platformNames[platform], entities.find(e => e.key === entity)?.label, runs.find(r => r.key === run)?.label].filter(Boolean).join(" · "), result.rows);
      } else if (result.step === "closed") {
        setProvider(null);
        setEntities([]);
        setEntity("");
        setRuns([]);
        selectRun("");
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Connection failed. Try again.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function selectRun(key: string) {
    setRun(key);
    setNeedsCurrency(false);
    setCurrency("");
    setError("");
  }

  return (
    <div className={p.connections} aria-busy={busy}>
      <h2>{provider ? platformNames[provider] + " payroll" : "Connect your payroll"}</h2>
      {provider ? <>
        <p>Choose a completed pay run to review net pay before comparing transfer costs.</p>
        {entities.length > 0 && <label>Legal entity
          <select value={entity} disabled={busy || disabled} onChange={event => {
            const key = event.target.value;
            setEntity(key);
            setRuns([]);
            selectRun("");
            if (key) void send(provider, { action: "runs", entity: key });
          }}>
            <option value="">Choose an entity</option>
            {entities.map(e => <option key={e.key} value={e.key}>{e.label}</option>)}
          </select>
        </label>}
        {runs.length > 0 && <label>Pay run
          <select value={run} disabled={busy || disabled} onChange={event => selectRun(event.target.value)}>
            <option value="">Choose a pay run</option>
            {runs.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>}
        {needsCurrency && <label>Deel omitted the currency. Confirm the three-letter code only if all payouts use it.
          <input aria-label="Payout currency" value={currency} disabled={busy || disabled} placeholder="e.g. EUR" maxLength={3}
            onChange={event => setCurrency(event.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
        </label>}
        <div className={p.connectionActions}>
          {runs.length > 0 && <button className={p.importRun} type="button" disabled={busy || disabled || !run || (needsCurrency && currency.length !== 3)}
            onClick={() => void send(provider, { action: "import", run, ...(needsCurrency ? { currency } : {}) })}>Import net pay</button>}
          <button type="button" disabled={busy} onClick={() => void send(provider, { action: "close" })}>Cancel</button>
        </div>
      </> : <>
        <p>{!platforms.allowed ? "A workspace owner or admin can connect payroll in a business account. You can still upload a sheet."
          : !platforms.configured.deel && !platforms.configured.remote ? "Direct connections need setup. You can upload a CSV or Excel export from either platform."
          : "Sign in with your company account and choose a pay run, or upload a payroll export."}</p>
        {payrollPlatforms.map(key => {
          const available = platforms.allowed && platforms.configured[key];
          return <button type="button" key={key} className={p.platform} data-platform={key}
            disabled={busy || disabled || !available} onClick={() => void send(key, { action: "start" })}>
            <span aria-hidden>{platformNames[key][0]}</span>
            <strong>{platformNames[key]}</strong>
            <small>{available ? <>Connect <ArrowUpRight size={16} aria-hidden /></> : platforms.allowed ? "Setup required" : "Admin only"}</small>
          </button>;
        })}
        <p className={p.accessNote}><LockKeyhole size={15} aria-hidden /> Read-only access for one import. Railor excludes names and bank details from the comparison.</p>
      </>}
      {busy && <div role="status">Connecting to payroll…</div>}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
