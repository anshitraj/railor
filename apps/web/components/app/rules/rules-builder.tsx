"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Button, SmartPicker, type PickerOption } from "@railor/ui";
import { PolicyRules } from "@railor/types";
import { Check, ChevronDown, Gauge, Landmark, ShieldCheck, UserCheck } from "lucide-react";
import { CurrencyLogo } from "../../marketing/currency-logo";
import { NetworkLogo } from "../../marketing/network-logo";
import { useCommand } from "../control-forms";
import { ResultNotice } from "../form-kit";
import { IntentBuilder, defaultIntentDraft, intentFromDraft, missingIntentFields, type IntentDraft, type IntentOptions } from "../intent-builder";
import { RULE_TEMPLATES, SWITCH_RULES, applyRuleTemplate, listRule, matchingTemplate, numberRule, parsePolicyRules, ruleSentences, type DraftRules, type RuleTemplateId } from "../policy-setup";
import { ProviderLogo } from "../provider-logo";
import { Panel } from "./panel";
import styles from "./rules.module.css";

const order = (i: number) => ({ "--i": i }) as CSSProperties;
const providerMark = (option: PickerOption) => <ProviderLogo slug={option.value} name={option.label} size={18} />;
const assetMark = (option: PickerOption) => <CurrencyLogo symbol={option.value} size={16} />;
const networkMark = (option: PickerOption) => <NetworkLogo slug={option.value} size={16} />;

interface NumberConfig { start: number; presets: Array<[value: number, label: string]>; factor: number; unit?: string; label: string; integer?: boolean; allowZero?: boolean }
const NUMBERS: Record<string, NumberConfig> = {
  humanApprovalAboveAmount: { start: 10000, presets: [[1000, "1,000"], [10000, "10,000"], [100000, "100,000"]], factor: 1, label: "Approval amount" },
  maximumEvidenceAgeHours: { start: 168, presets: [[24, "1 day"], [72, "3 days"], [168, "7 days"], [720, "30 days"]], factor: 24, unit: "days", label: "Maximum age in days", integer: true },
  maximumKnownCostBps: { start: 100, presets: [[25, "0.25%"], [50, "0.5%"], [100, "1%"], [200, "2%"]], factor: 100, unit: "%", label: "Maximum fee in percent", allowZero: true },
  maximumEtaMinutes: { start: 60, presets: [[15, "15 minutes"], [60, "1 hour"], [1440, "1 day"]], factor: 60, unit: "hours", label: "Maximum delivery time in hours" },
};

function RuleRow({ title, hint, on, onToggle, disabled, children }: { title: string; hint: string; on: boolean; onToggle: (next: boolean) => void; disabled: boolean; children?: React.ReactNode }) {
  const id = useId();
  return (
    <div className={styles.rule} data-on={on}>
      <div className={styles.ruleHead} onClick={() => { if (!disabled) onToggle(!on); }}>
        <div><span id={`${id}-title`} className={styles.ruleTitle}>{title}</span><span id={`${id}-hint`} className={styles.ruleHint}>{hint}</span></div>
        <button type="button" role="switch" aria-checked={on} aria-labelledby={`${id}-title`} aria-describedby={`${id}-hint`} disabled={disabled} className={styles.switch} data-press="off" />
      </div>
      {children ? <Panel open={on}>{children}</Panel> : null}
    </div>
  );
}

