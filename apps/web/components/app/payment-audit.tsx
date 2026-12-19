"use client";

import { useRecordResult } from "./result-history";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Download, Eye, EyeOff, FileText, Landmark, Loader2, Lock, PencilLine, Plus, RotateCcw, ArrowRightLeft, Trash2, Upload, X } from "lucide-react";
import { auditCsv, auditPayments, detectAuditColumns, EXAMPLE_BANK_CSV, EXAMPLE_PROVIDER_CSV, readAuditRows, STATUS_LABEL, summarizeAudit, type AuditColumns, type AuditStatus } from "../../lib/payment-audit";
import { parseAmount, parseCsv, readTable, type Table } from "../../lib/spreadsheet";
import { PdfPasswordError, readPdfTable } from "../../lib/pdf-table";
import { AUDIT_PROVIDERS, auditPriceContext, bankCountry, compareSavings, detectBank, detectProvider, roundQuoteAmount, tableText, type AuditParty, type QuoteRow, type SavingsView } from "../../lib/audit-parties";
import { countryCurrency } from "../../lib/price-destination";
import { ProviderLogo } from "./provider-logo";
import { toast } from "../toast";
import { DocumentSteps } from "./document-workflow";
import workflow from "./document-workflow.module.css";
import tools from "./company-tools.module.css";
import styles from "./payment-audit.module.css";

type Kind = "provider" | "bank";
type Format = "pdf" | "csv" | "xlsx";
type Slot = { name: string; format: Format; pages: number | null; table: Table; columns: AuditColumns; example: boolean; party: AuditParty | null };
type Reading = { name: string; page: number; pages: number } | null;
type Locked = { kind: Kind; file: File; incorrect: boolean; attempt: number } | null;
type Role = keyof AuditColumns;

const EASE = [0.23, 1, 0.32, 1] as const;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const ROLES: Array<{ value: Role; label: string }> = [
  { value: "reference", label: "Reference" },
  { value: "amount", label: "Amount" },
  { value: "currency", label: "Currency" },
  { value: "date", label: "Date" },
];

const ORDER: AuditStatus[] = ["matched", "check_amount", "missing_at_bank", "not_in_report", "ambiguous", "duplicate"];
const TONE: Record<AuditStatus, string> = { matched: "good", check_amount: "warn", missing_at_bank: "bad", not_in_report: "info", ambiguous: "amber", duplicate: "dup" };
const MEANING: Record<AuditStatus, string> = {
  matched: "One credit carries the reference and the amount is within 5%.",
  check_amount: "Paired by reference, but the amounts are far apart.",
  missing_at_bank: "The provider reports it; no credit carries the reference.",
  not_in_report: "A bank credit no provider row explains.",
  ambiguous: "More than one credit could be this payment.",
  duplicate: "The same reference appears more than once.",
};

function formatOf(name: string): Format {
  const lower = name.toLowerCase();
  return lower.endsWith(".pdf") ? "pdf" : lower.endsWith(".xlsx") ? "xlsx" : "csv";
}

/** A row the audit can use: it has a reference and a positive amount in the chosen columns. */
function usable(row: string[], columns: AuditColumns): boolean {
  if (columns.reference === null || columns.amount === null) return false;
  const amount = parseAmount(row[columns.amount]);
  return Boolean(row[columns.reference]?.trim()) && amount !== null && amount > 0;
}

