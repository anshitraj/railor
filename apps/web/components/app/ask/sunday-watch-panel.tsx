"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BellOff, Check, ChevronDown, Download, Loader2, Mail, PiggyBank, Plus, TrendingDown, TrendingUp, Trophy, X } from "lucide-react";
import styles from "./sunday-watch.module.css";

interface Corridor { from: string; to: string }
interface Option extends Corridor { providers: Array<{ slug: string; name: string }> }
interface Watch {
  companySlug: string;
  companyName: string;
  rivals: string[];
  corridors: Corridor[];
  profile: "business" | "personal";
  thresholdBps: number;
  emailEnabled: boolean;
  lastRunOn: string | null;
  partners?: Partner[];
}
interface Partner {
  from: string;
  to: string;
  name: string;
  feeBps: number;
  fxMarkupBps: number;
  fixedFee: number;
  monthlyVolume: number;
  typicalAmount: number;
}
interface Saving {
  partner: string;
  corridor: string;
  from: string;
  pricedAmount: number;
  observedOn: string;
  partnerBps: number;
  best: { slug: string; name: string; bps: number };
  savingBps: number;
  monthlySaving: number;
  annualSaving: number;
}
interface Standing {
  corridor: string;
  from: string;
  to: string;
  amount: number;
  observedOn: string;
  providers: number;
  leader: { slug: string; name: string; recipient: number };
  runnerUp: { slug: string; name: string; recipient: number } | null;
  company: { rank: number; recipient: number } | null;
  gapBps: number | null;
  headroomBps: number | null;
}
interface Alert {
  id: string;
  kind: "price_move" | "new_leader" | "rank_change";
  headline: string;
  detail: string;
  deltaBps: number | null;
  observedOn: string;
  readAt: string | null;
}
interface WatchData {
  watch: Watch | null;
  standing: Standing[];
  alerts: Alert[];
  options: Option[];
  profile: "business" | "personal";
  thresholds: number[];
  company: string | null;
  savings?: Saving[];
  organization?: string;
}

