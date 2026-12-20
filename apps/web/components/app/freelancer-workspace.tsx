"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useModalFocus } from "@railor/ui";
import { ArrowRight, Building2, Check, ChevronRight, Clock3, Copy, Download, FileText, Loader2, Plus, Search, Lock, Coins, ArrowRightLeft, X } from "lucide-react";
import type { InvoiceDraft } from "@railor/core";
import type { FreelancerInvoice, InvoiceRouting, InvoiceSettlementView } from "../../lib/freelancer";
import { countryCurrency } from "../../lib/price-destination";
import { TransferCheck } from "./transfer-check";
import { DocumentUpload } from "./invoice-document-upload";
import { InvoiceSettlement } from "./invoice-settlement";
import { toast } from "../toast";
import { PAY_METHODS, PayMethodSelect, type PayMethod } from "../price/pay-method-select";
import { FreelancerReceivingRoutes } from "./freelancer-receiving-routes";
import { ProviderLogo } from "./provider-logo";
import { DocumentSteps } from "./document-workflow";
import workflow from "./document-workflow.module.css";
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

type ExampleProvider = { slug: string; name: string };

function exampleProvidersForCountry(countryCode: string): ExampleProvider[] {
  const code = countryCode.trim().toUpperCase();
  if (code === "IN") {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "skydo", name: "Skydo" },
      { slug: "airwallex", name: "Airwallex" },
    ];
  }
  if (["NG", "GH", "KE", "UG", "TZ", "RW"].includes(code)) {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "raenest", name: "Raenest" },
      { slug: "grey", name: "Grey" },
    ];
  }
  if (code === "ZA") {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "shyft", name: "Shyft" },
      { slug: "payoneer", name: "Payoneer" },
    ];
  }
  if (code === "BR") {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "husky", name: "Husky" },
      { slug: "remessa-online", name: "Remessa Online" },
    ];
  }
  if (["MX", "CO", "AR", "PE", "CL"].includes(code)) {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "higlobe", name: "Higlobe" },
      { slug: "payoneer", name: "Payoneer" },
    ];
  }
  if (["MA", "TN", "DZ", "EG", "PK", "BD", "LK", "NP"].includes(code)) {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "payoneer", name: "Payoneer" },
      { slug: "elevate-pay", name: "Elevate Pay" },
    ];
  }
  if (["HK", "SG"].includes(code)) {
    return [
      { slug: "wise", name: "Wise" },
      { slug: "airwallex", name: "Airwallex" },
      { slug: "statrys", name: "Statrys" },
    ];
  }
  return [
    { slug: "wise", name: "Wise" },
    { slug: "airwallex", name: "Airwallex" },
    { slug: "payoneer", name: "Payoneer" },
  ];
}