function money(minor: number, currency: string | null) {
  const value = Math.abs(minor) / 100;
  const text = value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "INR" ? `₹${text}` : `${text}${currency ? ` ${currency}` : ""}`;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Match a provider's payout report to the bank statement, in this browser:
 * add both files (PDF, CSV or Excel; protected PDFs ask for their password),
 * check what was read in the editor, then see what matched. Nothing is uploaded.
 */
export function PaymentAudit({ orgCountry }: { orgCountry?: string | null } = {}) {
  const record = useRecordResult();
  const reduce = useReducedMotion();
  const [slots, setSlots] = useState<Record<Kind, Slot | null>>({ provider: null, bank: null });
  const [reading, setReading] = useState<Record<Kind, Reading>>({ provider: null, bank: null });
  const [locked, setLocked] = useState<Locked>(null);
  const [editing, setEditing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [audited, setAudited] = useState<Record<Kind, Slot> | null>(null);
  const [filter, setFilter] = useState<AuditStatus | "all">("all");
  const results = useRef<HTMLDivElement>(null);

  const both = slots.provider && slots.bank;
  const step = editing || checking ? 1 : audited ? 2 : 0;
  const busy = checking || Boolean(reading.provider || reading.bank);

  async function load(kind: Kind, file: File, password?: string) {
    const format = formatOf(file.name);
    setReading((current) => ({ ...current, [kind]: { name: file.name, page: 0, pages: 0 } }));
    try {
      let table: Table;
      let pages: number | null = null;
      let text = "";
      if (format === "pdf") {
        if (file.size > MAX_PDF_BYTES) throw new Error("PDFs up to 10 MB. Split a long statement into months.");
        const read = await readPdfTable(file, { password, onProgress: (progress) => setReading((current) => ({ ...current, [kind]: { name: file.name, ...progress } })) });
        table = read.table;
        pages = read.pages;
        text = read.text;
      } else {
        table = await readTable(file);
        if (table.length < 2) throw new Error("This file has no rows under the header.");
      }
      text = `${text}\n${tableText(table)}`;
      const party = kind === "provider" ? detectProvider(file.name, text) : detectBank(file.name, text);
      record({ kind: "audit", href: "/app/audit", title: kind === "bank" ? "Bank statement imported" : "Provider report imported",
        subtitle: `${format.toUpperCase()} · ${table.length - 1} row${table.length === 2 ? "" : "s"} for payment audit` });
      setSlots((current) => ({ ...current, [kind]: { name: file.name, format, pages, table, columns: detectAuditColumns(table[0]!, kind), example: false, party } }));
      setLocked(null);
      setAudited(null);
    } catch (error) {
      if (error instanceof PdfPasswordError) {
        const incorrect = error.reason === "incorrect";
        setLocked((previous) => ({ kind, file, incorrect, attempt: (previous?.attempt ?? 0) + (incorrect ? 1 : 0) }));
      } else {
        setLocked(null);
        toast.error(`Couldn’t read ${file.name}`, (error as Error).message);
      }
    } finally {
      setReading((current) => ({ ...current, [kind]: null }));
    }
  }

  function useExample() {
    const p = parseCsv(EXAMPLE_PROVIDER_CSV);
    const b = parseCsv(EXAMPLE_BANK_CSV);
    setSlots({
      provider: { name: "example-wise-payouts.csv", format: "csv", pages: null, table: p, columns: detectAuditColumns(p[0]!, "provider"), example: true, party: { slug: "wise", name: "Wise" } },
      bank: { name: "example-bank-statement.csv", format: "csv", pages: null, table: b, columns: detectAuditColumns(b[0]!, "bank"), example: true, party: null },
    });
    setAudited(null);
  }

  function startOver() {
    setSlots({ provider: null, bank: null });
    setAudited(null);
    setFilter("all");
  }

  function runCheck(next: Record<Kind, Slot>) {
    setSlots(next);
    setEditing(false);
    setChecking(true);
    setFilter("all");
    // A short, honest pause: the match itself is instant, the animation says what is happening.
    window.setTimeout(() => {
      setAudited(next);
      setChecking(false);
      requestAnimationFrame(() => results.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }));
    }, reduce ? 0 : 900);
  }

  const result = useMemo(() => {
    if (!audited) return null;
    const reported = readAuditRows(audited.provider.table, audited.provider.columns);
    const credited = readAuditRows(audited.bank.table, audited.bank.columns);
    const lines = auditPayments(reported.rows, credited.rows);
    return { lines, summary: summarizeAudit(lines), skipped: reported.skipped + credited.skipped };
  }, [audited]);

  useEffect(() => {
    if (result && audited && result.lines.length) record({ kind: "audit", href: "/app/audit",
      title: audited.bank.example && audited.provider.example ? "Example payment audit" : "Payment audit",
      subtitle: `${result.summary.counts.matched} of ${result.lines.length} matched · ${result.skipped} rows skipped` });
  }, [result, audited, record]);

  return (
    <div className={styles.audit}>
      <header className={workflow.header}>
        <div><h1>Payment audit</h1><p>Match provider payouts to deposits in your bank account.</p></div>
        {slots.provider || slots.bank
          ? <button type="button" className={workflow.action} disabled={busy} onClick={startOver}><RotateCcw size={16} aria-hidden />Start over</button>
          : <button type="button" className={workflow.action} disabled={busy} onClick={useExample}><FileText size={17} aria-hidden />Try example files</button>}
      </header>
      <DocumentSteps labels={["Add files", "Review", "Results"]} current={step} />
      <div className={styles.flow}>
      <div className={styles.panels}>
        <UploadPanel kind="provider" title="Payout report" hint={orgCountry?.trim().toUpperCase() === "IN" ? "From Wise, Skydo, Payoneer, or Airwallex" : "From Wise, Payoneer, Airwallex, Deel, or Skydo"} orgCountry={orgCountry} disabled={checking} slot={slots.provider} reading={reading.provider}
          onFile={(file) => void load("provider", file)} onRemove={() => { setSlots((current) => ({ ...current, provider: null })); setAudited(null); }} />
        <span className={styles.join} aria-hidden><ArrowRightLeft size={22} /></span>
        <UploadPanel kind="bank" title="Bank statement" hint="For the same date range" disabled={checking} slot={slots.bank} reading={reading.bank}
          onFile={(file) => void load("bank", file)} onRemove={() => { setSlots((current) => ({ ...current, bank: null })); setAudited(null); }} />
      </div>

      <div className={styles.cta}>
        <p className={workflow.privacy}><Lock size={15} aria-hidden />Files stay in your browser. History keeps only a summary.</p>
        <button type="button" className={workflow.action} data-primary disabled={!both || busy} onClick={() => setEditing(true)}>
          {audited ? "Review again" : "Review files"}<ArrowRight size={17} aria-hidden />
        </button>
      </div>
      </div>

      <div ref={results} className={styles.flow} hidden={!checking && !result}>
        {checking ? (
          <div className={styles.matching} role="status" aria-live="polite">
            <div className={styles.merge} aria-hidden>
              <span className={styles.doc}><FileText size={22} /></span>
              <span className={styles.wire}><i /><i /><i /></span>
              <span className={styles.doc}><Landmark size={22} /></span>
            </div>
            <strong>Matching payments</strong>
            <small>Pairing each payout with a bank credit by its reference</small>
          </div>
        ) : result && audited ? (
          <Results result={result} audited={audited} orgCountry={orgCountry} filter={filter} setFilter={setFilter} reduce={reduce} onEdit={() => setEditing(true)} />
        ) : null}
      </div>

      <PasswordSheet locked={locked} busy={Boolean(locked && reading[locked.kind])} onCancel={() => setLocked(null)} onSubmit={(password) => locked && void load(locked.kind, locked.file, password)} />
      {editing && slots.provider && slots.bank ? <ReviewEditor provider={slots.provider} bank={slots.bank} onClose={() => setEditing(false)} onRun={runCheck} /> : null}
    </div>
  );
}

