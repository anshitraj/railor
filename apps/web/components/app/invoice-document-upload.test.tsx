import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DocumentUpload } from "./invoice-document-upload";
import { InvoiceScanPlayer } from "./invoice-scan-player";
import { FreelancerWorkspace } from "./freelancer-workspace";

const text = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

describe("DocumentUpload", () => {
  it("renders a clean direct dropzone with no Gemini consent checkbox or AI copy", () => {
    const markup = renderToStaticMarkup(
      <DocumentUpload
        kind="invoice"
        aiEnabled
        disabled={false}
        sharedDemo={false}
        onProposal={() => {}}
        onBusyChange={() => {}}
      />,
    );
    const shown = text(markup);

    expect(shown).toContain("Drop your invoice here, or click to upload");
    expect(shown).toContain("Choose file");
    expect(shown).not.toContain("Google Gemini");
    expect(shown).not.toContain("AI fills the details");
    expect(shown).not.toContain("Extract details");
    expect(shown).not.toContain("Take the shot");
    expect(markup).not.toContain('type="checkbox"');
  });
});

describe("InvoiceScanPlayer", () => {
  it("renders multi-stage verification checks for the uploaded document", () => {
    const markup = renderToStaticMarkup(
      <InvoiceScanPlayer
        fileName="MEESHO_AUG_SALES.pdf"
        fileSizeLabel="155 KB"
        fileExt="PDF"
        kind="invoice"
        completed={false}
      />,
    );
    const shown = text(markup);

    expect(shown).toContain("MEESHO_AUG_SALES.pdf");
    expect(shown).toContain("155 KB");
    expect(shown).toContain("Checking file format & pages");
    expect(shown).toContain("Checking invoice number & client");
    expect(shown).toContain("Checking currency, total & due date");
    expect(shown).toContain("Checking payout corridor & FX rails");
    expect(shown).toContain("Finalizing upload & filling form");
  });

  it("renders completed check labels once extraction finishes", () => {
    const markup = renderToStaticMarkup(
      <InvoiceScanPlayer
        fileName="MEESHO_AUG_SALES.pdf"
        fileSizeLabel="155 KB"
        fileExt="PDF"
        kind="invoice"
        completed
      />,
    );
    const shown = text(markup);

    expect(shown).toContain("Format verified");
    expect(shown).toContain("Fields located");
    expect(shown).toContain("Amounts read");
    expect(shown).toContain("Corridor matched");
    expect(shown).toContain("Uploaded");
  });
});

describe("FreelancerWorkspace layout", () => {
  it("renders the editorial workbench with How route check works panel and zero AI checkbox copy", () => {
    const markup = renderToStaticMarkup(
      <FreelancerWorkspace
        initialInvoices={[]}
        countries={[{ value: "IN", label: "India" }]}
        currencies={[{ value: "USD", label: "US Dollar" }]}
        country="IN"
        settlementCurrency="INR"
        canWrite
        aiEnabled
        sharedDemo={false}
      />,
    );
    const shown = text(markup);

    expect(shown).toContain("Check your invoice route");
    expect(shown).toContain("Upload invoice");
    expect(shown).toContain("How route check works");
    expect(shown).toContain("Enter manually");
    expect(shown).toContain("New invoice");
    expect(shown).not.toContain("Google Gemini");
    expect(shown).not.toContain("AI fills the details");
  });
});