/** One-click amounts with a field for anything else. An empty or invalid field reports `undefined`. */
function NumberControl({ config, value, onChange }: { config: NumberConfig; value: number | undefined; onChange: (next: number | undefined) => void }) {
  const read = (text: string) => {
    const scaled = Number(text) * config.factor;
    const number = config.integer ? Math.round(scaled) : Math.round(scaled * 1e6) / 1e6;
    return text.trim() && Number.isFinite(number) && (config.allowZero ? number >= 0 : number > 0) ? number : undefined;
  };
  const show = (number: number) => String(Number((number / config.factor).toFixed(6)));
  const [raw, setRaw] = useState(value === undefined ? "" : show(value));
  // A template or the JSON editor can change the value from outside this field.
  useEffect(() => { if (value !== undefined && read(raw) !== value) setRaw(show(value)); }, [value]);
  return (
    <div className={styles.controls}>
      {config.presets.map(([preset, label]) => (
        <button key={preset} type="button" className={styles.chip} aria-pressed={value === preset} onClick={() => { setRaw(show(preset)); onChange(preset); }}>{label}</button>
      ))}
      <label className={styles.number} data-invalid={value === undefined}>
        <input type="number" inputMode="decimal" min={0} step="any" placeholder="Other" aria-label={config.label} aria-invalid={value === undefined} value={raw} onChange={(event) => { setRaw(event.target.value); onChange(read(event.target.value)); }} />
        {config.unit}
      </label>
    </div>
  );
}

interface SimulationSummary {
  allowedUnderA: string[]; allowedUnderB: string[]; blockedUnderA: string[]; blockedUnderB: string[];
  recommendedProviderA: string | null; recommendedProviderB: string | null; recommendationChanged: boolean; rulesResponsibleForChanges: string[];
}

function SimulationResult({ result, nameOf }: { result: SimulationSummary; nameOf: (slug: string) => string }) {
  const newlyBlocked = result.blockedUnderB.filter((slug) => !result.blockedUnderA.includes(slug));
  const newlyAllowed = result.allowedUnderB.filter((slug) => !result.allowedUnderA.includes(slug));
  const pick = (slug: string | null) => (slug ? nameOf(slug) : "none");
  return (
    <ResultNotice tone={result.recommendationChanged ? "warn" : "good"} title={result.recommendationChanged ? "These rules change the recommended provider" : "Same recommended provider"} raw={result}>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt className="text-[12.5px] font-semibold text-[var(--color-muted)]">Before</dt><dd>{pick(result.recommendedProviderA)} · {result.allowedUnderA.length} allowed / {result.blockedUnderA.length} blocked</dd></div>
        <div><dt className="text-[12.5px] font-semibold text-[var(--color-muted)]">With these rules</dt><dd>{pick(result.recommendedProviderB)} · {result.allowedUnderB.length} allowed / {result.blockedUnderB.length} blocked</dd></div>
      </dl>
      {newlyBlocked.length ? <p className="mt-2">Newly blocked: {newlyBlocked.map(nameOf).join(", ")}</p> : null}
      {newlyAllowed.length ? <p className="mt-1">Newly allowed: {newlyAllowed.map(nameOf).join(", ")}</p> : null}
      {result.rulesResponsibleForChanges.length ? <p className="mt-1">Rules responsible: {result.rulesResponsibleForChanges.join(", ")}</p> : null}
    </ResultNotice>
  );
}