function UploadPanel({ kind, title, hint, orgCountry, slot, reading, disabled, onFile, onRemove }: {
  kind: Kind; title: string; hint: string; orgCountry?: string | null; disabled: boolean; slot: Slot | null; reading: Reading;
  onFile: (file: File) => void; onRemove: () => void;
}) {
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const state = reading ? "reading" : slot ? "ready" : "empty";
  const rows = slot ? slot.table.length - 1 : 0;
  const ready = slot ? slot.table.slice(1).filter((row) => usable(row, slot.columns)).length : 0;
  const pick = (file: File | undefined | null) => { if (file && !disabled && !reading) onFile(file); if (input.current) input.current.value = ""; };

  return (
    <section className={styles.panel} data-kind={kind} data-state={state} data-drag={drag || undefined} aria-label={title}
      onDragOver={(event) => { event.preventDefault(); if (!reading && !disabled) setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(event) => { event.preventDefault(); setDrag(false); pick(event.dataTransfer.files[0]); }}>
      <div className={styles.panelHead}>
        <span className={styles.panelIcon}>{kind === "provider" ? <FileText size={21} aria-hidden /> : <Landmark size={21} aria-hidden />}</span>
        <div><h2>{title}</h2><p>{hint}</p></div>
        {kind === "provider" ? (
          <span className={styles.logos} aria-hidden>
            <ProviderLogo slug="wise" name="Wise" size={26} />
            {orgCountry?.trim().toUpperCase() === "IN" ? (
              <>
                <ProviderLogo slug="skydo" name="Skydo" size={26} />
                <ProviderLogo slug="payoneer" name="Payoneer" size={26} />
              </>
            ) : (
              <>
                <ProviderLogo slug="payoneer" name="Payoneer" size={26} />
                <ProviderLogo slug="airwallex" name="Airwallex" size={26} />
              </>
            )}
          </span>
        ) : null}
      </div>
      <input ref={input} type="file" hidden disabled={disabled || !!reading} accept=".pdf,.csv,.xlsx,application/pdf,text/csv" aria-label={`Choose your ${title.toLowerCase()} file`} onChange={(event) => pick(event.target.files?.[0])} />

      <AnimatePresence mode="wait" initial={false}>
        {state === "reading" && reading ? (
          <motion.div key="reading" className={styles.reading} role="status" aria-live="polite"
            initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <span className={styles.sheet} aria-hidden><i /><i /><i /><i /><i /><span className={styles.scan} /></span>
            <strong>{reading.pages ? `Reading page ${reading.page} of ${reading.pages}` : "Reading your file"}</strong>
            <span className={styles.bar} data-indeterminate={!reading.pages || undefined}><i style={reading.pages ? { width: `${(reading.page / reading.pages) * 100}%` } : undefined} /></span>
            <small>{reading.name}</small>
          </motion.div>
        ) : state === "ready" && slot ? (
          <motion.div key="ready" className={styles.ready}
            initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE }}>
            <div className={styles.fileCard}>
              <span className={styles.fileType} data-format={slot.format}>{slot.format.toUpperCase()}</span>
              <span className={styles.fileMeta}>
                <strong>{slot.name}</strong>
                <small>{slot.pages ? `${slot.pages} ${slot.pages === 1 ? "page" : "pages"} · ` : ""}{rows} {rows === 1 ? "row" : "rows"} found</small>
              </span>
              <span className={styles.check} aria-label="Ready"><Check size={16} strokeWidth={3} aria-hidden /></span>
            </div>
            <p className={styles.found}>
              {ready ? <><b>{ready}</b> {ready === 1 ? "payment" : "payments"} ready to check{ready < rows ? `; ${rows - ready} ${rows - ready === 1 ? "needs" : "need"} a look in the review` : ""}.</> : "Pick the reference and amount columns in the review."}
            </p>
            <div className={styles.fileActions}>
              <button type="button" disabled={disabled} onClick={() => input.current?.click()}>Replace</button>
              <button type="button" disabled={disabled} onClick={onRemove}>Remove</button>
            </div>
          </motion.div>
        ) : (
          <motion.button key="empty" type="button" className={styles.drop} onClick={() => input.current?.click()}
            initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <span className={styles.art} aria-hidden />
            <strong>Drop your {title.toLowerCase()} here</strong>
            <span className={workflow.choose}><Upload size={16} aria-hidden />Choose {kind === "provider" ? "report" : "statement"}</span>
            <span className={styles.formats}>PDF, CSV or XLSX</span>
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  );
}

/** A translucent sheet asking for the file's password. The password opens the file here and is never kept or sent. */
function PasswordSheet({ locked, busy, onCancel, onSubmit }: { locked: Locked; busy: boolean; onCancel: () => void; onSubmit: (password: string) => void }) {
  const reduce = useReducedMotion();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const titleId = useId();
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!locked) { setPassword(""); setVisible(false); return; }
    const frame = requestAnimationFrame(() => { field.current?.focus(); field.current?.select(); });
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onCancel(); };
    document.addEventListener("keydown", escape);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", escape); };
  }, [locked, onCancel]);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {locked ? (
        <motion.div key="lock" className={styles.layer} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <button type="button" className={styles.scrim} aria-label="Cancel" tabIndex={-1} onClick={onCancel} />
          <motion.form role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.glass}
            onSubmit={(event) => { event.preventDefault(); if (password) onSubmit(password); }}
            initial={reduce ? false : { opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.22, ease: EASE }}>
            <span className={styles.lock}><Lock size={24} aria-hidden /></span>
            <h2 id={titleId}>This file is protected</h2>
            <p>Enter the password to open <strong>{locked.file.name}</strong>.</p>
            <div className={styles.passwordField} data-error={locked.incorrect || undefined} key={locked.attempt}>
              <input ref={field} type={visible ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="off" spellCheck={false} placeholder="Password" aria-label="Password" aria-invalid={locked.incorrect || undefined} />
              <button type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}</button>
            </div>
            {locked.incorrect ? <p className={styles.error} role="alert">That password didn’t open the file. Try again.</p> : null}
            <div className={styles.glassActions}>
              <button type="button" onClick={onCancel}>Cancel</button>
              <button type="submit" disabled={!password || busy}>{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden />Opening…</> : "Unlock file"}</button>
            </div>
            <p className={styles.fine}>Used only to open the file in this browser. Never sent or saved.</p>
          </motion.form>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

/** Check and fix what was read before matching: name the columns, correct cells, remove or add rows. */
function ReviewEditor({ provider, bank, onClose, onRun }: { provider: Slot; bank: Slot; onClose: () => void; onRun: (next: Record<Kind, Slot>) => void }) {
  const reduce = useReducedMotion();
  const [draft, setDraft] = useState<Record<Kind, Slot>>({ provider, bank });
  const [tab, setTab] = useState<Kind>(() => (usableCount(provider) ? (usableCount(bank) ? "provider" : "bank") : "provider"));
  const titleId = useId();
  const slot = draft[tab];
  const header = slot.table[0] ?? [];
  const body = slot.table.slice(1);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", escape); html.style.overflow = previous; };
  }, [onClose]);

  const update = (next: Partial<Slot>) => setDraft((current) => ({ ...current, [tab]: { ...current[tab], ...next } }));
  const roleOf = (index: number): Role | "" => (Object.keys(slot.columns) as Role[]).find((role) => slot.columns[role] === index) ?? "";
  const setRole = (index: number, role: Role | "") => {
    const columns = { ...slot.columns };
    for (const key of Object.keys(columns) as Role[]) if (columns[key] === index) columns[key] = null;
    if (role) columns[role] = index;
    update({ columns });
  };
  const setCell = (row: number, column: number, value: string) => {
    const table = slot.table.map((cells, index) => (index === row + 1 ? cells.map((cell, at) => (at === column ? value : cell)) : cells));
    update({ table });
  };
  const removeRow = (row: number) => update({ table: slot.table.filter((_, index) => index !== row + 1) });
  const addRow = () => update({ table: [...slot.table, header.map(() => "")] });

  const counts = { provider: usableCount(draft.provider), bank: usableCount(draft.bank) };
  const blocked = !counts.provider || !counts.bank;
  const skipped = body.length - counts[tab];

  return createPortal(
    <motion.div className={styles.editorLayer} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}>
      <button type="button" className={styles.scrim} aria-label="Close" tabIndex={-1} onClick={onClose} />
      <motion.div role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.editor}
        initial={reduce ? false : { opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.25, ease: EASE }}>
        <div className={styles.editorHead}>
          <div className={styles.grow}>
            <h2 id={titleId}>Review what was read</h2>
            <p>Name the reference and amount columns, fix any cell, and remove rows that aren’t payments.</p>
          </div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close"><X size={17} aria-hidden /></button>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="File">
          {(["provider", "bank"] as const).map((kind) => (
            <button key={kind} type="button" role="tab" aria-selected={tab === kind} onClick={() => setTab(kind)}>
              {kind === "provider" ? <FileText size={14} aria-hidden /> : <Landmark size={14} aria-hidden />}
              {kind === "provider" ? "Provider payments" : "Bank statement"}<span>{counts[kind]}</span>
            </button>
          ))}
        </div>
        <div className={styles.grid}>
          <table>
            <thead>
              <tr>
                <th>#</th>
                {header.map((name, index) => (
                  <th key={index}>
                    <span className={styles.colName} title={name}>{name || `Column ${index + 1}`}</span>
                    <select className={styles.role} value={roleOf(index)} data-set={roleOf(index) || undefined} aria-label={`Use column ${name || index + 1} as`} onChange={(event) => setRole(index, event.target.value as Role | "")}>
                      <option value="">Not used</option>
                      {ROLES.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
                    </select>
                  </th>
                ))}
                <th aria-label="Row actions" />
              </tr>
            </thead>
            <tbody>
              {body.map((cells, row) => {
                const ok = usable(cells, slot.columns);
                return (
                  <tr key={row} data-skip={!ok || undefined}>
                    <td>{row + 1}</td>
                    {header.map((_, column) => (
                      <td key={column}>
                        <input className={styles.cell} value={cells[column] ?? ""} data-role={roleOf(column) || undefined} aria-label={`Row ${row + 1}, ${header[column] || `column ${column + 1}`}`} onChange={(event) => setCell(row, column, event.target.value)} />
                      </td>
                    ))}
                    <td className={styles.rowTools}>
                      {!ok ? <span className={styles.skip}>Skipped</span> : null}
                      <button type="button" className={styles.trash} onClick={() => removeRow(row)} aria-label={`Remove row ${row + 1}`}><Trash2 size={15} aria-hidden /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className={styles.editorFoot}>
          <button type="button" className={styles.secondary} onClick={addRow}><Plus size={15} aria-hidden />Add row</button>
          <p className={styles.summary}><b>{counts[tab]}</b> ready{skipped ? <> · <em>{skipped} skipped</em> (no reference or amount)</> : null}</p>
          <span className={styles.grow} />
          <button type="button" className={`${styles.primary} press`} disabled={blocked} onClick={() => onRun(draft)}>
            {blocked ? `Choose the columns in both files` : "Run the check"}{blocked ? null : <ArrowRight size={17} aria-hidden />}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

function usableCount(slot: Slot): number {
  return slot.table.slice(1).filter((row) => usable(row, slot.columns)).length;
}

/** Where every row went: one ring, a slice per outcome, the matched share in the middle. */
function AuditDonut({ counts, total, reduce, filter, onPick }: { counts: Record<AuditStatus, number>; total: number; reduce: boolean | null; filter: AuditStatus | "all"; onPick: (status: AuditStatus | "all") => void }) {
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const slices = ORDER.filter((status) => counts[status]);
  const gap = slices.length > 1 ? 3 : 0;
  let offset = 0;
  const arcs = slices.map((status) => {
    const share = counts[status] / total;
    const length = Math.max(0, share * circumference - gap);
    const arc = { status, length, offset };
    offset += share * circumference;
    return arc;
  });
  const percent = total ? Math.round((counts.matched / total) * 100) : 0;
  return (
    <div className={tools.donutPanel}>
      <div className={tools.donut} role="img" aria-label={`${counts.matched} of ${total} rows matched. ${slices.map((status) => `${STATUS_LABEL[status]} ${counts[status]}`).join(", ")}`}>
        <svg viewBox="0 0 160 160" aria-hidden="true">
          <circle cx="80" cy="80" r={radius} className={tools.donutTrack} />
          {arcs.map(({ status, length, offset: start }, index) => (
            <motion.circle key={status} cx="80" cy="80" r={radius} className={tools.donutArc} data-tone={TONE[status]} data-active={filter === status || undefined} data-dim={(filter !== "all" && filter !== status) || undefined}
              strokeDashoffset={-start}
              initial={reduce ? false : { strokeDasharray: `0 ${circumference}` }}
              animate={{ strokeDasharray: `${length} ${circumference - length}` }}
              transition={{ duration: 0.7, delay: index * 0.08, ease: EASE }}
              onClick={() => onPick(filter === status ? "all" : status)} />
          ))}
        </svg>
        <div className={tools.donutCenter}><strong>{percent}<small>%</small></strong><span>{counts.matched} of {total} matched</span></div>
      </div>
      <ul className={tools.donutLegend}>
        {slices.map((status) => (
          <li key={status}>
            <button type="button" data-tone={TONE[status]} aria-pressed={filter === status} onClick={() => onPick(filter === status ? "all" : status)}>
              <i aria-hidden />
              <span><strong>{STATUS_LABEL[status]}</strong><small>{MEANING[status]}</small></span>
              <b>{counts[status]}<em>{Math.round((counts[status] / total) * 100)}%</em></b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Results({ result, audited, orgCountry, filter, setFilter, reduce, onEdit }: {
  result: { lines: ReturnType<typeof auditPayments>; summary: ReturnType<typeof summarizeAudit>; skipped: number };
  audited: Record<Kind, Slot>; orgCountry?: string | null; filter: AuditStatus | "all"; setFilter: (status: AuditStatus | "all") => void; reduce: boolean | null; onEdit: () => void;
}) {
  const total = result.lines.length;
  const flagged = total - result.summary.counts.matched;
  const shown = result.lines.filter((line) => filter === "all" || line.status === filter).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const [used, setUsed] = useState<AuditParty | null>(audited.provider.party);
  const bank = audited.bank.party;
  return (
    <motion.section className={tools.results} aria-label="Audit results" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }}>
      <div className={styles.parties}>
        <div className={styles.party}>
          {used ? <ProviderLogo slug={used.slug} name={used.name} size={44} loading="eager" /> : <span className={styles.partyBlank}><FileText size={20} aria-hidden /></span>}
          <span>
            <small>Paid out by</small>
            <select className={styles.partyPick} value={used?.slug ?? ""} aria-label="Provider that paid out"
              onChange={(event) => setUsed(AUDIT_PROVIDERS.find((provider) => provider.slug === event.target.value) ?? null)}>
              <option value="">Pick the provider</option>
              {AUDIT_PROVIDERS.map((provider) => <option key={provider.slug} value={provider.slug}>{provider.name}</option>)}
            </select>
          </span>
        </div>
        <span className={styles.flowArrow} aria-hidden><i /><ArrowRight size={16} /></span>
        <div className={styles.party}>
          {bank ? <ProviderLogo slug={bank.slug} name={bank.name} size={44} loading="eager" /> : <span className={styles.partyBlank} data-kind="bank"><Landmark size={20} aria-hidden /></span>}
          <span><small>Credited to</small><strong>{bank?.name ?? "Your bank account"}</strong></span>
        </div>
      </div>
      <div className={styles.resultBar}>
        {audited.provider.example ? <p className={tools.example}>Example files: fictional payments, for trying the audit.</p> : null}
        <span className={styles.grow} />
        <button type="button" className={styles.secondary} onClick={onEdit}><PencilLine size={14} aria-hidden />Edit data</button>
        <button type="button" className={styles.secondary} onClick={() => { download("railor-payment-audit.csv", auditCsv(result.lines)); toast.success("Audit exported", "railor-payment-audit.csv"); }}><Download size={14} aria-hidden />Export CSV</button>
      </div>
      <div className={tools.tiles}>
        <div className={tools.tile} data-tone="good"><span>Matched</span><strong>{result.summary.counts.matched}<small> of {total}</small></strong></div>
        {result.summary.totals.map((totalRow) => (
          <div key={totalRow.currency} className={tools.tile} data-tone={totalRow.differenceMinor > 0 ? "bad" : "good"}>
            <span>{totalRow.differenceMinor > 0 ? "Arrived short" : totalRow.differenceMinor < 0 ? "Arrived over" : "Difference"} · {totalRow.currency}</span>
            <strong>{money(totalRow.differenceMinor, totalRow.currency)}<small> · {totalRow.bps ?? 0} bps</small></strong>
          </div>
        ))}
        <div className={tools.tile} data-tone={flagged ? "warn" : "good"}><span>Need a look</span><strong>{flagged}<small> {flagged === 1 ? "row" : "rows"}</small></strong></div>
      </div>
      <ProviderSavings used={used} bankSlug={bank?.slug ?? null} orgCountry={orgCountry} lines={result.lines} example={audited.provider.example} />
      <AuditDonut counts={result.summary.counts} total={total} reduce={reduce} filter={filter} onPick={setFilter} />
      <div className={tools.filters} role="group" aria-label="Show">
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All <span>{total}</span></button>
        {ORDER.filter((status) => result.summary.counts[status]).map((status) => (
          <button key={status} type="button" aria-pressed={filter === status} data-tone={TONE[status]} onClick={() => setFilter(status)}><i aria-hidden />{STATUS_LABEL[status]} <span>{result.summary.counts[status]}</span></button>
        ))}
      </div>
      <div className={tools.tableWrap}>
        <table className={tools.table + " " + styles.matches}>
          <thead><tr><th>Status</th><th>Reference</th><th className={tools.num}>Reported</th><th className={tools.num}>Credited</th><th className={tools.num}>Difference</th><th>Note</th></tr></thead>
          <tbody>
            {shown.map((line, index) => (
              <tr key={`${line.status}:${line.reference}:${line.provider?.line ?? ""}:${line.bank?.line ?? ""}:${index}`}>
                <td><span className={tools.status} data-tone={TONE[line.status]}>{STATUS_LABEL[line.status]}</span></td>
                <td className={tools.ref}>{line.reference}</td>
                <td data-label="Reported" className={tools.num}>{line.provider ? line.provider.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}</td>
                <td data-label="Credited" className={tools.num}>{line.bank ? line.bank.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}</td>
                <td data-label="Difference" className={tools.num} data-short={line.differenceMinor !== null && line.differenceMinor > 0 || undefined}>{line.differenceMinor === null ? "—" : line.differenceMinor === 0 ? "0" : <>{line.differenceMinor > 0 ? "−" : "+"}{money(line.differenceMinor, line.currency)}<small>{line.bps} bps</small></>}</td>
                <td className={tools.note}>{line.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.skipped ? <p className={tools.muted}>{result.skipped} rows had no reference or amount and were skipped.</p> : null}
      <p className={tools.muted}>Difference = reported − credited, in basis points of the reported amount (100 bps = 1%). Rows more than 5% apart are flagged, not matched.</p>
    </motion.section>
  );
}

const SOURCE_CURRENCIES = ["USD", "EUR", "GBP", "AUD", "CAD", "SGD", "AED", "CHF"];
const WELL_KNOWN = new Set(["wise", "skydo", "payoneer", "airwallex", "revolut", "paypal", "stripe", "xflow", "razorpay"]);

function whole(value: number, currency: string) {
  const text = Math.abs(Math.round(value)).toLocaleString(currency === "INR" ? "en-IN" : "en-US");
  return currency === "INR" ? `₹${text}` : `${text} ${currency}`;
}

/**
 * What the same payouts would have paid through other providers, at today's
 * prices on Railor. Not the rates of the days they were paid: those are gone,
 * and a report rarely states them. Said plainly under the list.
 */
function ProviderSavings({ used, bankSlug, orgCountry, lines, example }: { used: AuditParty | null; bankSlug?: string | null; orgCountry?: string | null; lines: ReturnType<typeof auditPayments>; example: boolean }) {
  const reduce = useReducedMotion();
  const paid = lines.filter((line) => line.provider);
  const fallbackBankCountry = bankCountry(bankSlug);
  const fallbackCurrency = (fallbackBankCountry ? countryCurrency(fallbackBankCountry) : null) ?? (orgCountry ? countryCurrency(orgCountry) : null) ?? "INR";
  const destination = paid.find((line) => line.currency && /^[A-Z]{3}$/.test(line.currency))?.currency ?? fallbackCurrency;
  const reported = paid.reduce((sum, line) => sum + (line.currency && line.currency !== destination ? 0 : line.provider!.amount), 0);
  const count = paid.length;
  const [source, setSource] = useState(destination === "USD" ? "EUR" : "USD");
  const effectiveSource = source === destination ? (destination === "USD" ? "EUR" : "USD") : source;
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; message: string } | { status: "ready"; rows: QuoteRow[]; amount: number }>({ status: "loading" });

  useEffect(() => {
    if (!count || !reported || effectiveSource === destination) return;
    const controller = new AbortController();
    const context = auditPriceContext(destination, { orgCountry, bankSlug });
    const quote = async (amount: number) => {
      const response = await fetch(`/api/prices?${new URLSearchParams({ from: effectiveSource, to: destination, amount: String(amount), market: "1", ...context })}`, { signal: controller.signal, cache: "no-store" });
      const body = (await response.json().catch(() => ({}))) as { rows?: QuoteRow[]; reference?: { rate: number } | null; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Prices couldn’t load right now.");
      return body;
    };
    setState({ status: "loading" });
    void (async () => {
      try {
        let amount = 1000;
        let body = await quote(amount);
        // Price a typical payout from this report: fixed fees weigh more on small payments.
        const typical = body.reference?.rate ? roundQuoteAmount(reported / count / body.reference.rate) : amount;
        if (Math.abs(typical - amount) / amount > 0.25) { amount = typical; body = await quote(amount); }
        setState({ status: "ready", rows: body.rows ?? [], amount });
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: "error", message: (error as Error).message || "Prices couldn’t load right now." });
      }
    })();
    return () => controller.abort();
  }, [effectiveSource, destination, reported, count, orgCountry, bankSlug]);

  const view: SavingsView | null = state.status === "ready" ? compareSavings(state.rows, state.amount, used?.slug ?? null, reported) : null;
  // The best few, plus the names people compare against anyway, wherever they rank.
  const others = view ? view.others.filter((other, index) => index < 4 || WELL_KNOWN.has(other.slug)).slice(0, 8) : [];
  const best = view?.used ? view.others.find((other) => other.complete) ?? null : null;
  const usedIsBest = Boolean(view?.used && best && best.difference <= 0);

  if (!count || !reported) return null;
  return (
    <section className={styles.savings} aria-label="Other providers for these payouts">
      <header className={styles.savingsHead}>
        <div>
          <h3>Same payouts, other providers</h3>
          <p>{whole(reported, destination)} reported across {count} {count === 1 ? "payout" : "payouts"}, priced at today’s rates</p>
        </div>
        <label className={styles.sourcePick}>
          <span>Client paid in</span>
          <select value={effectiveSource} onChange={(event) => setSource(event.target.value)}>
            {SOURCE_CURRENCIES.filter((code) => code !== destination).map((code) => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
      </header>

      {state.status === "loading" ? (
        <div className={styles.savingsLoading} role="status" aria-live="polite">
          {[0, 1, 2].map((index) => <span key={index} className={styles.skeletonRow} style={{ animationDelay: `${index * 120}ms` }}><i /><b /><em /></span>)}
          <span className="sr-only">Checking today’s prices</span>
        </div>
      ) : state.status === "error" ? (
        <p className={styles.savingsNote}>{state.message}</p>
      ) : view ? (
        <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: EASE }}>
          {view.used && best ? (
            <div className={styles.headline} data-tone={usedIsBest ? "good" : "save"}>
              <ProviderLogo slug={usedIsBest ? view.used.slug : best.slug} name={usedIsBest ? view.used.name : best.name} size={36} loading="eager" />
              <p>
                {usedIsBest
                  ? <><strong>{view.used.name} was the best complete price today.</strong> The next best, {best.name}, would have paid {whole(-best.difference, destination)} less.</>
                  : <><strong>Save {whole(best.difference, destination)} with {best.name}.</strong> That much more would have reached your bank for the same payouts.</>}
              </p>
            </div>
          ) : (
            <p className={styles.savingsNote}>
              {used ? `Railor has no price for ${used.name} on ${effectiveSource} → ${destination} today, so the savings can’t be worked out. Here’s what others pay per ${effectiveSource} 1.` : `Pick the provider that paid out, above, to see what you’d save. Here’s what others pay per ${effectiveSource} 1 today.`}
            </p>
          )}
          <ul className={styles.compareList}>
            {view.used ? <CompareRow saving={view.used} destination={destination} source={effectiveSource} you /> : null}
            {others.map((saving) => <CompareRow key={saving.slug} saving={saving} destination={destination} source={effectiveSource} showDifference={Boolean(view.used)} />)}
          </ul>
          <p className={styles.savingsNote}>
            Today’s prices for {effectiveSource} {view.quoteAmount.toLocaleString("en-US")} → {destination}, a typical payout in this report, applied to every payout. Not the rates on the days you were paid.{example ? " Example files: fictional payouts." : ""}
          </p>
        </motion.div>
      ) : null}
    </section>
  );
}

function CompareRow({ saving, destination, source, you = false, showDifference = true }: { saving: ReturnType<typeof compareSavings>["others"][number]; destination: string; source: string; you?: boolean; showDifference?: boolean }) {
  const tone = you ? "you" : saving.difference > 0.5 ? "save" : saving.difference < -0.5 ? "less" : "same";
  return (
    <li className={styles.compareRow} data-you={you || undefined}>
      <ProviderLogo slug={saving.slug} name={saving.name} size={32} />
      <span className={styles.compareName}>
        <strong>{saving.name}{you ? <em>You used</em> : null}</strong>
        <small>{saving.product ?? `${source} → ${destination}`}{saving.complete ? "" : " · some fees unconfirmed"}</small>
      </span>
      <span className={styles.compareRate}>{destination === "INR" ? "₹" : ""}{saving.rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{destination === "INR" ? "" : ` ${destination}`}<small> per {source}</small></span>
      {showDifference ? (
        <span className={styles.compareDiff} data-tone={tone}>
          {you ? "Your price" : tone === "save" ? `Save ${whole(saving.difference, destination)}` : tone === "less" ? `${whole(saving.difference, destination)} less` : "Same"}
        </span>
      ) : null}
    </li>
  );
}
