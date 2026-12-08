"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useModalFocus } from "@railor/ui";
import { ArrowRight, Building2, Check, ChevronRight, Clock3, Copy, Download, FileText, Loader2, Plus, Users, X } from "lucide-react";
import type { InvoiceDraft } from "@railor/core";
import type { FreelancerInvoice, InvoiceRouting, InvoiceSettlementView } from "../../lib/freelancer";
import { DocumentUpload } from "./invoice-document-upload";
import { InvoiceSettlement } from "./invoice-settlement";
import { toast } from "../toast";
import { PAY_METHODS, PayMethodSelect, type PayMethod } from "../price/pay-method-select";
import { FreelancerReceivingRoutes } from "./freelancer-receiving-routes";
import styles from "./freelancer-workspace.module.css";


type Option = { value: string; label: string };
const inputClass = styles.input;
const buttonClass = styles.primary;
const secondaryClass = styles.secondary;
const panelClass = styles.panel;
const statusLabel = (status: string) => status === "recorded_paid" ? "Paid · recorded manually" : status === "partially_paid" ? "Partially paid · manual" : "Awaiting payment";
function displayMoney(value: string, currency: string) {
  const decimals = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return `${Number(value).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${currency}`;
}
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="grid gap-1.5 text-[12px] font-medium text-[var(--color-muted)]"><span>{label}</span>{children}</label>; }
function Select({ options, value, onChange, label }: { options: Option[]; value: string; onChange: (value: string) => void; label: string }) { return <Field label={label}><select required className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Choose…</option>{options.map((o) => <option value={o.value} key={o.value}>{o.label}</option>)}</select></Field>; }
async function api(payload: unknown) {
  const response = await fetch("/api/freelancer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed. Try again.");
  return result;
}

type Prefill = { amount?: string; currency?: string; paymentMethod?: PayMethod } | null;

