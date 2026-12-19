import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { AUDIT_PROVIDERS, auditPriceContext, bankCountry, detectBank, detectProvider } from "./audit-parties";
import { auditCsv, auditPayments, detectAuditColumns, EXAMPLE_BANK_CSV, EXAMPLE_PROVIDER_CSV, readAuditRows, summarizeAudit } from "./payment-audit";
import { parseAmount, parseCsv, parseXlsx } from "./spreadsheet";

function load(csv: string, kind: "provider" | "bank") {
  const table = parseCsv(csv);
  return readAuditRows(table, detectAuditColumns(table[0]!, kind)).rows;
}

describe("spreadsheet reading", () => {
  it("parses quoted CSV fields, doubled quotes, CRLF and semicolons", () => {
    expect(parseCsv("﻿a,b\r\n\"x, y\",\"say \"\"hi\"\"\"\r\n")).toEqual([["a", "b"], ["x, y", "say \"hi\""]]);
    expect(parseCsv("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("reads money cells in Indian, European and bracketed formats", () => {
    expect(parseAmount("1,23,456.78")).toBe(123456.78);
    expect(parseAmount("INR 1,234")).toBe(1234);
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("(1,000.00)")).toBe(-1000);
    expect(parseAmount("")).toBeNull();
  });

  it("reads the first worksheet of an .xlsx file, shared and inline strings", async () => {
    const files: Record<string, string> = {
      "xl/sharedStrings.xml": "<sst><si><t>Name</t></si><si><t>Amount</t></si><si><r><t>Asha</t></r><r><t> R</t></r></si></sst>",
      "xl/worksheets/sheet1.xml": "<worksheet><sheetData><row r=\"1\"><c r=\"A1\" t=\"s\"><v>0</v></c><c r=\"B1\" t=\"s\"><v>1</v></c></row><row r=\"2\"><c r=\"A2\" t=\"s\"><v>2</v></c><c r=\"C2\"><v>1500.5</v></c></row><row r=\"3\"><c r=\"A3\" t=\"inlineStr\"><is><t>Tom &amp; Co</t></is></c><c r=\"B3\"><v>42</v></c></row></sheetData></worksheet>",
    };
    const zip = buildZip(files);
    expect(await parseXlsx(zip)).toEqual([["Name", "Amount"], ["Asha R", "", "1500.5"], ["Tom & Co", "42"]]);
  });
});

describe("payment audit", () => {
  const lines = auditPayments(load(EXAMPLE_PROVIDER_CSV, "provider"), load(EXAMPLE_BANK_CSV, "bank"));
  const by = (reference: string) => lines.find((line) => line.reference === reference)!;

  it("finds the reference inside bank narrations and measures the shortfall in bps", () => {
    expect(by("INV-2041")).toMatchObject({ status: "matched", differenceMinor: 0, bps: 0 });
    expect(by("INV-2042")).toMatchObject({ status: "matched", differenceMinor: 43_000, bps: 46 });
    expect(by("INV-2044")).toMatchObject({ status: "matched", differenceMinor: 369_000, bps: 132 });
  });

  it("flags what can't be trusted instead of pairing it", () => {
    expect(by("INV-2043").status).toBe("missing_at_bank");
    expect(by("INV-2045")).toMatchObject({ status: "duplicate", note: expect.stringContaining("credited twice") });
    expect(by("INV-2046")).toMatchObject({ status: "check_amount", bps: 1810 });
    expect(by("UPI/REF77310/SELF").status).toBe("not_in_report");
  });

  it("says why a credit has no provider row instead of a bare 'not in report'", () => {
    expect(by("UPI/REF77310/SELF").note).toMatch(/your own accounts/);
    const [rowWithoutReference] = auditPayments(load("Reference,Recipient amount\nINV-9,5000", "provider"), load("Narration,Credit\nNEFT CR 4999.50,4999.50", "bank"));
    expect(rowWithoutReference).toMatchObject({ status: "missing_at_bank", note: expect.stringContaining("close in amount") });
    const credit = auditPayments(load("Reference,Recipient amount\nINV-9,5000", "provider"), load("Narration,Credit\nNEFT CR 4999.50,4999.50", "bank")).find((line) => line.status === "not_in_report");
    expect(credit?.note).toMatch(/close to INV-9/);
    expect(auditPayments([], load("Narration,Credit\nUPI/123/JOHN,900", "bank"))[0]!.note).toMatch(/UPI credit/);
    expect(auditPayments([], load("Narration,Credit\nINT.PD:01-10,12.5", "bank"))[0]!.note).toMatch(/interest/i);
  });

  it("calls a credit claimed by two reported payments ambiguous", () => {
    const provider = load("Reference,Recipient amount\nACME-77,100\nACME-77X,100", "provider");
    const bank = load("Narration,Credit\nACME-77X PAYMENT,100", "bank");
    expect(auditPayments(provider, bank).filter((line) => line.status === "ambiguous")).toHaveLength(2);
  });

  it("totals matched rows per currency and exports formula-safe CSV", () => {
    const summary = summarizeAudit(lines);
    expect(summary.counts).toMatchObject({ matched: 3, missing_at_bank: 1, duplicate: 1, check_amount: 1, not_in_report: 1 });
    expect(summary.totals).toEqual([{ currency: "INR", reported: 531_850.4, credited: 527_730.4, differenceMinor: 412_000, bps: 77 }]);
    const csv = auditCsv([{ ...lines[0]!, note: "=HYPERLINK(\"x\")" }]);
    expect(csv.split("\r\n")[1]).toContain("\"'=HYPERLINK(\"\"x\"\")\"");
  });
});

describe("global payment audit parties & receiving context", () => {
  it("detects global EOR, MoR, and regional receiving providers", () => {
    const cases: Array<[string, string, string]> = [
      ["deel-payouts-2026.csv", "", "deel"],
      ["remote_payouts.csv", "", "remote"],
      ["statement.pdf", "Remote.com Payout Statement\nRemote Technology Inc.", "remote"],
      ["oyster_hr_oct.pdf", "", "oyster"],
      ["report.csv", "Multiplier Technologies payroll payout", "multiplier"],
      ["revolut_business_export.csv", "", "revolut"],
      ["mercury-transfers.csv", "", "mercury"],
      ["higlobe_payouts.csv", "", "higlobe"],
      ["husky_remessas.csv", "", "husky"],
      ["raenest-oct.csv", "", "raenest"],
      ["report.pdf", "Geegpay USD wallet withdrawal", "raenest"],
      ["grey_payouts.csv", "", "grey"],
      ["cleva-payouts.csv", "", "cleva"],
      ["elevate-pay-statement.pdf", "", "elevate-pay"],
      ["report.pdf", "DolarApp USD transfer", "arq"],
      ["arq-payouts.csv", "", "arq"],
      ["paddle-payouts.csv", "", "paddle"],
      ["creem_payouts.csv", "", "creem"],
      ["dodo-payments-oct.csv", "", "dodo-payments"],
      ["polar-sh-payouts.csv", "", "polar"],
      ["stripe_payouts.csv", "", "stripe"],
      ["paypal_settlement.csv", "", "paypal"],
    ];
    for (const [fileName, text, slug] of cases) {
      expect(detectProvider(fileName, text)?.slug).toBe(slug);
    }
    // Common English "remote" in invoice text should not override another provider.
    expect(detectProvider("report.csv", "Wise Business\nRemote engineering services\nRemote dev work")?.slug).toBe("wise");
    // All newly added canonical slugs are exposed in the provider picker.
    const slugs = new Set(AUDIT_PROVIDERS.map((p) => p.slug));
    for (const expected of [
      "deel", "remote", "oyster", "multiplier", "revolut", "mercury",
      "higlobe", "husky", "raenest", "grey", "cleva", "elevate-pay",
      "arq", "paddle", "creem", "dodo-payments", "polar", "stripe", "paypal",
    ]) {
      expect(slugs.has(expected)).toBe(true);
    }
  });

  it("detects global banks across US, GB, EU, CA, AU, SG, AE, BR, MX, PH, and NG without fabricated IFSCs", () => {
    const cases: Array<[string, string, string, string]> = [
      // US
      ["statement.pdf", "JPMorgan Chase Bank, N.A.\nChase Total Business Checking", "chase", "US"],
      ["statement.pdf", "Bank of America Business Advantage", "bank-of-america", "US"],
      ["statement.pdf", "Wells Fargo Bank, N.A.", "wells-fargo", "US"],
      ["statement.pdf", "Citibank, N.A. Commercial Account", "citibank", "US"],
      ["mercury_statement.csv", "", "mercury", "US"],
      ["brex_cash_oct.csv", "", "brex", "US"],
      // GB
      ["statement.pdf", "Barclays Bank UK PLC", "barclays", "GB"],
      ["statement.pdf", "HSBC UK Bank plc Business Account", "hsbc-uk", "GB"],
      ["statement.pdf", "Lloyds Bank plc Business Current Account", "lloyds", "GB"],
      ["monzo_business.csv", "", "monzo", "GB"],
      ["starling_statement.csv", "", "starling", "GB"],
      // EU
      ["statement.pdf", "Deutsche Bank AG Kontoauszug", "deutsche-bank", "DE"],
      ["statement.pdf", "ING Bank N.V. Zakelijke rekening", "ing", "NL"],
      ["ing_statement_2026.csv", "", "ing", "NL"],
      ["n26-business.csv", "", "n26", "DE"],
      ["statement.pdf", "BNP Paribas Relevé de compte", "bnp-paribas", "FR"],
      ["statement.pdf", "Banco Santander S.A.", "santander", "ES"],
      // CA
      ["statement.pdf", "Royal Bank of Canada Business Account", "rbc", "CA"],
      ["statement.pdf", "TD Canada Trust Business Chequing", "td-canada-trust", "CA"],
      // AU
      ["statement.pdf", "Commonwealth Bank of Australia", "commbank", "AU"],
      ["statement.pdf", "ANZ Bank Business Essentials", "anz", "AU"],
      // SG
      ["statement.pdf", "DBS Bank Ltd Corporate Account", "dbs", "SG"],
      ["statement.pdf", "OCBC Bank Business Banking", "ocbc", "SG"],
      ["statement.pdf", "United Overseas Bank Limited UOB", "uob", "SG"],
      // AE
      ["statement.pdf", "Emirates NBD Bank PJSC", "emirates-nbd", "AE"],
      ["statement.pdf", "Abu Dhabi Commercial Bank ADCB", "adcb", "AE"],
      ["statement.pdf", "First Abu Dhabi Bank PJSC", "first-abu-dhabi-bank", "AE"],
      // BR
      ["statement.pdf", "Nu Pagamentos S.A. Nubank", "nubank", "BR"],
      ["statement.pdf", "Itaú Unibanco S.A. Extrato", "itau", "BR"],
      ["statement.pdf", "Banco Bradesco S.A.", "bradesco", "BR"],
      // MX
      ["statement.pdf", "BBVA México, S.A. Estado de cuenta", "bbva-mexico", "MX"],
      ["statement.pdf", "Banco Mercantil del Norte Banorte", "banorte", "MX"],
      // PH
      ["statement.pdf", "BDO Unibank, Inc. Account Statement", "bdo-unibank", "PH"],
      ["statement.pdf", "Bank of the Philippine Islands BPI", "bpi-ph", "PH"],
      ["statement.pdf", "UnionBank of the Philippines", "unionbank-ph", "PH"],
      // NG
      ["statement.pdf", "Guaranty Trust Bank GTBank Statement", "gtbank", "NG"],
      ["statement.pdf", "Access Bank Plc Corporate Statement", "access-bank", "NG"],
      ["statement.pdf", "Zenith Bank Plc Account Statement", "zenith-bank", "NG"],
    ];
    for (const [fileName, text, slug, country] of cases) {
      expect(detectBank(fileName, text)?.slug).toBe(slug);
      expect(bankCountry(slug)).toBe(country);
    }
    // Preserve Indian bank IFSC detection and avoid false positives on short abbreviations like "TD".
    expect(detectBank("statement.pdf", "HDFC BANK LTD\nIFSC HDFC0001234\nTD MATURITY")?.slug).toBe("hdfc-bank");
  });

  it("builds non-INR receiving price context cleanly across single- and multi-country currencies", () => {
    expect(auditPriceContext("INR")).toEqual({
      profile: "business", direction: "receive", purpose: "services", paymentMethod: "local_bank", country: "IN",
    });
    expect(auditPriceContext("GBP")).toEqual({
      profile: "business", direction: "receive", purpose: "services", paymentMethod: "local_bank", country: "GB",
    });
    expect(auditPriceContext("USD")).toEqual({
      profile: "business", direction: "receive", purpose: "services", paymentMethod: "local_bank", country: "US",
    });
    expect(auditPriceContext("PHP")).toEqual({
      profile: "business", direction: "receive", purpose: "services", paymentMethod: "local_bank", country: "PH",
    });
    expect(auditPriceContext("BRL", { bankSlug: "nubank" })).toEqual({
      profile: "business", direction: "receive", purpose: "services", paymentMethod: "local_bank", country: "BR",
    });
    expect(auditPriceContext("NGN", { bankSlug: "gtbank" })).toEqual({
      profile: "business", direction: "receive", purpose: "services", paymentMethod: "local_bank", country: "NG",
    });
    // Multi-country EUR falls back to DE by default, or uses matching orgCountry / bank country.
    expect(auditPriceContext("EUR").country).toBe("DE");
    expect(auditPriceContext("EUR", { orgCountry: "FR" }).country).toBe("FR");
    expect(auditPriceContext("EUR", { bankSlug: "bnp-paribas" }).country).toBe("FR");
    expect(auditPriceContext("EUR", { bankSlug: "ing" }).country).toBe("NL");
    // Unmapped currency falls back to valid orgCountry or returns empty context.
    expect(auditPriceContext("ZZZ", { orgCountry: "SG" }).country).toBe("SG");
    expect(auditPriceContext("ZZZ")).toEqual({});
  });

  it("parses and reconciles non-INR global payout reports and bank statements (EUR, GBP, USD, PHP)", () => {
    const deelEurReport = `Payout ID,Net payout,Payout currency,Payout date
DEEL-8801,4250.00,EUR,2026-10-01
DEEL-8802,1850.50,EUR,2026-10-15`;
    const sepaBankStatement = `Posting date;Remittance info;Credit;Currency
2026-10-02;SEPA CR DEEL-8801 CONTRACTOR PAY;4.250,00;EUR
2026-10-16;SEPA CR DEEL-8802 CONTRACTOR PAY;1.835,50;EUR`;
    const eurLines = auditPayments(load(deelEurReport, "provider"), load(sepaBankStatement, "bank"));
    const eurSummary = summarizeAudit(eurLines);
    expect(eurSummary.counts.matched).toBe(2);
    expect(eurSummary.totals).toEqual([
      { currency: "EUR", reported: 6100.5, credited: 6085.5, differenceMinor: 1500, bps: 25 },
    ]);

    const paddleGbpReport = `Payout ID,Settlement amount,Settlement currency,Date
PAD-4410,3200.00,GBP,2026-10-05`;
    const ukBankStatement = `Date,Narrative,Money in,Currency
2026-10-06,FPS PADDLE PAD-4410 SETTLEMENT,3192.00,GBP`;
    const gbpLines = auditPayments(load(paddleGbpReport, "provider"), load(ukBankStatement, "bank"));
    expect(gbpLines[0]).toMatchObject({ status: "matched", currency: "GBP", differenceMinor: 800, bps: 25 });

    const stripeUsdReport = `Payout ID,Net amount,Currency,Created
PO-99102,12500.00,USD,2026-10-10`;
    const chaseUsdStatement = `Date,Memo,Deposit,Currency
2026-10-11,ACH CREDIT STRIPE PO-99102,12500.00,USD`;
    const usdLines = auditPayments(load(stripeUsdReport, "provider"), load(chaseUsdStatement, "bank"));
    expect(usdLines[0]).toMatchObject({ status: "matched", currency: "USD", differenceMinor: 0, bps: 0 });

    const phpReport = `Payment ID,Recipient amount,Currency,Date
PH-7721,85000.00,PHP,2026-10-12`;
    const bdoStatement = `Date,Description,Credit,Currency
2026-10-12,PESONET INWARD PH-7721,84600.00,PHP`;
    const phpLines = auditPayments(load(phpReport, "provider"), load(bdoStatement, "bank"));
    expect(phpLines[0]).toMatchObject({ status: "matched", currency: "PHP", differenceMinor: 40_000, bps: 47 });
  });
});

/** A minimal stored-or-deflated zip, enough for the reader (no CRC check). */
function buildZip(files: Record<string, string>): ArrayBuffer {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const raw = Buffer.from(text);
    const data = deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(nameBytes.length, 28); entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...chunks, centralBytes, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength) as ArrayBuffer;
}