const money = (value: number, currency: string) =>
  `${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const label = (c: Corridor) => `${c.from}→${c.to}`;
const whole = (value: number, currency: string) => `${Math.round(value).toLocaleString("en-US")} ${currency}`;
const STABLECOINS = new Set(["USDT", "USDC"]);
const isRamp = (from: string) => STABLECOINS.has(from);
/** A company that buys payouts instead of being a provider Railor prices. */
const NOT_LISTED = "";

/** Standing rows grouped by corridor, in the order the watch lists them, smallest amount first. */
export function groupStanding<T extends { corridor: string; amount: number }>(rows: T[]): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(row.corridor, [...(groups.get(row.corridor) ?? []), row]);
  return [...groups].map(([corridor, list]) => [corridor, list.sort((a, b) => a.amount - b.amount)]);
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Sunday tells: the company picks itself, its rivals and its corridors once,
 * by clicking, and Sunday reports every day what moved and where it stands.
 */
export function SundayWatchPanel({ company }: { company: string | null }) {
  const [data, setData] = useState<WatchData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async (profile?: string) => {
    try {
      const response = await fetch(`/api/sunday/watch${profile ? `?profile=${profile}` : ""}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load the watch.");
      setData(body as WatchData);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the watch.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (error) return <section className={styles.panel}><p className={styles.muted}>{error}</p></section>;
  if (!data) {
    return (
      <section className={styles.panel} aria-busy="true">
        <p className={styles.muted}><Loader2 size={14} className={styles.spin} /> Loading Sunday watch…</p>
      </section>
    );
  }

  if (editing || !data.watch) {
    return editing ? (
      <WatchEditor
        data={data}
        company={company}
        onProfile={(p) => load(p)}
        onCancel={() => setEditing(false)}
        onSaved={(next) => { setData({ ...data, ...next }); setEditing(false); }}
      />
    ) : (
      <section className={styles.panel}>
        <div className={styles.introRow}>
          <span className={styles.introIcon}><Bell size={18} /></span>
          <div>
            <h2 className={styles.title}>Get told when rivals move</h2>
            <p className={styles.muted}>
              Sunday checks Railor&apos;s daily prices for your corridors and tells you when a rival gets cheaper, takes the lead, or you lose rank.
            </p>
          </div>
        </div>
        <button type="button" className={styles.primary} onClick={() => setEditing(true)} disabled={!data.options.length}>
          {data.options.length ? "Set up my watch" : "No priced corridors yet"}
        </button>
      </section>
    );
  }

  const unread = data.alerts.filter((a) => !a.readAt).length;
  return (
    <section className={styles.panel} aria-label="Sunday watch">
      <header className={styles.head}>
        <div>
          <span className={styles.eyebrow}><Bell size={12} /> Watching daily</span>
          <h2 className={styles.title}>{data.watch.companyName}</h2>
          <p className={styles.muted}>
            {data.watch.corridors.length} corridor{data.watch.corridors.length === 1 ? "" : "s"} · {data.watch.rivals.length || "all"} rival{data.watch.rivals.length === 1 ? "" : "s"} · moves of {data.watch.thresholdBps} bps or more
            {data.watch.emailEnabled ? " · emailed" : ""}
          </p>
        </div>
        <button type="button" className={styles.ghost} onClick={() => setEditing(true)}>Edit</button>
      </header>

      {data.standing.length > 0 && (
        <div className={styles.standingGrid}>
          {groupStanding(data.standing).map(([corridor, rows]) => <StandingCard key={corridor} rows={rows} listed={Boolean(data.watch?.companySlug)} />)}
        </div>
      )}

      <PartnersSection
        watch={data.watch}
        savings={data.savings ?? []}
        options={data.options}
        standing={data.standing}
        onSaved={(watch, savings) => setData({ ...data, watch, savings })}
      />

      <div className={styles.alertsHead}>
        <h3 className={styles.subtitle}>What moved{unread ? <span className={styles.badge}>{unread} new</span> : null}</h3>
        {unread > 0 && (
          <button
            type="button"
            className={styles.link}
            onClick={async () => {
              await fetch("/api/sunday/watch", { method: "POST" });
              setData({ ...data, alerts: data.alerts.map((a) => ({ ...a, readAt: a.readAt ?? new Date().toISOString() })) });
            }}
          >
            Mark all read
          </button>
        )}
      </div>
      {data.alerts.length ? (
        <ul className={styles.alerts}>
          {data.alerts.map((a) => (
            <li key={a.id} className={styles.alert} data-unread={a.readAt ? "false" : "true"} data-kind={a.kind}>
              <span className={styles.alertIcon} aria-hidden>
                {a.kind === "new_leader" ? <Trophy size={15} /> : (a.deltaBps ?? 0) >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
              </span>
              <span className={styles.alertBody}>
                <strong>{a.headline}</strong>
                <span>{a.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>Nothing moved past {data.watch.thresholdBps} bps yet. Sunday checks again after the next daily prices.</p>
      )}

      <footer className={styles.exportRow}>
        <span className={styles.exportLabel}><Download size={13} aria-hidden /> CSV</span>
        <a className={styles.link} href="/api/sunday/watch/export?kind=alerts" download>Alerts</a>
        <a className={styles.link} href="/api/sunday/watch/export?kind=standing" download>Standing</a>
        <a className={styles.link} href="/api/sunday/watch/export?kind=savings" download>Savings</a>
        <span className={styles.exportApi}>
          Or <code>GET /v1/sunday</code> with an <a className={styles.link} href="/app/developers">API key</a>
        </span>
      </footer>
    </section>
  );
}

function StandingCard({ rows, listed }: { rows: Standing[]; listed: boolean }) {
  const first = rows[0]!;
  const lead = rows.some((r) => r.company?.rank === 1);
  return (
    <article className={styles.card} data-lead={lead ? "true" : "false"}>
      <span className={styles.cardTop}>
        <span className={styles.corridor}>{first.corridor}</span>
        <span className={styles.rank}>{first.observedOn}</span>
      </span>
      <ul className={styles.amountRows}>
        {rows.map((s) => (
          <li key={s.amount} className={styles.amountRow}>
            <span className={styles.amountLabel}>{whole(s.amount, s.from)}</span>
            <span className={styles.cardLine}>
              {s.company?.rank === 1 ? (
                <>
                  <strong>#1</strong>
                  {s.headroomBps != null && s.runnerUp ? <> · leads {s.runnerUp.name} by {s.headroomBps} bps</> : null}
                  {s.headroomBps != null && s.headroomBps > 0 && <span className={styles.money}> · room to price {s.headroomBps} bps higher</span>}
                </>
              ) : s.company ? (
                <>
                  <strong>#{s.company.rank}</strong> of {s.providers} · {s.gapBps} bps behind {s.leader.name}
                </>
              ) : (
                <>{s.leader.name} pays most: {money(s.leader.recipient, s.to)}{listed ? " · you weren't priced" : ""}</>
              )}
            </span>
          </li>
        ))}
      </ul>
      {isRamp(first.from) && <span className={styles.cardFoot}>Exchange order books, walked for each size. INR after fees; PHP before fees.</span>}
    </article>
  );
}

function Chip({ on, children, onClick, disabled }: { on: boolean; children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={styles.chip} data-on={on ? "true" : "false"} aria-pressed={on} onClick={onClick} disabled={disabled && !on}>
      {on && <Check size={12} aria-hidden />}
      {children}
    </button>
  );
}

function WatchEditor({
  data,
  company,
  onProfile,
  onCancel,
  onSaved,
}: {
  data: WatchData;
  company: string | null;
  onProfile: (profile: string) => void;
  onCancel: () => void;
  onSaved: (next: Pick<WatchData, "watch" | "standing" | "alerts"> & { savings?: Saving[] }) => void;
}) {
  const providers = useMemo(() => {
    const all = new Map<string, { slug: string; name: string; corridors: number }>();
    for (const option of data.options) {
      for (const p of option.providers) {
        const seen = all.get(p.slug);
        all.set(p.slug, { ...p, corridors: (seen?.corridors ?? 0) + 1 });
      }
    }
    return [...all.values()].sort((a, b) => b.corridors - a.corridors || a.name.localeCompare(b.name));
  }, [data.options]);

  const initialCompany =
    data.watch?.companySlug ??
    providers.find((p) => company && (same(p.name, company) || same(p.slug, company)))?.slug ??
    "";
  const [companySlug, setCompanySlug] = useState(initialCompany);
  const [showAll, setShowAll] = useState(false);
  const corridorsFor = (slug: string) => data.options.filter((o) => o.providers.some((p) => p.slug === slug)).slice(0, 3).map(({ from, to }) => ({ from, to }));
  const [corridors, setCorridors] = useState<Corridor[]>(data.watch?.corridors ?? (initialCompany ? corridorsFor(initialCompany) : []));
  const [rivals, setRivals] = useState<string[]>(data.watch?.rivals ?? []);
  const [threshold, setThreshold] = useState(data.watch?.thresholdBps ?? 10);
  const [emailEnabled, setEmailEnabled] = useState(data.watch?.emailEnabled ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rivalChoices = useMemo(() => {
    const counts = new Map<string, { slug: string; name: string; n: number }>();
    for (const option of data.options) {
      if (!corridors.some((c) => c.from === option.from && c.to === option.to)) continue;
      for (const p of option.providers) {
        if (p.slug === companySlug) continue;
        counts.set(p.slug, { ...p, n: (counts.get(p.slug)?.n ?? 0) + 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [data.options, corridors, companySlug]);

  // Suggest the rivals seen on most of the chosen corridors until the person picks their own.
  useEffect(() => {
    if (data.watch || rivals.length) return;
    setRivals(rivalChoices.slice(0, 4).map((r) => r.slug));
  }, [rivalChoices, data.watch, rivals.length]);

  const [buyer, setBuyer] = useState(data.watch ? data.watch.companySlug === NOT_LISTED : false);
  const chosen = buyer
    ? { slug: NOT_LISTED, name: data.watch?.companyName || data.organization || company || "My company", corridors: 0 }
    : providers.find((p) => p.slug === companySlug);
  const visibleCompanies = showAll ? providers : providers.slice(0, 12);
  const toggleCorridor = (c: Corridor) =>
    setCorridors((list) => (list.some((x) => x.from === c.from && x.to === c.to) ? list.filter((x) => !(x.from === c.from && x.to === c.to)) : [...list, c].slice(0, 6)));

  const save = async () => {
    if (!chosen || !corridors.length) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/sunday/watch", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ companySlug: chosen.slug, companyName: chosen.name, rivals: buyer ? [] : rivals, corridors, profile: data.profile, thresholdBps: threshold, emailEnabled }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save.");
      onSaved(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={styles.panel} aria-label="Set up Sunday watch">
      <header className={styles.head}>
        <div>
          <span className={styles.eyebrow}><Bell size={12} /> Sunday watch</span>
          <h2 className={styles.title}>What should Sunday watch?</h2>
        </div>
        {data.watch && <button type="button" className={styles.ghost} onClick={onCancel}>Cancel</button>}
      </header>

      <div className={styles.step}>
        <span className={styles.stepLabel}>Customers</span>
        <div className={styles.segment} role="radiogroup" aria-label="Customer profile">
          {(["business", "personal"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={data.profile === p} data-on={data.profile === p ? "true" : "false"} onClick={() => onProfile(p)}>
              {p === "business" ? "Business" : "Personal"}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.step}>
        <span className={styles.stepLabel}>Your company</span>
        <div className={styles.chips}>
          {visibleCompanies.map((p) => (
            <Chip
              key={p.slug}
              on={!buyer && p.slug === companySlug}
              onClick={() => {
                setBuyer(false);
                setCompanySlug(p.slug);
                setCorridors(corridorsFor(p.slug));
                setRivals([]);
              }}
            >
              {p.name}
            </Chip>
          ))}
          <Chip
            on={buyer}
            onClick={() => {
              setBuyer(true);
              setCompanySlug(NOT_LISTED);
              setCorridors([]);
              setRivals([]);
            }}
          >
            We buy payouts, not listed
          </Chip>
          {providers.length > 12 && (
            <button type="button" className={styles.link} onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Fewer" : `All ${providers.length}`} <ChevronDown size={12} />
            </button>
          )}
        </div>
      </div>

      {chosen && (
        <>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Corridors <small>up to 6</small></span>
            <div className={styles.chips}>
              {data.options
                .filter((o) => buyer || o.providers.some((p) => p.slug === chosen.slug))
                .map((o) => (
                  <Chip key={label(o)} on={corridors.some((c) => c.from === o.from && c.to === o.to)} onClick={() => toggleCorridor({ from: o.from, to: o.to })} disabled={corridors.length >= 6}>
                    {label(o)}
                  </Chip>
                ))}
            </div>
          </div>

          {!buyer && <div className={styles.step}>
            <span className={styles.stepLabel}>Rivals <small>none picked = everyone</small></span>
            <div className={styles.chips}>
              {rivalChoices.map((r) => (
                <Chip
                  key={r.slug}
                  on={rivals.includes(r.slug)}
                  onClick={() => setRivals((list) => (list.includes(r.slug) ? list.filter((x) => x !== r.slug) : [...list, r.slug].slice(0, 8)))}
                  disabled={rivals.length >= 8}
                >
                  {r.name}
                </Chip>
              ))}
            </div>
          </div>}

          <div className={styles.step}>
            <span className={styles.stepLabel}>Tell me about moves of</span>
            <div className={styles.segment} role="radiogroup" aria-label="Smallest move to report">
              {data.thresholds.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={threshold === t} data-on={threshold === t ? "true" : "false"} onClick={() => setThreshold(t)}>
                  {t} bps+
                </button>
              ))}
            </div>
          </div>

          <button type="button" className={styles.toggle} aria-pressed={emailEnabled} data-on={emailEnabled ? "true" : "false"} onClick={() => setEmailEnabled((v) => !v)}>
            {emailEnabled ? <Mail size={15} /> : <BellOff size={15} />}
            <span>{emailEnabled ? "Email me each morning something moves" : "Show alerts here only"}</span>
          </button>
        </>
      )}

      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={!chosen || !corridors.length || saving} onClick={save}>
          {saving ? <Loader2 size={14} className={styles.spin} /> : null}
          {data.watch ? "Save watch" : "Start watching"}
        </button>
        {data.watch && (
          <button
            type="button"
            className={styles.danger}
            onClick={async () => {
              await fetch("/api/sunday/watch", { method: "DELETE" });
              onSaved({ watch: null, standing: [], alerts: data.alerts });
            }}
          >
            Stop watching
          </button>
        )}
      </div>
    </section>
  );
}

const FEE_CHOICES = [0, 25, 50, 100];
const MARKUP_CHOICES = [0, 25, 50, 100, 200];
const FIXED_CHOICES = [0, 5, 15, 30];
const VOLUME_CHOICES = [100_000, 1_000_000, 10_000_000, 50_000_000];
const pct = (bps: number) => (bps === 0 ? "None" : `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`);
const short = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000}M` : n >= 1_000 ? `${n / 1_000}k` : String(n));

/**
 * What the company pays its own payout partners, entered by clicking presets,
 * and what moving that volume to the cheapest public price would save.
 */
function PartnersSection({
  watch,
  savings,
  options,
  standing,
  onSaved,
}: {
  watch: Watch;
  savings: Saving[];
  options: Option[];
  standing: Standing[];
  onSaved: (watch: Watch, savings: Saving[]) => void;
}) {
  const partners = watch.partners ?? [];
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partner>(() => ({
    from: watch.corridors[0]?.from ?? "USD",
    to: watch.corridors[0]?.to ?? "INR",
    name: "",
    feeBps: 50,
    fxMarkupBps: 50,
    fixedFee: 0,
    monthlyVolume: 1_000_000,
    typicalAmount: 10_000,
  }));

  const corridorChoices = useMemo(() => {
    const watched = watch.corridors.map(label);
    const rest = options.map(label).filter((l) => !watched.includes(l));
    return [...watched, ...rest].slice(0, 12);
  }, [watch.corridors, options]);
  const providersOn = options.find((o) => o.from === draft.from && o.to === draft.to)?.providers ?? [];
  const sizes = [...new Set(standing.filter((s) => s.from === draft.from && s.to === draft.to).map((s) => s.amount))].sort((a, b) => a - b);
  const sizeChoices = sizes.length ? sizes : [1_000, 10_000, 100_000];

  const persist = async (next: Partner[]) => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/sunday/watch", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ partners: next }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save.");
      onSaved(body.watch, body.savings);
      setAdding(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const savingFor = (p: Partner) => savings.find((s) => s.partner === p.name && s.corridor === label(p));
  const total = savings.filter((s) => s.savingBps > 0).reduce((sum, s) => sum + s.annualSaving, 0);
  const currencies = new Set(savings.filter((s) => s.savingBps > 0).map((s) => s.from));

  return (
    <div className={styles.partners}>
      <div className={styles.alertsHead}>
        <h3 className={styles.subtitle}><PiggyBank size={15} aria-hidden /> Your payout partners</h3>
        {!adding && partners.length < 12 && (
          <button type="button" className={styles.link} onClick={() => setAdding(true)}><Plus size={12} /> Add partner</button>
        )}
      </div>
      {!partners.length && !adding && (
        <p className={styles.muted}>Add what your payout partners charge, and Sunday shows what moving that volume to the cheapest price it checked would save.</p>
      )}
      {total > 0 && currencies.size === 1 && (
        <p className={styles.savingTotal}>Up to <strong>{whole(total, [...currencies][0]!)}</strong> a year against today&apos;s cheapest public prices.</p>
      )}
      {partners.length > 0 && (
        <ul className={styles.alerts}>
          {partners.map((p, i) => {
            const s = savingFor(p);
            return (
              <li key={`${p.name}-${label(p)}-${i}`} className={styles.alert} data-kind={s && s.savingBps > 0 ? "saving" : "ok"}>
                <span className={styles.alertBody}>
                  <strong>{p.name} on {label(p)}</strong>
                  <span>
                    {!s
                      ? "No priced data for this corridor yet."
                      : s.savingBps > 0
                        ? <>Costs {s.partnerBps} bps; {s.best.name} costs {s.best.bps} bps at {whole(s.pricedAmount, s.from)}. Moving {whole(p.monthlyVolume, p.from)} a month saves about <strong className={styles.money}>{whole(s.monthlySaving, s.from)} a month</strong> ({whole(s.annualSaving, s.from)} a year).</>
                        : <>Costs {s.partnerBps} bps, {Math.abs(s.savingBps)} bps less than the cheapest public price ({s.best.name}, {s.best.bps} bps). Keep it.</>}
                  </span>
                </span>
                <button type="button" className={styles.iconBtn} aria-label={`Remove ${p.name} on ${label(p)}`} disabled={saving} onClick={() => persist(partners.filter((_, j) => j !== i))}>
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {adding && (
        <div className={styles.partnerForm}>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Corridor</span>
            <div className={styles.chips}>
              {corridorChoices.map((l) => {
                const [from, to] = l.split("→") as [string, string];
                return <Chip key={l} on={draft.from === from && draft.to === to} onClick={() => setDraft({ ...draft, from, to, name: "" })}>{l}</Chip>;
              })}
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Partner</span>
            <div className={styles.chips}>
              {[...providersOn.map((p) => p.name).slice(0, 10), "My bank", "Other partner"].map((name) => (
                <Chip key={name} on={draft.name === name} onClick={() => setDraft({ ...draft, name })}>{name}</Chip>
              ))}
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Fee <small>% of the amount</small></span>
            <div className={styles.segment} role="radiogroup" aria-label="Partner fee">
              {FEE_CHOICES.map((v) => <button key={v} type="button" role="radio" aria-checked={draft.feeBps === v} data-on={draft.feeBps === v ? "true" : "false"} onClick={() => setDraft({ ...draft, feeBps: v })}>{pct(v)}</button>)}
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepLabel}>FX markup <small>over mid-market</small></span>
            <div className={styles.segment} role="radiogroup" aria-label="Partner FX markup">
              {MARKUP_CHOICES.map((v) => <button key={v} type="button" role="radio" aria-checked={draft.fxMarkupBps === v} data-on={draft.fxMarkupBps === v ? "true" : "false"} onClick={() => setDraft({ ...draft, fxMarkupBps: v })}>{pct(v)}</button>)}
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Flat fee <small>per transfer, {draft.from}</small></span>
            <div className={styles.segment} role="radiogroup" aria-label="Partner flat fee">
              {FIXED_CHOICES.map((v) => <button key={v} type="button" role="radio" aria-checked={draft.fixedFee === v} data-on={draft.fixedFee === v ? "true" : "false"} onClick={() => setDraft({ ...draft, fixedFee: v })}>{v === 0 ? "None" : v}</button>)}
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Typical transfer <small>{draft.from}</small></span>
            <div className={styles.segment} role="radiogroup" aria-label="Typical transfer">
              {sizeChoices.map((v) => <button key={v} type="button" role="radio" aria-checked={draft.typicalAmount === v} data-on={draft.typicalAmount === v ? "true" : "false"} onClick={() => setDraft({ ...draft, typicalAmount: v })}>{short(v)}</button>)}
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepLabel}>Monthly volume <small>{draft.from}</small></span>
            <div className={styles.segment} role="radiogroup" aria-label="Monthly volume">
              {VOLUME_CHOICES.map((v) => <button key={v} type="button" role="radio" aria-checked={draft.monthlyVolume === v} data-on={draft.monthlyVolume === v ? "true" : "false"} onClick={() => setDraft({ ...draft, monthlyVolume: v })}>{short(v)}</button>)}
            </div>
          </div>
          {error && <p className={styles.error}>{error}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={!draft.name || saving} onClick={() => persist([...partners, draft])}>
              {saving ? <Loader2 size={14} className={styles.spin} /> : null}
              Show my saving
            </button>
            <button type="button" className={styles.ghost} onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The corridors a brief checked, read from its table labels ("USD→INR · $2,000"). */
export function corridorsFromBrief(labels: string[]): Corridor[] {
  const out: Corridor[] = [];
  for (const text of labels) {
    const match = /\b([A-Z]{3})\s*(?:→|->|to)\s*([A-Z]{3})\b/.exec(text);
    if (!match) continue;
    const c = { from: match[1]!, to: match[2]! };
    if (!out.some((x) => x.from === c.from && x.to === c.to)) out.push(c);
  }
  return out.slice(0, 6);
}

/**
 * One click under a Sunday brief: keep watching this company, these rivals and
 * these corridors every day. Shown only when the brief named the company.
 */
export function WatchFromBrief({
  brief,
}: {
  brief: { company: string | null; companySlug?: string | null; corridors: Array<{ corridor: string }>; competitors: Array<{ slug?: string | null }> };
}) {
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const corridors = corridorsFromBrief(brief.corridors.map((c) => c.corridor));
  if (!brief.company || !brief.companySlug || !corridors.length) return null;
  const rivals = brief.competitors.map((c) => c.slug).filter((s): s is string => Boolean(s));
  const save = async () => {
    setState("saving");
    try {
      const response = await fetch("/api/sunday/watch", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          companySlug: brief.companySlug,
          companyName: brief.company,
          rivals,
          corridors,
          profile: "business",
          thresholdBps: 10,
          emailEnabled: true,
        }),
      });
      setState(response.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };
  return (
    <div className={styles.briefWatch}>
      <span className={styles.briefWatchText}>
        <Bell size={14} aria-hidden />
        {state === "done"
          ? `Sunday now watches ${brief.company} on ${corridors.map(label).join(", ")} and tells you each morning something moves.`
          : `Get told when ${rivals.length ? "these rivals" : "a rival"} move on ${corridors.map(label).join(", ")}.`}
      </span>
      {state !== "done" && (
        <button type="button" className={styles.primary} onClick={save} disabled={state === "saving"}>
          {state === "saving" ? <Loader2 size={14} className={styles.spin} /> : <Bell size={14} />}
          {state === "error" ? "Try again" : "Watch these daily"}
        </button>
      )}
    </div>
  );
}
