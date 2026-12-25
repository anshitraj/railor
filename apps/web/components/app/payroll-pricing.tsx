"use client";

import { useRecordResult } from "./result-history";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ChevronDown, CircleCheck, Download, FileSpreadsheet, FileText, HandCoins, Info, Loader2, Lock, Plus, RefreshCw, RotateCcw, Send, Sparkles, TrendingDown, UploadCloud, Wallet, Zap } from "lucide-react";
import { currencyFlagCode, Flag } from "@railor/ui";
import { RailorLoadingScreen } from "../railor-loading-screen";
import p from "./payroll-pricing.module.css";
import { FEE_LOW_BPS, FEE_MODERATE_BPS } from "../../lib/fee-level";
import { ProviderLogo } from "./provider-logo";
import { amountColumn, detectPayrollColumns, EXAMPLE_PAYROLL_CSV, PAYROLL_MAX_ROWS, readPayroll, sideForColumns, type AmountSide, type PayrollColumns, type PayrollQuote, type PayrollRow } from "../../lib/payroll";
import { parseCsv, readTable, type Table } from "../../lib/spreadsheet";
import { toast } from "../toast";
import { PayrollUpload } from "./payroll-upload";
import { PAY_FROM, type ImportedPay, type PayrollAccess } from "../../lib/payroll-platform";
import { PayslipImport, type PayslipFigures } from "./payslip-import";
import styles from "./company-tools.module.css";

// Outbound INR is priced per account (LRS), so a public comparison can't start there.
const PUBLICLY_PRICED = new Set(PAY_FROM.filter((code) => code !== "INR"));
const PAYSLIP_HEADER = ["Employee", "Country", "Currency", "Net pay"];

// Whole amounts stay whole ("1,700 USD"); anything with cents shows both digits ("2,883.90 USD").
function amount(value: number, currency: string, digits = 2) {
  const cents = Math.round(value * 100) % 100 !== 0;
  return `${value.toLocaleString("en-US", { minimumFractionDigits: cents ? digits : 0, maximumFractionDigits: digits })} ${currency}`;
}

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, "\"\"")}"` : safe;
};

const initials = (name: string) => name.replace(/\(.*?\)/g, "").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";

const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryName = (code: string) => { try { return regionNames?.of(code.toUpperCase()) ?? code; } catch { return code; } };

/** Same bands as the price page's fee chip: green up to 1%, yellow up to 3%, red above. */
const bpsLevel = (bps: number) => (bps <= FEE_LOW_BPS ? "low" : bps <= FEE_MODERATE_BPS ? "moderate" : "high");

/** "Wise · Business transfer" → "Business transfer": the provider's name is already shown. */
function shortProduct(product: string | null, provider: string): string | null {
  if (!product) return null;
  const name = provider.split(" · ")[0]!.toLowerCase();
  const parts = product.split(" · ");
  return parts[0]!.toLowerCase().startsWith(name) && parts.length > 1 ? parts.slice(1).join(" · ") : product;
}

type Sheet = { name: string; table: Table; columns: PayrollColumns; source: "file" | "example" | "payslips" | "platform" };

/**
 * Upload a payroll sheet (or payslips); each payout is priced on Railor's
 * comparison. Names stay in this browser — only amounts, currencies and
 * countries are sent. Amounts are either what the company sends or each
 * person's net pay; for net pay, the send amount is a mid-market estimate.
 */