/** Company rules on one page: pick a template, switch rules on or off, read them back in plain words, save. */
export function RulesBuilder({
  policyId, initialRules = {}, initialName = "Company rules", canEdit, providers, options, entityCountry,
}: {
  policyId?: string; initialRules?: DraftRules; initialName?: string; canEdit: boolean;
  providers: Array<{ slug: string; name: string }>; options: IntentOptions; entityCountry?: string;
}) {
  const [name, setName] = useState(initialName);
  const [rules, setRules] = useState<DraftRules>(() => PolicyRules.parse(initialRules));
  const [blank, setBlank] = useState<ReadonlySet<string>>(new Set());
  const [openLists, setOpenLists] = useState<ReadonlySet<string>>(new Set());
  const [more, setMore] = useState(false);
  const [advanced, setAdvanced] = useState("");
  const [advancedError, setAdvancedError] = useState("");
  const [intent, setIntent] = useState<IntentDraft>(() => defaultIntentDraft(entityCountry));
  const [simulation, setSimulation] = useState<SimulationSummary | null>(null);
  const [saved, setSaved] = useState<{ print: string; on: boolean } | null>(null);
  const nameId = useId();
  const moreId = useId();
  const c = useCommand();
  const sim = useCommand();

  const validation = PolicyRules.safeParse(rules);
  const print = JSON.stringify(validation.success ? validation.data : rules);
  const dirty = print !== JSON.stringify(PolicyRules.parse(initialRules));
  const simulationInput = JSON.stringify({ rules, intent });
  const currentSimulationInput = useRef(simulationInput);
  currentSimulationInput.current = simulationInput;
  useEffect(() => { setSimulation(null); sim.setError(""); }, [simulationInput]); // A comparison is valid only for the inputs it evaluated.

  const providerOptions: PickerOption[] = providers.map((provider) => ({ value: provider.slug, label: provider.name }));
  const nameOf = (slug: string) => providers.find((provider) => provider.slug === slug)?.name ?? slug;
  const sentences = ruleSentences(rules, nameOf);
  const template = blank.size ? null : matchingTemplate(rules);
  const mark = (set: ReadonlySet<string>, key: string, present: boolean) => { const next = new Set(set); if (present) next.add(key); else next.delete(key); return next; };
  const update = (key: string, value: unknown) => setRules((previous) => {
    const next = { ...previous, [key]: value };
    if (value === undefined) delete next[key];
    return next;
  });
  const setNumber = (key: string, value: number | undefined) => { update(key, value); setBlank((previous) => mark(previous, key, value === undefined)); };
  const toggleNumber = (key: string, on: boolean) => { update(key, on ? NUMBERS[key]!.start : undefined); setBlank((previous) => mark(previous, key, false)); };
  const toggleList = (key: string, on: boolean) => { if (!on) update(key, undefined); setOpenLists((previous) => mark(previous, key, on)); };
  const chooseTemplate = (id: RuleTemplateId) => { setRules((previous) => applyRuleTemplate(previous, id)); setBlank(new Set()); };

  const numberRow = (key: string, title: string, hint: string, note?: string) => {
    const value = numberRule(rules, key);
    return (
      <RuleRow title={title} hint={hint} on={value !== undefined || blank.has(key)} onToggle={(on) => toggleNumber(key, on)} disabled={!canEdit}>
        <NumberControl config={NUMBERS[key]!} value={value} onChange={(next) => setNumber(key, next)} />
        {blank.has(key) ? <p className={`${styles.note} ${styles.error}`} role="alert">Enter a number{NUMBERS[key]!.allowZero ? "" : " greater than zero"}, or switch this rule off.</p> : null}
        {note ? <p className={styles.note}>{note}</p> : null}
      </RuleRow>
    );
  };
  const switchRows = (group: "safety" | "providers") => SWITCH_RULES.filter((rule) => rule.group === group).map((rule) => (
    <RuleRow key={rule.key} title={rule.title} hint={rule.hint} on={rules[rule.key] === true} onToggle={(on) => update(rule.key, on)} disabled={!canEdit} />
  ));
  const listRow = (key: string, title: string, hint: string, choices: PickerOption[], renderMark: (option: PickerOption) => React.ReactNode, placeholder: string) => {
    const values = listRule(rules, key);
    return (
      <RuleRow title={title} hint={hint} on={values.length > 0 || openLists.has(key)} onToggle={(on) => toggleList(key, on)} disabled={!canEdit}>
        <div className={styles.pickerWrap}>
          <SmartPicker multiple renderMark={renderMark} options={choices} value={values} onChange={(next) => update(key, next.length ? next : undefined)} placeholder={placeholder} suggestionCount={5} />
          {values.length ? null : <p className={styles.note}>Nothing chosen yet, so this rule isn&apos;t doing anything.</p>}
        </div>
      </RuleRow>
    );
  };

  const problem = !name.trim() && !policyId ? "Give your rules a name." : blank.size ? "Finish the rules marked in red." : !validation.success ? "Check your rules before saving." : "";
  const busy = c.pending || sim.pending;
  const idle = Boolean(policyId) && !dirty;
  const save = (activate: boolean) => {
    if (!validation.success || problem) return;
    setSaved({ print, on: activate });
    c.run(policyId ? { action: "version_policy", policyId, rules: validation.data, activate } : { action: "create_policy", name: name.trim(), rules: validation.data, activate });
  };

  return (
    <div className={styles.builder}>
      <div className={styles.builderMain}>
        <div className={styles.reveal}>
          <div className={styles.sectionHead}><h2>Start from a template</h2><p>You can change anything below.</p></div>
          <div className={styles.templates}>
            {RULE_TEMPLATES.map((item) => (
              <button key={item.id} type="button" className={styles.template} aria-pressed={template === item.id} disabled={!canEdit} data-press="off" onClick={() => chooseTemplate(item.id)}>
                {template === item.id ? <span className={styles.picked}><Check size={13} strokeWidth={3} aria-hidden /></span> : null}
                <span className={styles.templateName}>{item.name}{item.tag ? <span className={styles.tag}>{item.tag}</span> : null}</span>
                <span className={styles.templateSummary}>{item.summary}</span>
                <span className={styles.templatePoints}>{item.points.map((point) => <span key={point}><Check size={12} strokeWidth={3} aria-hidden />{point}</span>)}</span>
              </button>
            ))}
          </div>
        </div>

        <section className={`${styles.group} ${styles.reveal}`} style={order(1)}>
          <div className={styles.groupHead}><span className={styles.groupIcon}><UserCheck size={17} aria-hidden /></span><div><h3>Approvals</h3><p>Put a second person on large payments.</p></div></div>
          {numberRow("humanApprovalAboveAmount", "Ask a teammate to approve large payments", "Payments above this amount wait in Needs review until an owner or admin approves.", "Counted in the currency you pay with. Railor does not convert it.")}
        </section>

        <section className={`${styles.group} ${styles.reveal}`} style={order(2)}>
          <div className={styles.groupHead}><span className={styles.groupIcon}><ShieldCheck size={17} aria-hidden /></span><div><h3>Safety checks</h3><p>What a route must prove before it can pass.</p></div></div>
          {switchRows("safety")}
          {numberRow("maximumEvidenceAgeHours", "Only trust recent route information", "What Railor knows about a route must be newer than this. Older information fails.")}
        </section>

        <section className={`${styles.group} ${styles.reveal}`} style={order(3)}>
          <div className={styles.groupHead}><span className={styles.groupIcon}><Gauge size={17} aria-hidden /></span><div><h3>Cost and speed</h3><p>Limits on what a payment may cost and how long it may take.</p></div></div>
          {numberRow("maximumKnownCostBps", "Block expensive routes", "Routes with a fee above this share of the payment are blocked.", "Needs a live price with known fees. Routes without one can't pass.")}
          {numberRow("maximumEtaMinutes", "Block slow routes", "Routes that take longer than this to arrive are blocked.", "Needs a live price with a delivery estimate. Routes without one can't pass.")}
        </section>

        <section className={`${styles.group} ${styles.reveal}`} style={order(4)}>
          <div className={styles.groupHead}><span className={styles.groupIcon}><Landmark size={17} aria-hidden /></span><div><h3>Providers</h3><p>Which providers Railor may use.</p></div></div>
          {switchRows("providers")}
          {listRow("providerAllowlist", "Only allow certain providers", "Leave this off to consider every provider that passes your other rules.", providerOptions, providerMark, "Search providers…")}
          {listRow("providerDenylist", "Never use certain providers", "These are blocked even if they pass every other rule.", providerOptions, providerMark, "Search providers…")}
        </section>

        <section className={`${styles.group} ${styles.reveal}`} style={order(5)}>
          <button type="button" className={styles.moreButton} aria-expanded={more} aria-controls={moreId} data-press="off" onClick={() => {
            if (!more) { setAdvanced(JSON.stringify(rules, null, 2)); setAdvancedError(""); }
            setMore(!more);
          }}>
            <span>More options<small>Stablecoin limits, a test payment and the JSON editor</small></span>
            <ChevronDown size={18} aria-hidden />
          </button>
          <Panel open={more} id={moreId}>
            {listRow("allowedAssets", "Only allow certain digital assets", "For stablecoin payments. This does not limit regular currencies.", options.assets, assetMark, "Search assets…")}
            {listRow("allowedNetworks", "Only allow certain networks", "The blockchain networks a stablecoin payment may use.", options.networks, networkMark, "Search networks…")}
            <div className={styles.rule}>
              <span className={styles.ruleTitle}>Try these rules on a sample payment</span>
              <span className={styles.ruleHint}>See which providers pass before and after your changes. Nothing is sent.</span>
              <div className="mt-4 space-y-4">
                <IntentBuilder value={intent} onChange={setIntent} options={options} detectedEntity={entityCountry} />
                <Button type="button" variant="secondary" disabled={sim.pending || !validation.success || missingIntentFields(intent).length > 0} onClick={() => {
                  const evaluated = simulationInput;
                  sim.run({ action: "simulate", intent: intentFromDraft(intent), baseline: initialRules, rules }, (data) => {
                    if (currentSimulationInput.current === evaluated) setSimulation(data as SimulationSummary);
                  });
                }}>{sim.pending ? "Testing…" : "Run the test"}</Button>
                {missingIntentFields(intent).length > 0 ? <p className={styles.small}>Still needed: {missingIntentFields(intent).join(", ")}.</p> : null}
                {sim.error ? <p role="alert" className={styles.error}>{sim.error}</p> : null}
                {simulation ? <SimulationResult result={simulation} nameOf={nameOf} /> : null}
              </div>
            </div>
            <div className={styles.rule}>
              <label className={styles.ruleTitle}>Edit as JSON
                <textarea rows={9} spellCheck={false} value={advanced} disabled={!canEdit} onChange={(event) => setAdvanced(event.target.value)} className="product-field font-mono" />
              </label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" size="sm" disabled={!canEdit} onClick={() => {
                  const result = parsePolicyRules(advanced);
                  if (result.error) { setAdvancedError(result.error); return; }
                  setRules(result.rules!); setBlank(new Set()); setAdvancedError("");
                }}>Apply JSON</Button>
                {advancedError ? <p role="alert" className={styles.error}>{advancedError}</p> : null}
              </div>
            </div>
          </Panel>
        </section>
      </div>

      <aside className={`${styles.summary} ${styles.reveal}`} style={order(2)} aria-label="Summary">
        {policyId ? null : (
          <div className={styles.nameField}>
            <label htmlFor={nameId}>Name</label>
            <input id={nameId} autoComplete="off" maxLength={120} value={name} disabled={!canEdit} onChange={(event) => setName(event.target.value)} placeholder="e.g. Supplier payments" />
          </div>
        )}
        <div>
          <h3>Your rules in plain words</h3>
          {sentences.length
            ? <ul className={`${styles.sentences} mt-3`}>{sentences.map((sentence) => <li key={sentence}><Check size={15} strokeWidth={2.6} aria-hidden />{sentence}</li>)}</ul>
            : <p className={`${styles.none} mt-2`}>No rules are on yet. Switch one on, or pick a template.</p>}
        </div>
        <div className={styles.saveRow}>
          <Button type="button" disabled={busy || !canEdit || idle || Boolean(problem)} onClick={() => save(true)}>{c.pending && saved?.on ? "Saving…" : "Save and turn on"}</Button>
          <Button type="button" variant="secondary" disabled={busy || !canEdit || idle || Boolean(problem)} onClick={() => save(false)}>{c.pending && !saved?.on ? "Saving…" : "Save as draft"}</Button>
          {c.error ? <p role="alert" className={styles.error}>{c.error}</p> : null}
          {!c.error && !c.pending && c.data !== undefined && saved?.print === print
            ? <p role="status" className={styles.saved}><Check size={16} strokeWidth={3} aria-hidden />{saved.on ? "Saved and turned on" : "Draft saved. It is not on yet."}</p> : null}
          {!canEdit ? <p className={styles.small}>Only owners and admins can change rules.</p>
            : problem ? <p className={styles.small}>{problem}</p>
            : idle ? <p className={styles.small}>Change a rule to save a new version.</p>
            : <p className={styles.small}>{policyId ? "Turning this on replaces the current rules. Payments already checked or waiting for approval will need to be checked again." : "Rules apply to new checks from the moment you turn them on. Nothing is sent."}</p>}
        </div>
      </aside>
    </div>
  );
}