export function FreelancerWorkspace({ initialInvoices, countries, currencies, country, settlementCurrency, canWrite, aiEnabled, sharedDemo, prefill = null }: { initialInvoices: FreelancerInvoice[]; countries: Option[]; currencies: Option[]; country: string; settlementCurrency: string; canWrite: boolean; aiEnabled: boolean; sharedDemo: boolean; prefill?: Prefill }) {
  const fresh = (): InvoiceDraft => ({ invoiceNumber: "", clientName: "", clientCountry: "", accountCountry: country, currency: "USD", amount: "", settlementCurrency, dueDate: null, profile: "freelancer", purpose: "services" });
  const [invoices, setInvoices] = useState(initialInvoices);
  // A price check can hand over its amount and currency; the invoice itself still wins once read.
  const [draft, setDraft] = useState<InvoiceDraft>(() => ({ ...fresh(), ...(prefill?.amount ? { amount: prefill.amount } : {}), ...(prefill?.currency ? { currency: prefill.currency } : {}) }));
  const [carried, setCarried] = useState<Prefill>(prefill);
  const [payMethod, setPayMethod] = useState<PayMethod>(prefill?.paymentMethod ?? "local_bank");
  const [selected, setSelected] = useState<string | null>(null);
  const [routing, setRouting] = useState<InvoiceRouting | null>(null);
  const [view, setView] = useState<InvoiceSettlementView | null>(null);
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState("");
  const [copied, setCopied] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const invoice = invoices.find((i) => i.id === selected) ?? null;
  const working = busy || extracting;
  const locked = working || !canWrite;
  useEffect(() => {
    if (!routing) return;
    const panel = document.getElementById("freelancer-receiving-routes");
    if (panel && (panel.getBoundingClientRect().top < 72 || panel.getBoundingClientRect().top > window.innerHeight - 120)) panel.scrollIntoView({ block: "start" });
  }, [routing]);
  function field<K extends keyof InvoiceDraft>(key: K, value: InvoiceDraft[K]) { setDraft((d) => ({ ...d, [key]: value })); }
  async function refresh() {
    const response = await fetch("/api/freelancer");
    const result = await response.json(); if (!response.ok) throw new Error(result.error);
    setInvoices(result.invoices);
  }
  async function loadView(id: string) {
    const response = await fetch(`/api/freelancer?id=${id}`);
    const data = await response.json(); if (!response.ok) throw new Error(data.error);
    setView(data);
  }
  useEffect(() => {
    let current = true;
    setView(null);
    if (selected) fetch(`/api/freelancer?id=${selected}`).then(async (r) => { const data = await r.json(); if (!r.ok) throw new Error(data.error); if (current) setView(data); }).catch((e) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [selected]);
  async function compare(id: string, method: PayMethod = payMethod) {
    const result = await api({ action: "route", id, paymentMethod: method }); setRouting(result.routing);
    setProvider(result.routing.candidates.find((r: { providerSlug: string }) => r.providerSlug === result.routing.recommendedSlug)?.providerName ?? "");
    // The recommended price is now saved as this invoice's quote.
    await loadView(id).catch(() => undefined);
  }
  /** Picking a route card also picks the quote the bank credit will be judged against. */
  function selectRoute(name: string) {
    setProvider(name);
    const row = routing?.candidates.find((candidate) => candidate.providerName === name);
    if (!invoice || !routing?.checkId || !row) return;
    api({ action: "choose", id: invoice.id, checkId: routing.checkId, providerSlug: row.providerSlug })
      .then((result) => setView((current) => current ? { ...current, quote: result.quote } : current))
      .catch((e) => { if (row.recipientAmount !== null) toast.error("Couldn’t lock that quote", e instanceof Error ? e.message : undefined); });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    const reviewedDate = String(new FormData(event.currentTarget as HTMLFormElement).get("dueDate") ?? "") || null;
    setBusy(true); setError("");
    try {
      const result = await api({ action: "save", draft: { ...draft, dueDate: reviewedDate } });
      setInvoices((items) => [{ ...result.invoice, status: "awaiting_payment", covered: "0", outstanding: result.invoice.amount }, ...items]);
      setSelected(result.invoice.id); setRouting(null); setManualOpen(false);
      await refresh();
      await compare(result.invoice.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function reroute() {
    if (!invoice) return; setBusy(true); setError(""); setRouting(null);
    try { await compare(invoice.id); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function recorded(next: InvoiceSettlementView) {
    setView(next); setRouting(null);
    try { await refresh(); } catch (e) { setError((e as Error).message); }
  }
  const requestText = invoice ? `Hi ${invoice.clientName},\n\nPlease arrange payment for invoice ${invoice.invoiceNumber}: ${invoice.outstanding} ${invoice.currency}${invoice.dueDate ? `, due ${invoice.dueDate}` : ""}.\nPlease include ${invoice.invoiceNumber} as the payment reference.${provider ? `\nThe receiving provider I am considering is ${provider}; I will confirm onboarding and share its verified receiving instructions separately.` : "\nI will share verified receiving instructions separately."}\n\nThank you.` : "";
  async function copy() { try { await navigator.clipboard.writeText(requestText); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setError("Copy is unavailable in this browser. Select and copy the request text below."); } }
  const clientCount = new Set(invoices.map((item) => item.clientName.trim().toLowerCase() + ":" + item.clientCountry)).size;
  const clientCountries = new Set(invoices.map((item) => item.clientCountry)).size;
  const step = invoice?.status === "recorded_paid" || view?.receipts.length ? 2 : invoice ? 1 : 0;
  const checkedAt = routing ? new Date(routing.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : null;
  const receivingCountry = countries.find((item) => item.value === draft.accountCountry)?.label ?? draft.accountCountry;
  function newInvoice() { setSelected(null); setRouting(null); setProvider(""); setError(""); setDraft(fresh()); setView(null); setUploadKey((value) => value + 1); requestAnimationFrame(() => form.current?.scrollIntoView({ block: "start" })); }
  return <div className={styles.workspace}>
    <header className={styles.header}>
      <div className={styles.intro}>
        <h1>Check your invoice route</h1>
        <p>Add an invoice to compare receiving fees, FX rates and payout speed.</p>
      </div>
      <div className={styles.headerActions}>
        {!invoice ? (
          <button type="button" disabled={locked} className={secondaryClass} onClick={() => setManualOpen(true)}>
            {draft.invoiceNumber || draft.amount ? "Review details" : "Enter manually"}
          </button>
        ) : null}
        <button type="button" disabled={working || !canWrite} className={styles.newInvoice} onClick={newInvoice}>
          <Plus size={14} />New invoice
        </button>
      </div>
    </header>
    {invoices.length ? <div className={styles.stats} aria-label="Invoice overview">
      <div><span className={styles.statIcon}><FileText size={16} /></span><p><strong>{invoices.length}</strong><span>Saved invoices</span></p></div>
      <div><span className={styles.statIcon}><Users size={16} /></span><p><strong>{clientCount}</strong><span>Invoice clients · {clientCountries} {clientCountries === 1 ? "country" : "countries"}</span></p></div>
      <div><span className={styles.statIcon}><Clock3 size={16} /></span><p><strong className={styles.checkTime}>{checkedAt ?? "Not checked yet"}</strong><span>{routing ? "Latest route check" : "Save an invoice to begin"}</span></p></div>
    </div> : null}
    <ol className={styles.steps} aria-label="Invoice workflow">{[
      { num: "01", title: "Upload & review", detail: "Drop file or enter details" },
      { num: "02", title: "Compare routes", detail: "Fees, eligibility & speed" },
      { num: "03", title: "Record & reconcile", detail: "Match bank receipt" },
    ].map((item, index) => (
      <li key={item.title} aria-current={step === index ? "step" : undefined} data-complete={step > index}>
        <span className={styles.stepNumber}>{step > index ? <Check size={12} /> : item.num}</span>
        <div><strong>{item.title}</strong><p>{item.detail}</p></div>
      </li>
    ))}</ol>
    {!canWrite && <p role="status" className="text-[13px]">You have view-only access. A workspace member can upload invoices and record receipts.</p>}
    {error && !manualOpen && <div role="alert" className="rounded-xl border border-[var(--color-bad)]/30 bg-[var(--color-bad-bg)] p-4 text-[13px]">{error}</div>}
    <div className={styles.layout} data-workbench={!invoice && !routing ? "upload" : undefined}>
      <section className={panelClass} aria-label={invoice ? "Selected invoice" : "Review invoice"}>
        {invoice ? <><div className="mb-4 flex items-center gap-2"><FileText size={18} /><h2 className="text-[17px] font-bold">{invoice.invoiceNumber}</h2></div><p className="text-[13px] text-[var(--color-muted)]">{invoice.clientName} · {invoice.clientCountry} → {invoice.accountCountry}</p><div className="my-5"><span className="text-[12.5px] text-[var(--color-muted)] font-semibold">Still to collect</span><p className="mt-1 text-[24px] font-bold tracking-tight sm:text-[32px]">{Number(invoice.outstanding).toLocaleString(undefined, { maximumFractionDigits: 3 })} <span className="text-[17px]">{invoice.currency}</span></p><p className="mt-2 text-[12px] text-[var(--color-muted)]">{statusLabel(invoice.status)}{invoice.dueDate ? ` · Due ${invoice.dueDate}` : ""}</p></div><dl className="space-y-2 border-t border-[var(--color-line)] pt-4 text-[12px]"><div className="flex justify-between"><dt>Invoice total</dt><dd>{displayMoney(invoice.amount, invoice.currency)}</dd></div><div className="flex justify-between"><dt>Allocated receipts</dt><dd>{invoice.covered} {invoice.currency}</dd></div><div className="flex justify-between"><dt>Bank settlement</dt><dd>{invoice.settlementCurrency}</dd></div></dl><div className="mt-5"><PayMethodSelect value={payMethod} label="Client pays by" onChange={(method) => { setPayMethod(method); if (!locked && invoice.status !== "recorded_paid") { setBusy(true); setError(""); compare(invoice.id, method).catch((e) => setError((e as Error).message)).finally(() => setBusy(false)); } }} /></div><div className="mt-3 flex flex-wrap gap-2"><button onClick={reroute} disabled={locked || invoice.status === "recorded_paid"} className={buttonClass}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />} Compare routes</button><a className={secondaryClass} href={`/api/freelancer?id=${invoice.id}&format=csv`}><Download size={13} /> Export CSV</a></div><p className="mt-4 text-[12.5px] leading-relaxed text-[var(--color-muted)]">Invoice details are saved after your review. Payment status reflects receipts you record; live provider tracking requires an authorized receiving integration.</p></> : <div ref={form}>
          <div id="invoice" className={styles.panelHeading}><div><h2>Upload invoice</h2><p>Drop a PDF or image to prefill the fields, or enter them manually.</p></div></div>
          {carried ? <p role="status" className={styles.carried}><span>From your price check: <strong>{[carried.amount ? Number(carried.amount).toLocaleString("en-US", { maximumFractionDigits: 2 }) : null, carried.currency].filter(Boolean).join(" ") || "your setup"}</strong>{carried.paymentMethod ? <> · client pays by {PAY_METHODS.find((option) => option.value === carried.paymentMethod)?.label.toLowerCase()}</> : null}. Upload the invoice to fill in the rest, or add the details by hand.</span><button type="button" aria-label="Dismiss" onClick={() => setCarried(null)}><X size={14} /></button></p> : null}
          <DocumentUpload key={uploadKey} kind="invoice" aiEnabled={aiEnabled} disabled={locked} sharedDemo={sharedDemo} onBusyChange={setExtracting} onProposal={(value) => { setDraft((d) => ({ ...d, invoiceNumber: String(value.invoiceNumber ?? ""), clientName: String(value.clientName ?? ""), clientCountry: String(value.clientCountry ?? ""), currency: String(value.currency ?? ""), amount: String(value.amount ?? ""), dueDate: typeof value.dueDate === "string" ? value.dueDate : null })); setManualOpen(true); }} />
          <div className={styles.manualRow}>
            <span>No file ready?</span>
            <button type="button" disabled={locked} className={styles.manualLink} aria-haspopup="dialog" onClick={() => setManualOpen(true)}>
              {draft.invoiceNumber || draft.amount ? "Review invoice details" : "Enter details manually"} <ArrowRight size={13} aria-hidden />
            </button>
          </div>
          <ManualDetailsDialog open={manualOpen} onClose={() => setManualOpen(false)} onSubmit={save} locked={locked} busy={busy} error={error} draft={draft} field={field} countries={countries} currencies={currencies} receivingCountry={receivingCountry} />
        </div>}
      </section>
      <div className="space-y-5">
        {!invoice && !routing ? (
          <aside className={styles.specCard} aria-label="How route check works">
            <div className={styles.specHeader}>
              <h2>How route check works</h2>
              <span className={styles.specTag}>LIVE RAILS</span>
            </div>
            <dl className={styles.specList}>
              <div>
                <dt>Formats</dt>
                <dd>PDF, PNG, JPEG (up to 4 MB)</dd>
              </div>
              <div>
                <dt>Checks</dt>
                <dd>Invoice #, client, amount &amp; corridor</dd>
              </div>
              <div>
                <dt>Privacy</dt>
                <dd>Parsed in memory, never stored</dd>
              </div>
              <div>
                <dt>Rails</dt>
                <dd>Wise, Skydo, Xflow, Airwallex &amp; banks</dd>
              </div>
            </dl>
          </aside>
        ) : null}
        {invoice && invoice.status !== "recorded_paid" && <FreelancerReceivingRoutes routing={routing} invoice={invoice} draft={draft} busy={busy} locked={locked} provider={provider} onSelect={selectRoute} />}
        {invoice && invoice.status !== "recorded_paid" && <section className={panelClass}><div className="flex items-center justify-between gap-3"><h2 className="text-[17px] font-bold">Payment request</h2><button type="button" className={secondaryClass} onClick={copy}><Copy size={13} />{copied ? "Copied" : "Copy request"}</button></div><p className="my-3 text-[12px] text-[var(--color-muted)]">Confirm your provider account first, then share its verified receiving details with your client.</p><pre className="whitespace-pre-wrap rounded-xl bg-[var(--color-surface)] p-4 font-sans text-[12px] leading-relaxed">{requestText}</pre></section>}
        {invoice && <InvoiceSettlement invoice={invoice} view={view} routing={routing} busy={busy} locked={locked} aiEnabled={aiEnabled} sharedDemo={sharedDemo} onFindQuote={reroute} onView={setView} onRecorded={recorded} />}
      </div>
    </div>
    <section className={panelClass} aria-label="Saved invoices"><div className="mb-4 flex items-center justify-between"><h2 className="text-[16px] font-bold">Your invoices</h2><span className={styles.ledgerMeta}>Latest 100 · workspace private</span></div>{!invoices.length ? <p className={styles.ledgerEmpty}>No invoices saved yet. Upload a document above or enter details manually to see live payout comparisons.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-[12.5px]"><thead className="border-b border-[var(--color-line)] text-[var(--color-muted)]"><tr>{["Invoice / client", "Total", "Outstanding", "Due", "Status", ""].map((title) => <th key={title} className={styles.ledgerHead}>{title}</th>)}</tr></thead><tbody>{invoices.map((row) => <tr key={row.id} className="border-b border-[var(--color-line)] last:border-0"><td className="px-2 py-3.5"><strong>{row.invoiceNumber}</strong><p className="mt-0.5 text-[var(--color-muted)]">{row.clientName}</p></td><td className="px-2 py-3.5 tabular-nums">{displayMoney(row.amount, row.currency)}</td><td className="px-2 py-3.5 tabular-nums">{displayMoney(row.outstanding, row.currency)}</td><td className="px-2 py-3.5 tabular-nums">{row.dueDate ?? "—"}</td><td className="px-2 py-3.5">{statusLabel(row.status)}</td><td className="px-2 py-3.5 text-right"><button disabled={working} className={secondaryClass} onClick={() => { setSelected(row.id); setRouting(null); setProvider(""); setError(""); }}>Open <ArrowRight size={12} /></button></td></tr>)}</tbody></table></div>}</section>
  </div>;
}

/** Typing an invoice in by hand: a see-through glass sheet over the page, like the email-updates dialog. */
function ManualDetailsDialog({ open, onClose, onSubmit, locked, busy, error, draft, field, countries, currencies, receivingCountry }: {
  open: boolean; onClose: () => void; onSubmit: (event: FormEvent) => void; locked: boolean; busy: boolean; error: string;
  draft: InvoiceDraft; field: <K extends keyof InvoiceDraft>(key: K, value: InvoiceDraft[K]) => void;
  countries: Option[]; currencies: Option[]; receivingCountry: string;
}) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const panel = useModalFocus<HTMLDivElement>(open, onClose);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div key="layer" className={styles.manualLayer} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.18 }}>
          <button type="button" className={styles.manualBackdrop} aria-label="Close" tabIndex={-1} onClick={onClose} />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-labelledby="manual-details-title" tabIndex={-1} className={styles.manualDialog}
            initial={reduce ? false : { opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
            <button type="button" className={styles.manualClose} aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
            <span className={styles.manualBadge}><FileText size={20} aria-hidden /></span>
            <h2 id="manual-details-title">Your invoice details</h2>
            <p className={styles.manualHint}>Add what is on the invoice. We use it to find the cheapest way for the money to reach your bank.</p>
            <form onSubmit={onSubmit}>
              <fieldset disabled={locked} className={styles.formGrid}>
                <Field label="Invoice number"><input required maxLength={100} className={inputClass} value={draft.invoiceNumber} onChange={(e) => field("invoiceNumber", e.target.value)} placeholder="INV-2026-001" /></Field>
                <Field label="Client name"><input required maxLength={160} className={inputClass} value={draft.clientName} onChange={(e) => field("clientName", e.target.value)} placeholder="Your overseas client" /></Field>
                <Field label="Invoice total"><input required inputMode="decimal" className={inputClass} value={draft.amount} onChange={(e) => field("amount", e.target.value)} placeholder="2000.00" /></Field>
                <Select label="Invoice currency" options={currencies} value={draft.currency} onChange={(v) => field("currency", v)} />
                <Select label="Client country" options={countries} value={draft.clientCountry} onChange={(v) => field("clientCountry", v)} />
                <Field label="Due date (optional)"><input name="dueDate" type="date" className={inputClass} value={draft.dueDate ?? ""} onInput={(e) => field("dueDate", e.currentTarget.value || null)} onChange={(e) => field("dueDate", e.target.value || null)} /></Field>
              </fieldset>
              <details open className={styles.receivingSetup}>
                <summary><Building2 size={14} /><span>Receiving setup <strong>{receivingCountry} · {draft.settlementCurrency}</strong></span><ChevronRight size={13} /></summary>
                <p>Tell us where you receive payments so we can check the right routes.</p>
                <fieldset disabled={locked} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Select label="Your account country" options={countries} value={draft.accountCountry} onChange={(v) => field("accountCountry", v)} />
                  <Select label="Bank currency" options={currencies} value={draft.settlementCurrency} onChange={(v) => field("settlementCurrency", v)} />
                  <Select label="Account holder" options={[{ value: "freelancer", label: "Freelancer (personal name)" }, { value: "sole_proprietor", label: "Registered sole proprietor" }]} value={draft.profile} onChange={(v) => field("profile", v as InvoiceDraft["profile"])} />
                  <Select label="Invoice purpose" options={[{ value: "services", label: "Services / client work" }, { value: "goods", label: "Goods export" }]} value={draft.purpose} onChange={(v) => field("purpose", v as InvoiceDraft["purpose"])} />
                </fieldset>
              </details>
              {error ? <p role="alert" className={styles.manualError}>{error}</p> : null}
              <button disabled={locked} className={`${styles.saveInvoice} ${buttonClass}`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}{busy ? "Saving & checking routes…" : "Save & find receiving routes"}</button>
            </form>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
