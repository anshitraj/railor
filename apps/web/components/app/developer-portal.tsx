"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Copy, Eye, EyeOff, KeyRound, Plus, RefreshCw, Terminal, Trash2, Lock } from "lucide-react";

import { prepareAgentKey, regenerateKey, revokeKey } from "../../app/app/developers/actions";
import { PRICE_EXAMPLE } from "../../lib/developer-setup";
import { toast } from "../toast";
import { DeveloperHeading } from "./developer-heading";
import styles from "./developer-portal.module.css";

export interface KeyRow { id: string; label: string; mode: "test" | "live"; prefix: string; secret: string | null; lastUsedAt: string | null; createdAt: string; revoked: boolean; monthlyUsed: number | null; monthlyCap: number | null }
export interface UsageRow { endpoint: string; count: number; errors: number; p95: number }
export interface DailyUsagePoint { day: string; count: number; errors: number }
export interface QuotaInfo { perMonth?: number | null; used?: number; today: number; perDay: number; perMinute: number; tier: string; mode: "test" | "live" }

const ROLE_ERROR = "Only workspace owners and admins can manage API keys.";
const why = (error: unknown, fallback: string) => (error === "insufficient_role" ? ROLE_ERROR : error === "key_unavailable" ? "That key was already replaced or revoked. Refresh the page." : fallback);