export function PayrollPricing({ defaultCurrency, defaultCountry, countries, payslips, platforms }: { defaultCurrency: string; defaultCountry: string | null; countries: Array<{ value: string; label: string }>; platforms: PayrollAccess; payslips: { aiEnabled: boolean; sharedDemo: boolean; canUpload: boolean } }) {
  const reduce = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const [sourceCurrency, setSourceCurrency] = useState(PUBLICLY_PRICED.has(defaultCurrency) ? defaultCurrency : "USD");
  const [companyCountry, setCompanyCountry] = useState(countries.some((item) => item.value === defaultCountry) ? defaultCountry! : "");
  const [side, setSide] = useState<AmountSide>("send");
  const record = useRecordResult();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [priced, setPriced] = useState<{ side: AmountSide; currency: string; companyCountry: string; quotes: Map<string, PayrollQuote> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [importing, setImporting] = useState(false);

  // A price is only shown for the reading, currency and company country it was made for.
  const quotes = priced && priced.side === side && priced.currency === sourceCurrency && priced.companyCountry === companyCountry ? priced.quotes : null;
  const parsed = useMemo(() => (sheet ? readPayroll(sheet.table, sheet.columns, side, null) : null), [sheet, side]);
  const rows = useMemo(() => parsed?.rows.slice(0, PAYROLL_MAX_ROWS) ?? [], [parsed]);
  const extra = Math.max(0, (parsed?.rows.length ?? 0) - PAYROLL_MAX_ROWS);
  const receive = side === "receive";

  const totals = useMemo(() => {
    if (!quotes) return null;
    let sent = 0, cost = 0, spread = 0, complete = 0, land = 0, landSent = 0, landed = 0, landEstimate = false;
    const estimates = rows.filter((row) => quotes.get(row.id)?.status === "estimate").length;
    for (const row of rows) {
      const quote = quotes.get(row.id);
      if (quote?.netPay?.land) {
        landed += 1; land += quote.netPay.land.amount; landSent += quote.netPay.sent;
        if (quote.netPay.land.basis === "estimate" || quote.status === "estimate") landEstimate = true;
      }
      const usable = quote?.status === "priced" || (quote?.status === "estimate" && quote.best?.feeIncluded);
      if (!usable || !quote?.best || !quote.reference?.rate) continue;
      complete += 1; sent += quote.netPay?.sent ?? row.amount;
      if (quote.best.costMinor !== null) cost += quote.best.costMinor / 100 / quote.reference.rate;
      if (quote.spreadInSource) spread += quote.spreadInSource;
    }
    return {
      priced: complete, estimates, sent, cost, spread, bps: sent ? Math.round((cost / sent) * 10_000) : null,
      landed, land, landEstimate, aboveMid: land - landSent, aboveBps: landSent ? Math.round(((land - landSent) / landSent) * 10_000) : null,
    };
  }, [quotes, rows]);

  function load(next: Sheet) {
    setSheet(next);
    setSide((current) => sideForColumns(next.columns, next.source === "example" ? "receive" : current));
    setPriced(null);
  }

  async function choose(file: File | null | undefined) {
    if (!file || reading) return;
    setReading(true);
    try {
      if (!/\.(csv|xlsx)$/i.test(file.name)) throw new Error("Choose a CSV or XLSX spreadsheet.");
      const table = await readTable(file);
      if (table.length < 2) throw new Error("This sheet has no rows under the header.");
      record({ kind: "payroll", href: "/app/payroll", title: "Payroll sheet imported",
        subtitle: `${table.length - 1} row${table.length === 2 ? "" : "s"} · ${file.name.toLowerCase().endsWith(".csv") ? "CSV" : "XLSX"}` });
      load({ name: file.name, table, columns: detectPayrollColumns(table[0]!), source: "file" });
      setImporting(false);
    } catch (error) {
      toast.error(`Couldn’t read ${file.name}`, (error as Error).message);
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }

  function useExample() {
    const table = parseCsv(EXAMPLE_PAYROLL_CSV);
    load({ name: "example-payroll.csv", table, columns: detectPayrollColumns(table[0]!), source: "example" });
    setImporting(false);
  }

  function addPayRun(name: string, payouts: ImportedPay[]) {
    record({ kind: "payroll", href: "/app/payroll", title: "Payroll run imported",
      subtitle: payouts.length + (payouts.length === 1 ? " payout" : " payouts") });
    const table = [PAYSLIP_HEADER, ...payouts.map((row, index) =>
      ["Employee " + (index + 1), row.country ?? "", row.currency, String(row.amount)])];
    load({ name, table, columns: detectPayrollColumns(PAYSLIP_HEADER), source: "platform" });
  }

  function addPayslips(figures: PayslipFigures[]) {
    if (figures.length) record({ kind: "payroll", href: "/app/payroll", title: "Payslips imported",
      subtitle: `${figures.length} payslip${figures.length === 1 ? "" : "s"} added to payroll` });
    const base = sheet?.source === "payslips" ? sheet.table : [PAYSLIP_HEADER];
    const table = [...base, ...figures.map((figure) => [figure.label, figure.country ?? "", figure.currency ?? "", figure.netPay ?? ""])];
    load({ name: "Imported payslips", table, columns: detectPayrollColumns(PAYSLIP_HEADER), source: "payslips" });
    setImporting(false);
  }

  async function priceAll() {
    if (!rows.length) return;
    if (!companyCountry) {
      toast.error("Choose your company’s country", "It decides which providers can take your company as a customer.");
      return;
    }
    const request = { side, currency: sourceCurrency, companyCountry };
    setBusy(true);
    try {
      const response = await fetch("/api/payroll", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceCurrency, companyCountry, amountSide: side, payouts: rows.map((row) => ({ id: row.id, amount: row.amount, currency: row.currency, country: row.country })) }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Payroll pricing failed. Try again.");
      const priced = (body.quotes as PayrollQuote[]).filter(q => q.status === "priced" || q.status === "estimate");
      if (priced.length) record({ kind: "payroll", href: "/app/payroll",
        title: sheet?.source === "example" ? "Example payroll priced" : "Payroll pricing",
        subtitle: `${priced.length} of ${rows.length} payout${rows.length === 1 ? "" : "s"} priced · ${sourceCurrency} → ${[...new Set(rows.map(r => r.currency))].join(", ")}` });
      setPriced({ ...request, quotes: new Map((body.quotes as PayrollQuote[]).map((quote) => [quote.id, quote])) });
    } catch (error) {
      toast.error("Couldn’t price this payroll", (error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const header = receive
      ? ["Employee", "Country", "Payout currency", "Net pay", `Send estimate (${sourceCurrency}, mid-market)`, "Mid-market rate", "Best option", "Product", "Arrives", "Short (-) / over (+)", "Shortfall (bps)", `Send to land net pay (${sourceCurrency})`, "Send-to-land basis", "Data status", "Note"]
      : ["Employee", "Country", "Payout currency", `Sent (${sourceCurrency})`, "Best option", "Product", "Arrives", "Cost vs mid-market", "Cost (bps)", "Gap to priciest option", "Data status", "Note"];
    const body = rows.map((row) => {
      const quote = quotes?.get(row.id);
      const best = quote?.best;
      const net = quote?.netPay;
      return receive
        ? [row.name, row.country ?? "", row.currency, row.amount, net?.sent ?? "", net?.midRate ?? "", best?.provider ?? "", best?.product ?? "", best ? best.recipientAmount : "", net?.gap?.amount ?? "", net?.gap?.bps ?? "", net?.land?.amount ?? "", net?.land ? (net.land.basis === "provider_quote" ? `${net.land.provider} quote for the exact amount` : `Estimate from ${net.land.provider}'s price`) : "", best?.dataStatus ?? "", quote?.reason ?? ""]
        : [row.name, row.country ?? "", row.currency, row.amount, best?.provider ?? "", best?.product ?? "", best ? best.recipientAmount : "", best?.costMinor != null ? (best.costMinor / 100).toFixed(2) : "", best?.bps ?? "", quote?.spread ?? "", best?.dataStatus ?? "", quote?.reason ?? ""];
    });
    const url = URL.createObjectURL(new Blob([[header, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "railor-payroll-pricing.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Payroll pricing exported", "railor-payroll-pricing.csv");
  }

  const where = (line: number) => (sheet?.source === "payslips" ? sheet.table[line - 1]?.[0] ?? `line ${line}` : `line ${line}`);
  const missing = sheet ? (amountColumn(sheet.columns, side) === null ? "an amount" : sheet.columns.currency === null ? "a currency" : null) : null;

  return (
    <div className={`${styles.tool} ${!sheet && !importing ? p.uploadShell : ""}`} data-upload={!sheet && !importing}>
      <div className={p.toolbar}>
        <label className={p.payFrom}>
          <span className={p.payFromLabel}>Pay from</span>
          <span className={p.currency}>
            {currencyFlagCode(sourceCurrency) ? <Flag code={currencyFlagCode(sourceCurrency)!} size={20} round /> : null}
            <b className={p.currencyCode}>{sourceCurrency}</b>
            <select value={sourceCurrency} onChange={(event) => setSourceCurrency(event.target.value)} aria-label="Currency you pay from">{PAY_FROM.map((code) => <option key={code} value={code}>{code}</option>)}</select>
            <ChevronDown size={14} aria-hidden />
          </span>
        </label>
        <label className={p.payFrom}>
          <span className={p.payFromLabel}>Company in</span>
          <span className={p.currency}>
            {companyCountry ? <Flag code={companyCountry} size={20} round /> : null}
            <b className={p.currencyCode}>{companyCountry || "Country"}</b>
            <select value={companyCountry} onChange={(event) => setCompanyCountry(event.target.value)} aria-label="Country your company is in">
              {companyCountry ? null : <option value="">Choose a country</option>}
              {countries.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden />
          </span>
        </label>
        <p className={p.privacy}><span><Lock size={12} aria-hidden /></span>Price checks exclude employee names.</p>
        <span className={styles.grow} />
        <div className={p.toolActions}>
          {sheet ? <button type="button" className={`${p.ghost} press`} onClick={() => { setSheet(null); setPriced(null); }}><RotateCcw size={14} aria-hidden />Start over</button> : null}
          {sheet || importing ? (
            <button type="button" className={p.ghost} disabled={reading} onClick={useExample}><Sparkles size={14} aria-hidden />Use example sheet</button>
          ) : (
            <a className={p.ghost} href="data:text/csv;charset=utf-8,Employee%2CCountry%2CCurrency%2CNet%20pay%0D%0A" download="payroll-template.csv"><Download size={15} aria-hidden />Download template</a>
          )}
        </div>
      </div>

      {importing ? <PayslipImport {...payslips} onImported={addPayslips} onClose={() => setImporting(false)} /> : null}

      <input ref={input} type="file" hidden disabled={reading} accept=".csv,.xlsx,text/csv" aria-label="Choose a payroll sheet" onChange={(event) => void choose(event.target.files?.[0])} />
      {!sheet ? (
        importing ? null : <PayrollUpload platforms={platforms} onImport={addPayRun} sourceCurrency={sourceCurrency}
          onCurrency={setSourceCurrency}
          reading={reading} onChoose={() => input.current?.click()} onDrop={choose} onExample={useExample} onPayslips={() => setImporting(true)} />
      ) : (
        <section className={`${styles.results} ${p.results}`} aria-label="Payroll" aria-busy={busy}>
          <div className={p.sheetCard}>
            <span className={p.sheetIcon} data-kind={sheet.source}>{sheet.source === "payslips" ? <FileText size={20} aria-hidden /> : <FileSpreadsheet size={20} aria-hidden />}</span>
            <span className={p.sheetMeta}>
              <strong>{sheet.name}{sheet.source === "example" ? <em>Example</em> : null}</strong>
              <small>{rows.length} {rows.length === 1 ? "payout" : "payouts"} · {new Set(rows.map((row) => row.currency)).size} currencies{extra ? ` · first ${PAYROLL_MAX_ROWS} priced, ${extra} more skipped` : ""}{sheet.source === "example" ? " · fictional people" : ""}</small>
            </span>
            <span className={p.flags} aria-hidden>
              {[...new Set(rows.map((row) => row.country).filter(Boolean))].slice(0, 6).map((code) => <Flag key={code} code={code!} size={22} round />)}
            </span>
            {sheet.source === "payslips" ? <button type="button" className={`${p.ghost} press`} onClick={() => setImporting(true)}><Plus size={14} aria-hidden />Add payslips</button> : <button type="button" className={`${p.ghost} press`} onClick={() => input.current?.click()}><UploadCloud size={14} aria-hidden />Replace</button>}
          </div>

          {sheet.source === "platform" ? <p className={styles.estimateNote}>Imported net pay in each employee’s currency. Review amounts before comparing. Your payroll platform may handle payments directly.</p> : <div className={p.sideRow}>
            <span id="payroll-side">Amounts in my sheet are</span>
            <div role="group" aria-labelledby="payroll-side" className={p.segment}>
              {([["send", <><Send size={14} aria-hidden />What I send <b>{sourceCurrency}</b></>], ["receive", <><HandCoins size={14} aria-hidden />What each person receives <b>their currency</b></>]] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={side === value} onClick={() => setSide(value)}>
                  {side === value ? <motion.span layoutId="payroll-side-thumb" className={p.segmentThumb} transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.38, bounce: 0.18 }} /> : null}
                  <span className={p.segmentLabel}>{label}</span>
                </button>
              ))}
            </div>
          </div>}
          {receive ? <p className={styles.estimateNote}><strong>Estimated send amounts.</strong> Railor prices by what you send, so each send amount is the net pay at the mid-market rate, priced and then checked against the net pay. Where Wise is best, “send to land it” is Wise’s own quote for the exact amount; otherwise it’s scaled from the best option’s price.</p> : null}

          {missing ? <p className={styles.warn}>Railor couldn’t find {missing} column. Name the columns “{receive ? "Net pay" : "Amount to send"}” and “Currency”.</p> : null}
          {totals && totals.estimates ? <p className={styles.estimateNote}><strong>{totals.estimates} of {rows.length} {totals.estimates === 1 ? "price is an estimate" : "prices are estimates"}.</strong> {totals.estimates === 1 ? "It is" : "They are"} the provider’s own public price for a standard transfer, fee included. Whether your company’s account gets the same price isn’t confirmed, so {totals.estimates === 1 ? "it isn’t" : "they aren’t"} ranked as the best option. Connect your provider account for exact prices.</p> : null}
          {totals && !totals.priced && !totals.estimates && !totals.landed ? <p className={styles.warn}>None of these payouts could be priced from {sourceCurrency}. {sourceCurrency === "INR" ? "Outbound INR prices depend on your own account; try paying from USD or EUR." : "Check the currencies, or try again shortly."}</p> : null}
          {receive && totals?.landed ? (
            <div className={p.tiles}>
              <Tile icon={<CircleCheck size={17} />} tone="good" label="Net pay covered" value={totals.landed} format={(n) => String(Math.round(n))} unit={` of ${rows.length}`} note={totals.estimates ? `${totals.estimates} estimates` : "payouts"} reduce={reduce} />
              <Tile icon={<Wallet size={17} />} label="Send to land every net pay" value={Math.ceil(totals.land)} format={(n) => `≈ ${amount(Math.round(n), sourceCurrency, 0)}`} note={totals.landEstimate ? "estimate" : "provider quotes"} reduce={reduce} />
              <Tile icon={<TrendingDown size={17} />} tone={totals.aboveMid > 0 ? "bad" : undefined} label="Above the mid-market amount" value={Math.round(totals.aboveMid)} format={(n) => `≈ ${amount(Math.round(n), sourceCurrency, 0)}`} note={totals.aboveBps !== null ? `${totals.aboveBps} bps` : undefined} reduce={reduce} />
            </div>
          ) : !receive && totals?.priced ? (
            <div className={p.tiles}>
              <Tile icon={<CircleCheck size={17} />} tone="good" label="Priced" value={totals.priced} format={(n) => String(Math.round(n))} unit={` of ${rows.length}`} note={totals.estimates ? `${totals.estimates} estimates` : "payouts"} reduce={reduce} />
              <Tile icon={<Wallet size={17} />} label="Best options cost" value={Math.round(totals.cost)} format={(n) => `≈ ${amount(Math.round(n), sourceCurrency, 0)}`} note={totals.bps !== null ? `${totals.bps} bps of ${amount(Math.round(totals.sent), sourceCurrency, 0)}` : undefined} level={totals.bps !== null ? bpsLevel(totals.bps) : undefined} reduce={reduce} />
              {totals.spread > 0 ? <Tile icon={<TrendingDown size={17} />} tone="bad" label="Priciest options would lose" value={Math.round(totals.spread)} format={(n) => `≈ ${amount(Math.round(n), sourceCurrency, 0)}`} note="more" reduce={reduce} /> : null}
            </div>
          ) : null}
          <div className={`${styles.tableWrap} ${p.tableCard}`} data-busy={busy || undefined}>
            <AnimatePresence>{busy ? <PricingOverlay key="pricing" count={rows.length} currencies={[...new Set(rows.map((row) => row.currency))]} reduce={reduce} /> : null}</AnimatePresence>
            <table className={`${styles.table} ${p.table}`}>
              <thead>
                {receive
                  ? <tr><th>Employee</th><th className={styles.num}>Net pay</th><th className={styles.num}>Sends ≈</th><th>Best option</th><th className={styles.num}>Arrives</th><th className={styles.num}>vs net pay</th></tr>
                  : <tr><th>Employee</th><th className={styles.num}>Sends</th><th>Best option</th><th className={styles.num}>Arrives</th><th className={styles.num}>Cost vs mid-market</th><th className={styles.num}>Gap to priciest</th></tr>}
              </thead>
              <tbody>
                {rows.map((row: PayrollRow, index) => {
                  const quote = quotes?.get(row.id);
                  const net = quote?.netPay;
                  const estimate = quote?.status === "estimate";
                  return (
                    <motion.tr key={`${row.id}:${quotes ? "priced" : "draft"}`} initial={reduce || !quotes ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(index, 12) * 0.045, ease: [0.23, 1, 0.32, 1] }}>
                      <td>
                        <div className={p.who}>
                          <span className={p.initials} aria-hidden>{initials(row.name)}</span>
                          <span>
                            <strong className={styles.person}>{row.name}</strong>
                            <small className={p.where}>
                              {row.country ? <Flag code={row.country} size={13} round /> : null}
                              {row.country ? countryName(row.country) : row.unreadCountry ? `Can’t read country “${row.unreadCountry}”` : "Country not given"} · {row.currency}
                            </small>
                          </span>
                        </div>
                      </td>
                      {receive ? (
                        <>
                          <td className={styles.num}>{amount(row.amount, row.currency)}</td>
                          <td className={styles.num}>{net && quote?.status !== "same_currency" ? <>≈ {amount(net.sent, sourceCurrency)}<small>at mid-market</small></> : quote?.status === "same_currency" ? amount(row.amount, sourceCurrency) : "—"}</td>
                        </>
                      ) : <td className={styles.num}>{amount(row.amount, sourceCurrency)}</td>}
                      <td>
                        {quote?.best ? (
                          <div className={p.option}>
                            <ProviderLogo slug={quote.best.slug ?? quote.best.provider} name={quote.best.provider} src={quote.best.logoUrl ?? undefined} size={34} loading="eager" />
                            <span className={p.optionText}>
                              <strong className={styles.person}>
                                {quote.best.provider.split(" · ")[0]}
                                {estimate ? <span className={styles.estimate} title={quote.reason}>Estimate<Info size={11} aria-hidden /></span> : null}
                              </strong>
                              <small className={styles.sub}>{shortProduct(quote.best.product, quote.best.provider) ?? quote.best.dataStatus}{!estimate && quote.options ? ` · ${quote.options} compared` : ""}</small>
                            </span>
                          </div>
                        ) : quote ? <small className={styles.sub}>{quote.reason}</small> : <span className={p.pending}>{busy ? <><Loader2 size={13} className={styles.spin} aria-hidden />Pricing…</> : "Not priced yet"}</span>}
                      </td>
                      <td className={styles.num}>{quote?.best ? <strong className={p.arrives}>{estimate ? "≈ " : ""}{amount(quote.best.recipientAmount, row.currency)}</strong> : "—"}</td>
                      {receive ? (
                        <td className={styles.num} data-short={net?.gap?.kind === "short" || undefined} data-over={net?.gap?.kind === "over" || undefined}>
                          {net?.gap ? <>{net.gap.kind === "exact" ? "Exact" : `${estimate ? "≈ " : ""}${net.gap.kind === "short" ? "−" : "+"}${amount(Math.abs(net.gap.amount), row.currency)}`}<small>{net.gap.kind === "short" ? `short · ${net.gap.bps} bps` : net.gap.kind === "over" ? "over" : "net pay"}</small></> : quote?.best ? <>—<small>fee not included</small></> : "—"}
                          {net?.land ? <small>Send {amount(net.land.amount, sourceCurrency)} to land it · {net.land.basis === "provider_quote" ? `${net.land.provider} quote` : "estimate"}</small> : null}
                        </td>
                      ) : (
                        <>
                          <td className={styles.num}>{quote?.best?.costMinor != null ? <>{estimate ? "≈ " : ""}{amount(quote.best.costMinor / 100, row.currency)}{quote.best.bps !== null ? <span className={p.bpsChip} data-level={bpsLevel(quote.best.bps)}>{quote.best.bps} bps</span> : null}</> : "—"}</td>
                          <td className={styles.num} data-short={quote?.spread ? true : undefined}>{quote?.spread ? amount(quote.spread, row.currency) : "—"}</td>
                        </>
                      )}
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {parsed?.skipped.length ? <p className={styles.muted}>Skipped {parsed.skipped.length} {parsed.skipped.length === 1 ? "row" : "rows"}: {parsed.skipped.slice(0, 3).map((item) => `${where(item.line)} (${item.reason})`).join(", ")}{parsed.skipped.length > 3 ? "…" : ""}</p> : null}
          <div className={p.actionBar}>
            <p className={p.footnote}><Info size={13} aria-hidden />{receive
              ? `Send amounts, shortfalls and totals are estimates from the mid-market rate, in ${sourceCurrency}. Confirm each price with the provider before paying.`
              : `Costs are measured against the mid-market rate and converted back to ${sourceCurrency} at that rate, so totals are approximate. Confirm each price with the provider before paying.`}</p>
            <span className={styles.grow} />
            {quotes ? <button type="button" className={`${p.ghost} press`} onClick={exportCsv}><Download size={14} aria-hidden />Export CSV</button> : null}
            <button type="button" className={`${p.cta} press`} data-busy={busy || undefined} disabled={busy || !rows.length} onClick={priceAll}>
              <span className={p.ctaShine} aria-hidden />
              {busy ? <Loader2 size={16} className={styles.spin} aria-hidden /> : quotes ? <RefreshCw size={16} aria-hidden /> : <Zap size={16} aria-hidden />}
              {busy ? `Pricing ${rows.length} payouts…` : quotes ? "Price again" : `Price ${rows.length} payouts`}
              {!busy && !quotes ? <ArrowRight size={16} aria-hidden /> : null}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/** A summary figure that counts up once when it first appears. */
function Tile({ icon, label, value, format, unit, note, tone, level, reduce }: {
  icon: ReactNode; label: string; value: number; format: (value: number) => string; unit?: string; note?: string;
  tone?: "good" | "bad"; level?: "low" | "moderate" | "high"; reduce: boolean | null;
}) {
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) { setShown(value); return; }
    const controls = animate(0, value, { duration: 0.9, ease: [0.23, 1, 0.32, 1], onUpdate: setShown });
    return () => controls.stop();
  }, [value, reduce]);
  return (
    <motion.div className={p.tile} data-tone={tone} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}>
      <span className={p.tileIcon} aria-hidden>{icon}</span>
      <span className={p.tileLabel}>{label}</span>
      <strong className={p.tileValue}>{format(shown)}{unit ? <small>{unit}</small> : null}</strong>
      {note ? <span className={p.tileNote}>{level ? <i data-level={level} aria-hidden /> : null}{note}</span> : null}
    </motion.div>
  );
}

const STEPS = ["Reading live rates", "Checking each provider’s fees", "Matching who can pay each country", "Ranking the best option per person"];

/**
 * Shown over the table while payroll is priced: a frosted pane with the Railor
 * mark and full Railor logo, the providers being asked circling it, and the step
 * it is on.
 */
function PricingOverlay({ count, currencies }: { count: number; currencies: string[]; reduce?: boolean | null }) {
  return (
    <RailorLoadingScreen
      variant="overlay"
      title={`Pricing ${count} ${count === 1 ? "payout" : "payouts"}`}
      steps={STEPS}
      currencies={currencies}
      showOrbiters
    />
  );
}
