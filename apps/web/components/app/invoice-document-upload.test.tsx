import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DocumentUpload } from "./invoice-document-upload";
import { InvoiceScanPlayer } from "./invoice-scan-player";
import { FreelancerWorkspace } from "./freelancer-workspace";

vi.mock("../../app/app/prices/actions", () => ({savePricePair:vi.fn()}));

const text = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();

describe("DocumentUpload", () => {
  it("offers manual entry without a disabled uploader when scanning is off", () => {
    const html = renderToStaticMarkup(<DocumentUpload kind="invoice" aiEnabled={false}
      disabled={false} sharedDemo={false} manual={<button>Enter manually</button>}
      onProposal={() => {}} onBusyChange={() => {}} />);
    expect(html).toContain("Enter manually");
    expect(html).not.toMatch(/Choose file|type="file"|Upload invoice/);
  });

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

    expect(shown).toContain("Upload invoice or screenshot");
    expect(shown).toContain("Choose file");
    expect(markup).toContain("Upload invoice or transfer screenshot");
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
  it("shows the upload, comparison factors, disclosure and searchable invoice list", () => {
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

    expect(shown).toContain("Check your transfer");
    expect(shown).toContain("Upload invoice or screenshot");
    expect(shown).toContain("Gemini for extraction");
    expect(markup).toContain("Find invoice");
    expect(shown).toContain("What we compare");
    expect(shown).toContain("Enter manually");
    expect(shown).toContain("New check");
    expect(shown).not.toContain("Google Gemini");
    expect(shown).not.toContain("AI fills the details");
  });
});