export function DeveloperPortal({ keys, quota, baseUrl, canManage = false }: {
  keys: KeyRow[]; quota: QuotaInfo | null; baseUrl: string; canManage?: boolean;
}) {
  const router = useRouter();
  const [fresh, setFresh] = useState<KeyRow | null>(null);
  const active = keys.filter((key) => !key.revoked);
  const primary =
    (fresh && fresh.mode === "live" && !keys.find((key) => key.id === fresh.id)?.revoked ? fresh : null) ??
    active.find((key) => key.mode === "live");
  const secret = primary?.id === fresh?.id ? fresh?.secret ?? undefined : primary?.secret ?? undefined;
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const others = active.filter(k => k.id !== primary?.id);
  const stamp = (value: string | null | undefined) => value ? new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "Never";

  async function copy(text: string, target: string, message: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(target);
      toast.success(message);
      window.setTimeout(() => setCopied((current) => (current === target ? "" : current)), 1800);
    } catch {
      toast.error("Couldn’t copy", "Your browser blocked the clipboard. Reveal the key and select it to copy.");
    }
  }

  function rotate() {
    if (!primary) return;
    start(async () => {
      try {
        const result = await regenerateKey(primary.id);
        if (!result.ok) { toast.error("Couldn’t regenerate the key", why("error" in result ? result.error : undefined, "Please try again.")); return; }
        setFresh({ ...primary, label: "Railor", id: result.id, secret: result.secret, prefix: result.secret.slice(0, 12), createdAt: new Date().toISOString(), lastUsedAt: null, monthlyUsed: 0 });
        setConfirm(null); setRevealed(true);
        toast.success("New key ready", "The old key stopped working. Update your integrations with this one.");
        router.refresh();
      } catch { toast.error("Couldn’t regenerate the key", "The connection dropped. Please try again."); }
    });
  }

  function create() {
    const name = "Railor";
    const keyMode = "live" as const;
    start(async () => {
      try {
        const result = await prepareAgentKey();
        if (!result.ok && "error" in result && result.error === "already_exists") {
          toast.error("This workspace already has a live key", "Use your saved copy or replace the existing key.");
          router.refresh();
          return;
        }
        if (!result.ok) { toast.error("Couldn’t create the key", why("error" in result ? result.error : undefined, "Please try again.")); return; }
        setFresh({ id: result.id, label: name, mode: keyMode, prefix: result.secret.slice(0, 12), secret: result.secret, revoked: false, createdAt: new Date().toISOString(), lastUsedAt: null, monthlyUsed: 0, monthlyCap: null });
        setRevealed(true);
        toast.success("Live API key created", "Copy it now — live keys are shown only once.");
        router.refresh();
      } catch { toast.error("Couldn’t create the key", "The connection dropped. Please try again."); }
    });
  }

  function revoke(key: KeyRow) {
    start(async () => {
      try {
        const result = await revokeKey(key.id);
        if (!result.ok) { toast.error("Couldn’t revoke the key", why("error" in result ? result.error : undefined, "Please try again.")); return; }
        if (fresh?.id === key.id) setFresh(null);
        setConfirm(null);
        toast.success(`“${key.label}” revoked`, "Requests using it are now refused.");
        router.refresh();
      } catch { toast.error("Couldn’t revoke the key", "The connection dropped. Please try again."); }
    });
  }

  const percent = (used: number | null, cap: number | null) => (cap ? Math.min(100, ((used ?? 0) / Math.max(1, cap)) * 100) : 0);
  const cap = primary?.monthlyCap ?? null;
  const number = (value: number | null) => (value ?? 0).toLocaleString("en-US");

  return (
    <div className={styles.portal}>
      <DeveloperHeading title="API keys" description="One live key connects your server and AI tools to Railor." />

      <section className={styles.card} aria-labelledby="primary-api-key">
        <div className={styles.cardHeading}>
          <h2 id="primary-api-key"><KeyRound size={18} aria-hidden />{primary?.label ?? "Railor"}</h2>
          <span className={styles.mode} data-mode="live">● Live</span>
        </div>
        {primary ? (
          <>
            <div className={styles.key} data-revealed={revealed && !!secret || undefined}>
              <code aria-label="API key">{revealed && secret ? secret : `${primary.prefix}${"•".repeat(22)}`}</code>
              {secret && <><button type="button" className={`${styles.iconButton} press`} disabled={!secret} aria-label={revealed ? "Hide API key" : "Reveal API key"} title={secret ? undefined : "Only shown once when created"} onClick={() => setRevealed((value) => !value)}>
                {revealed ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
              </button>
              <button type="button" className={`${styles.primary} press`} disabled={!secret} onClick={() => copy(secret!, "key", "API key copied")}>
                {copied === "key" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}<span className={styles.copyLabel}>{copied === "key" ? "Copied" : "Copy"}</span>
              </button></>}
            </div>
            {!secret ? <p className={styles.note}>{canManage ? "Only the prefix is visible. Use your saved copy or replace the key." : "Only an owner or admin can manage the live key."}</p> : null}
            {fresh?.mode === "live" && primary.id === fresh.id ? <p className={styles.warn}>Save this live key now — it won’t be shown again after you leave this page.</p> : null}
            <dl className={styles.facts}>
              <div><dt>Status</dt><dd className={styles.state} data-connected={Boolean(primary.lastUsedAt) || undefined}><span aria-hidden />{primary.lastUsedAt ? "Connected" : "Not used yet"}</dd></div>
              <div><dt>Last request</dt><dd>{stamp(primary.lastUsedAt)}</dd></div>
              <div><dt>Created</dt><dd>{stamp(primary.createdAt)}</dd></div>
              {quota ? <div><dt>Speed</dt><dd>{number(quota.perMinute)} a minute · {quota.tier}</dd></div> : null}
              {quota?.perMonth && <div><dt>Requests this month</dt><dd>{number(quota.used ?? 0)} / {number(quota.perMonth)}</dd></div>}
              {quota ? <div className={styles.factUsage}>
                <dt>Requests today</dt>
                <dd>{number(quota.today)}<span> / {number(quota.perDay)}</span></dd>
                <div className={styles.miniMeter} role="meter" aria-valuemin={0} aria-valuemax={quota.perDay} aria-valuenow={quota.today} aria-label="Requests used today"><span style={{ width: `${percent(quota.today, quota.perDay)}%` }} /></div>
              </div> : null}
              <div className={styles.factUsage}>
                <dt>Requests this month</dt>
                <dd>{number(primary.monthlyUsed)}{cap ? <span> / {number(cap)}</span> : null}</dd>
                {cap ? <div className={styles.miniMeter} role="meter" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={primary.monthlyUsed ?? 0} aria-label="Requests used this month"><span style={{ width: `${percent(primary.monthlyUsed, cap)}%` }} /></div> : null}
              </div>
            </dl>
            <div className={styles.keyFooter}>
              <Link href="/app/developers/usage" className={styles.textButton}>View usage<ArrowRight size={13} aria-hidden /></Link>
              {canManage && (confirm === primary.id ?
                <span className={styles.inlineConfirm} role="alert">
                  Revoke this key? Apps using it will stop working.
                  <button type="button" className={styles.danger} disabled={pending} onClick={() => revoke(primary)}>Revoke key</button>
                  <button type="button" disabled={pending} onClick={() => setConfirm(null)}>Cancel</button>
                </span> : confirm === "rotate" ? (
                  <span className={styles.inlineConfirm} role="alert">
                    Replace this key? Apps using it stop working.
                    <button type="button" className={styles.danger} disabled={pending} onClick={rotate}>{pending ? "Replacing…" : "Replace key"}</button>
                    <button type="button" disabled={pending} onClick={() => setConfirm(null)}>Cancel</button>
                  </span>
                ) : (
                  <span className={styles.keyActions}>
                    <button type="button" className={styles.textButton} disabled={pending} onClick={() => setConfirm("rotate")}><RefreshCw size={14} aria-hidden />Replace key</button>
                    <button type="button" className={styles.textButton} disabled={pending} onClick={() => setConfirm(primary.id)}><Trash2 size={14} aria-hidden />Revoke</button>
                  </span>
                ))}
            </div>
          </>
        ) : (
          <div className={styles.emptyKey}>
            <p>No active live API key yet. Create one to authenticate live API and MCP requests.</p>
            {canManage ? <button type="button" className={`${styles.primary} press`} disabled={pending} onClick={create}><Plus size={15} aria-hidden />{pending ? "Creating…" : "Create live key"}</button> : <p className={styles.note}>Ask your workspace admin for access.</p>}
          </div>
        )}
      </section>

      <section className={styles.guide} aria-labelledby="quick-start">
        <div>
          <h2 id="quick-start"><Terminal size={19} aria-hidden />Make your first request</h2>
          <ol>
            <li><strong>Store your key</strong>Set <code>RAILOR_API_KEY</code> on your server.</li>
            <li><strong>Run the example</strong>Compare USD to INR payouts.</li>
          </ol>
          <Link href="/docs/api" className={styles.textButton}>Read the docs <ArrowUpRight size={14} /></Link>
        </div>
        <RequestSample baseUrl={baseUrl} />
      </section>

      {others.length > 0 && <details className={styles.connections}>
        <summary>Connected apps and previous keys ({others.length})</summary>
        <p className={styles.note}>These connections stay active until you revoke them.</p>
        {others.map(key => <div key={key.id}>
          <span>{key.label} · {key.prefix === "oauth" ? "Connected app" : key.prefix + "…"}</span>
          {canManage && (confirm === key.id ?
            <span className={styles.inlineConfirm} role="alert">
              Disconnect this integration?
              <button type="button" className={styles.danger} disabled={pending} onClick={() => revoke(key)}>Revoke</button>
              <button type="button" onClick={() => setConfirm(null)}>Cancel</button>
            </span> :
            <button type="button" className={styles.textButton} disabled={pending} onClick={() => setConfirm(key.id)}>Revoke</button>)}
        </div>)}
      </details>}
      <p className={styles.footerLinks}><Lock size={14} aria-hidden /> Keep live keys out of browser code, chat and source control.</p>
    </div>
  );
}