export function FreelancerWorkspace({ reports, initialId, initialInvoices, countries, currencies, country, settlementCurrency, canWrite, aiEnabled, sharedDemo, prefill = null }: { reports?: boolean; initialId?: string; initialInvoices: FreelancerInvoice[]; countries: Option[]; currencies: Option[]; country: string; settlementCurrency: string; canWrite: boolean; aiEnabled: boolean; sharedDemo: boolean; prefill?: Prefill }) {
  const defaultInvoiceCurrency = settlementCurrency.toUpperCase() === "USD" ? "EUR" : "USD";
  const fresh = (): InvoiceDraft => ({ invoiceNumber: "", clientName: "", clientCountry: "", accountCountry: country, currency: defaultInvoiceCurrency, amount: "", settlementCurrency, dueDate: null, profile: "freelancer", purpose: "services" });
  const [invoices, setInvoices] = useState(initialInvoices);
  // A price check can hand over its amount and currency; the invoice itself still wins once read.
  const [draft, setDraft] = useState<InvoiceDraft>(() => ({ ...fresh(), ...(prefill?.amount ? { amount: prefill.amount } : {}), ...(prefill?.currency ? { currency: prefill.currency } : {}) }));
  const [carried, setCarried] = useState<Prefill>(prefill);
  const [payMethod, setPayMethod] = useState<PayMethod>(prefill?.paymentMethod ?? "local_bank");
  const [selected, setSelected] = useState<string | null>(initialId ?? null);
  const [routing, setRouting] = useState<InvoiceRouting | null>(null);
  const [view, setView] = useState<InvoiceSettlementView | null>(null);
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const [provider, setProvider] = useState("");
  const [copied, setCopied] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);
  const [checkKey,setCheckKey] = useState(0);
  const [proposal,setProposal] = useState<Record<string,unknown>|null>(null);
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
  const [search, setSearch] = useState("");
  const visible = invoices.filter(row => [row.invoiceNumber, row.clientName, row.currency, statusLabel(row.status)].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  const step = invoice?.status === "recorded_paid" || view?.receipts.length ? 2 : invoice ? 1 : 0;
  const receivingCountry = countries.find((item) => item.value === draft.accountCountry)?.label ?? draft.accountCountry;
  function newInvoice() { setProposal(null); setCarried(null); setSelected(null); setRouting(null); setProvider(""); setError(""); setDraft(fresh()); setView(null); setUploadKey((value) => value + 1); requestAnimationFrame(() => { form.current?.scrollIntoView({ block: "start" }); form.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }); }); }
  return <div className={styles.workspace}>
    <header className={workflow.header}>
      <div>
        <h1>Check your transfer</h1>
        <p>{aiEnabled && !sharedDemo ? "Upload an invoice or transfer screenshot" : "Enter an invoice or quote"} to compare what arrives after fees.</p>
      </div>
      <button type="button" disabled={locked} className={workflow.action} data-primary onClick={newInvoice}>
        <Plus size={16} aria-hidden />New check
      </button>
    </header>
    {reports && <form method="get" action="/api/freelancer" className="flex flex-wrap items-center gap-3 text-sm">
      <label>Settlement month <input type="month" required name="month" defaultValue={new Date().toISOString().slice(0, 7)} /></label>
      <button className={workflow.action} type="submit">Download settlement CSV</button>
    </form>}
    <DocumentSteps labels={proposal?.documentType==="quote" ? ["Add quote","Compare payouts","Monitor"] : ["Add document", "Compare routes", "Reconcile"]} current={proposal && !invoice ? 1 : step} />
    {!canWrite && <p role="status" className="text-[13px]">You have view-only access. A workspace member can upload invoices or transfer screenshots and record receipts.</p>}
    {error && !manualOpen && <div role="alert" className="rounded-xl border border-[var(--color-bad)]/30 bg-[var(--color-bad-bg)] p-4 text-[13px]">{error}</div>}
    <div id="invoice-workbench" className={styles.layout} data-workbench={!invoice && !routing ? (proposal ? "check" : "upload") : undefined}>
      <section className={panelClass} aria-label={invoice ? "Selected invoice" : "Review invoice"}>
        {invoice ? <><div className="mb-4 flex items-center gap-2"><FileText size={18} /><h2 className="text-[17px] font-bold">{invoice.invoiceNumber}</h2></div><p className="text-[13px] text-[var(--color-muted)]">{invoice.clientName} · {invoice.clientCountry} → {invoice.accountCountry}</p><div className="my-5"><span className="text-[12.5px] text-[var(--color-muted)] font-semibold">Still to collect</span><p className="mt-1 text-[24px] font-bold tracking-tight sm:text-[32px]">{Number(invoice.outstanding).toLocaleString(undefined, { maximumFractionDigits: 3 })} <span className="text-[17px]">{invoice.currency}</span></p><p className="mt-2 text-[12px] text-[var(--color-muted)]">{statusLabel(invoice.status)}{invoice.dueDate ? ` · Due ${invoice.dueDate}` : ""}</p></div><dl className="space-y-2 border-t border-[var(--color-line)] pt-4 text-[12px]"><div className="flex justify-between"><dt>Invoice total</dt><dd>{displayMoney(invoice.amount, invoice.currency)}</dd></div><div className="flex justify-between"><dt>Allocated receipts</dt><dd>{invoice.covered} {invoice.currency}</dd></div><div className="flex justify-between"><dt>Bank settlement</dt><dd>{invoice.settlementCurrency}</dd></div></dl><div className="mt-5"><PayMethodSelect value={payMethod} label="Client pays by" onChange={(method) => { setPayMethod(method); if (!locked && invoice.status !== "recorded_paid") { setBusy(true); setError(""); compare(invoice.id, method).catch((e) => setError((e as Error).message)).finally(() => setBusy(false)); } }} /></div><div className="mt-3 flex flex-wrap gap-2"><button onClick={reroute} disabled={locked || invoice.status === "recorded_paid"} className={buttonClass}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />} Compare routes</button><a className={secondaryClass} href={`/api/freelancer?id=${invoice.id}&format=csv`}><Download size={13} /> Export CSV</a></div><p className="mt-4 text-[12.5px] leading-relaxed text-[var(--color-muted)]">Invoice details are saved after your review. Payment status reflects receipts you record; live provider tracking requires an authorized receiving integration.</p></> : <div ref={form} id="invoice" className={styles.uploadForm}>
          {carried ? <p role="status" className={styles.carried}><span>From your price check: <strong>{[carried.amount ? Number(carried.amount).toLocaleString("en-US", { maximumFractionDigits: 2 }) : null, carried.currency].filter(Boolean).join(" ") || "your setup"}</strong>{carried.paymentMethod ? <> · client pays by {PAY_METHODS.find((option) => option.value === carried.paymentMethod)?.label.toLowerCase()}</> : null}. Upload the invoice to fill in the rest, or add the details by hand.</span><button type="button" aria-label="Dismiss" onClick={() => setCarried(null)}><X size={14} /></button></p> : null}
          <DocumentUpload manual={<>{proposal?.documentType!=="quote" && <button type="button" className={styles.manualLink} disabled={locked} onClick={()=>{setProposal({documentType:"quote",currency:prefill?.currency,amount:prefill?.amount});setCheckKey(k=>k+1);setUploadKey(k=>k+1)}}>Enter a quote</button>}
            <button type="button" disabled={locked} className={styles.manualLink} aria-haspopup="dialog" onClick={() => {setProposal(null);setManualOpen(true)}}>
            {draft.invoiceNumber || draft.amount ? "Review invoice" : proposal?.documentType==="quote" ? "Enter invoice" : "Enter manually"}
          </button></>} key={uploadKey} kind="invoice" aiEnabled={aiEnabled} disabled={locked} sharedDemo={sharedDemo} onBusyChange={busy=>{setExtracting(busy);if(busy)setProposal(null)}} onProposal={(value) => {
            setProposal(value);setCheckKey(k=>k+1);setCarried(null);
            if(value.documentType==="quote")return;
            setDraft((d) => ({ ...d, invoiceNumber: String(value.invoiceNumber ?? ""), clientName: String(value.clientName ?? ""), clientCountry: String(value.clientCountry ?? ""), currency: String(value.currency ?? ""), amount: String(value.amount ?? ""), dueDate: typeof value.dueDate === "string" ? value.dueDate : null })); }} />
          <ManualDetailsDialog open={manualOpen} onClose={() => setManualOpen(false)} onSubmit={save} locked={locked} busy={busy} error={error} draft={draft} field={field} countries={countries} currencies={currencies} receivingCountry={receivingCountry} />
        </div>}
      </section>
      <div className="space-y-5">
        {!invoice && !routing && proposal ? <TransferCheck key={checkKey} proposal={proposal} invoice={draft} countries={countries} currencies={currencies} method={payMethod} disabled={locked} review={()=>setManualOpen(true)} close={()=>setProposal(null)}/> : !invoice && !routing ? (
          <aside className={styles.compare}>
            <h2>What we compare</h2>
            <div><Coins /><p><strong>Fees</strong>What each provider charges</p></div>
            <div><ArrowRightLeft /><p><strong>Exchange rate</strong>How much arrives in {draft.settlementCurrency}</p></div>
            <div><Clock3 /><p><strong>Payout time</strong>When to expect the deposit</p></div>
            <ul aria-label="Example providers">
              {exampleProvidersForCountry(draft.accountCountry).map(({ slug, name }) => <li key={slug}><ProviderLogo name={name} slug={slug} size={22} />{name}</li>)}
            </ul>
          </aside>
        ) : null}
        {invoice && invoice.status !== "recorded_paid" && <FreelancerReceivingRoutes routing={routing} invoice={invoice} draft={draft} busy={busy} locked={locked} provider={provider} onSelect={selectRoute} />}
        {invoice && invoice.status !== "recorded_paid" && <section className={panelClass}><div className="flex items-center justify-between gap-3"><h2 className="text-[17px] font-bold">Payment request</h2><button type="button" className={secondaryClass} onClick={copy}><Copy size={13} />{copied ? "Copied" : "Copy request"}</button></div><p className="my-3 text-[12px] text-[var(--color-muted)]">Confirm your provider account first, then share its verified receiving details with your client.</p><pre className="whitespace-pre-wrap rounded-xl bg-[var(--color-surface)] p-4 font-sans text-[12px] leading-relaxed">{requestText}</pre></section>}
        {invoice && <InvoiceSettlement invoice={invoice} view={view} routing={routing} busy={busy} locked={locked} aiEnabled={aiEnabled} sharedDemo={sharedDemo} onFindQuote={reroute} onView={setView} onRecorded={recorded} />}
      </div>
    </div>
    {!invoice && !sharedDemo && aiEnabled && canWrite &&
      <p className={workflow.privacy}><Lock size={15} aria-hidden />Uploading sends the file to Gemini for extraction. Hide account details first. Review the amounts before saving or switching.</p>}
    <section className={styles.ledger} aria-label="Saved invoices">
      <header>
        <h2>Your invoices</h2>
        <label><Search size={16} aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Find invoice" aria-label="Find invoice" /></label>
      </header>
      {!visible.length ? <p role="status">{invoices.length ? "No matching invoices." : "Your saved invoices will appear here."}</p> :
        <table>
          <thead><tr>{["Invoice", "Client", "Total", "Outstanding", "Due", "Status", ""].map(title => <th key={title}>{title}</th>)}</tr></thead>
          <tbody>{visible.map(row => (
            <tr key={row.id}>
              <th scope="row">{row.invoiceNumber}</th>
              <td data-label="Client">{row.clientName}</td>
              <td data-label="Total">{displayMoney(row.amount, row.currency)}</td>
              <td data-label="Outstanding">{displayMoney(row.outstanding, row.currency)}</td>
              <td data-label="Due">{row.dueDate ?? "—"}</td>
              <td data-label="Status"><span data-paid={row.status === "recorded_paid"}>{row.status === "recorded_paid" ? <Check size={14}/> : <Clock3 size={14}/>}{statusLabel(row.status)}</span></td>
              <td><button type="button" disabled={working} className={secondaryClass} aria-label={`Open ${row.invoiceNumber}`}
                onClick={() => {
                  setProposal(null);setSelected(row.id); setRouting(null); setProvider(""); setError("");
                  requestAnimationFrame(() => document.getElementById("invoice-workbench")?.scrollIntoView({ block: "start" }));
                }}>Open <ArrowRight size={14} /></button></td>
            </tr>
          ))}</tbody>
        </table>}
    </section>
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
                  <Select label="Your account country" options={countries} value={draft.accountCountry} onChange={(v) => { field("accountCountry", v); const inferred = countryCurrency(v); if (inferred && currencies.some((c) => c.value === inferred)) field("settlementCurrency", inferred); }} />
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