function RequestSample({ baseUrl }: { baseUrl: string }) {
  const [language, setLanguage] = useState<"cURL" | "TypeScript" | "Python">("cURL");
  const [copied, setCopied] = useState(false);
  const body = JSON.stringify(PRICE_EXAMPLE, null, 2);
  const url = baseUrl + "/v1/prices";
  const code = {
    cURL: `curl "${url}" \\
  -H "Authorization: Bearer $RAILOR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${body}'`,
    TypeScript: `const key = process.env.RAILOR_API_KEY;
const response = await fetch("${url}", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + key,
    "Content-Type": "application/json"
  },
  body: JSON.stringify(${body.replaceAll("\n", "\n  ")})
});
console.log(await response.json());`,
    Python: `import os
import requests

key = os.environ["RAILOR_API_KEY"]
response = requests.post(
    "${url}",
    headers={"Authorization": "Bearer " + key},
    json=${body.replaceAll("\n", "\n    ")},
)
print(response.json())`,
  }[language];
  async function copySample() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { toast.error("Select and copy the code manually."); }
  }
  return <div className={styles.snippet}>
    <div>
      {(["cURL", "TypeScript", "Python"] as const).map(name =>
        <button key={name} type="button" aria-pressed={name === language} onClick={() => { setCopied(false); setLanguage(name); }}>{name}</button>)}
      <button type="button" onClick={copySample} aria-label={copied ? "Copied" : "Copy example"}>
        {copied ? <Check size={15} /> : <Copy size={15} />}<span>{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
    <pre tabIndex={0}><code>{code}</code></pre>
  </div>;
}
