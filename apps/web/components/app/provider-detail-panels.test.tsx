import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PriceRow } from "@railor/core";
import { DOC_SPECIMENS } from "./kyc-document-art";
import { DeliveryAndPaperwork, FeesAndLimits, hasDeliveryContent, hasKycContent, KycGuide } from "./provider-detail-panels";
import { ProviderRequirements } from "./provider-requirements";
import { repeatTransfer } from "../../lib/transfer-breakdown";
import { providerFacts } from "../../lib/provider-facts";

type Assessment = NonNullable<PriceRow["profileAssessment"]>;
const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const base: Assessment = {
  status: "unconfirmed", reasons: [], verification: [], documents: [], settlement: [], fees: "", limits: "", corridors: "", purpose: "", sources: [], reviewedAt: null,
} as unknown as Assessment;
const kyc = (over: Partial<NonNullable<Assessment["kyc"]>> = {}): NonNullable<Assessment["kyc"]> => ({
  appliesTo: "you", scope: "Wise’s rules for an Indian business.", match: "country", documents: ["Business PAN", "Director ID", "Selfie, taken in the app"],
  documentsUrl: "https://wise.com/docs", approvalTime: { label: "About 2 working days", detail: "Wise says up to 10.", url: "https://wise.com/time" }, reviewedAt: "2026-11-26", ...over,
});
const row = (over: Partial<PriceRow> = {}) => ({ notes: [], missing: [], side: "payer", ...over }) as unknown as PriceRow;

describe("the KYC tab", () => {
  it("keeps document details in previews without repeating them below the checklist", () => {
    const documents = ["PAN card and Aadhaar card for the business owner or authorised signatory.", "GSTIN certificate or Certificate of Incorporation.", "Bring a signed mandate."];
    const markup = renderToStaticMarkup(<KycGuide assessment={{ ...base, kyc: kyc({ documents }) }} provider="Example" />);
    const [checklist, preview] = markup.split("<dialog");
    expect(markup).not.toContain("Provider requirements");
    expect(checklist).toContain("Provide one");
    expect(checklist).toContain("Bring a signed mandate.");
    for (const detail of documents.slice(0, 2)) {
      expect(checklist).not.toContain(detail);
      expect(preview).toContain(detail);
    }
  });

  it("leads with digit-formatted approval time, documents, and named verifier (never 'You')", () => {
    const shown = text(renderToStaticMarkup(<KycGuide assessment={{ ...base, kyc: kyc() }} provider="Wise" />));
    expect(shown).toContain("~2 working days");
    expect(shown).toContain("Documents Preview all Required");
    expect(shown).toContain("Verified by Wise");
    expect(shown).not.toContain("Verified by You");
    expect(shown).toContain("Business PAN");
    expect(shown).not.toContain("Railor never verifies anyone");
    expect(shown).not.toContain("How the check usually goes");
  });

  it("lists multiple KYC verification partners and formats prose approval times in digits", () => {
    const dashxShown = text(
      renderToStaticMarkup(
        <KycGuide
          assessment={{
            ...base,
            kyc: kyc({
              scope: "DashX. Its partners run the KYC and KYB checks.",
              verifiedBy: ["Bridge", "PACB partner"],
              approvalTime: { label: "Usually within 1 business day", detail: "DashX says verification takes 1 business day.", url: "https://dashx.xyz/switch" },
            }),
          }}
          provider="DashX"
        />,
      ),
    );
    expect(dashxShown).toContain("≤ 1 business day");
    expect(dashxShown).toContain("Verified by DashX partners");
    expect(dashxShown).toContain("Bridge");
    expect(dashxShown).toContain("PACB partner");
    expect(dashxShown).not.toContain("Verified by You");

    const coinbaseShown = text(
      renderToStaticMarkup(
        <KycGuide
          assessment={{
            ...base,
            kyc: kyc({
              verifiedBy: ["Jumio", "Onfido", "Persona", "Au10tix"],
              approvalTime: { label: "Same day", detail: "Checks typically clear the same day.", url: "https://coinbase.com" },
            }),
          }}
          provider="Coinbase"
        />,
      ),
    );
    expect(coinbaseShown).toContain("≤ 24 hrs");
    expect(coinbaseShown).toContain("Verified by Coinbase");
    expect(coinbaseShown).toContain("Jumio");
    expect(coinbaseShown).toContain("Onfido");
    expect(coinbaseShown).toContain("Persona");
    expect(coinbaseShown).toContain("Au10tix");
  });

  it("shows the provider as verifier plus a sender note when the check belongs to the sender, and keeps the verification card when timing is unknown", () => {
    const markup = renderToStaticMarkup(<KycGuide assessment={{ ...base, kyc: kyc({ appliesTo: "sender", approvalTime: null }) }} provider="Remitly" />);
    expect(markup).toContain("/images/provider-details/verification.webp");
    const shown = text(markup);
    expect(shown).toContain("Check with Remitly");
    expect(shown).toContain("Verified by Remitly");
    expect(shown).toContain("Your sender verifies");
    expect(shown).not.toContain("Verified by Your sender");
    expect(shown).not.toContain("Not published");
    expect(shown).not.toContain("doesn’t say");
    expect(shown).not.toContain("No published turnaround");
  });

  it("hides completely when the provider publishes no KYC info", () => {
    expect(hasKycContent(base)).toBe(false);
    expect(renderToStaticMarkup(<KycGuide assessment={base} provider="Banxa" />)).toBe("");
  });

  it("renders visual specimen cards for Aadhaar, PAN, GST and selfies", () => {
    const markup = renderToStaticMarkup(
      <KycGuide
        assessment={{
          ...base,
          kyc: kyc({
            documents: [
              "Aadhaar card verified via DigiLocker.",
              "Mandatory PAN card.",
              "GST registration certificate (if registered).",
              "Live selfie in the app.",
            ],
          }),
        }}
        provider="CoinDCX"
      />,
    );
    expect(markup).toContain("Sample documents to have ready");
    expect(markup).toContain("/images/kyc-docs/aadhaar.webp");
    expect(markup).toContain("/images/kyc-docs/pan.webp");
    expect(markup).toContain("/images/kyc-docs/gst.webp");
    expect(markup).toContain("/images/kyc-docs/selfie.webp");
  });

  it("renders country-specific document names and photos (US passport, UK passport/BRP, Indian Aadhaar/PAN)", () => {
    const usMarkup = renderToStaticMarkup(
      <KycGuide
        assessment={{
          ...base,
          kyc: kyc({
            country: "US",
            scope: "Remitly for senders in the United States.",
            documents: ["A government-issued photo ID: a US passport, driver’s license or state ID."],
          }),
        }}
        provider="Remitly"
      />,
    );
    expect(usMarkup).toContain("US passport");
    expect(usMarkup).toContain("/images/kyc-docs/us-passport.webp");
    expect(usMarkup).toContain("US driver’s license");
    expect(usMarkup).toContain("/images/kyc-docs/driving.webp");
    expect(usMarkup).toContain("US State ID card");
    expect(usMarkup).toContain("/images/kyc-docs/us-state-id.webp");
    expect(usMarkup).not.toContain("/images/kyc-docs/id.webp");

    const ukMarkup = renderToStaticMarkup(
      <KycGuide
        assessment={{
          ...base,
          kyc: kyc({
            country: "GB",
            scope: "Revolut personal accounts in the United Kingdom.",
            documents: ["A valid passport, driving licence or Biometric Residence Permit."],
          }),
        }}
        provider="Revolut"
      />,
    );
    expect(ukMarkup).toContain("UK passport");
    expect(ukMarkup).toContain("/images/kyc-docs/uk-passport.webp");
    expect(ukMarkup).toContain("UK driving licence");
    expect(ukMarkup).toContain("/images/kyc-docs/uk-driving.webp");
    expect(ukMarkup).toContain("UK Biometric Residence Permit (BRP)");
    expect(ukMarkup).toContain("/images/kyc-docs/uk-brp.webp");

    const dashxInMarkup = renderToStaticMarkup(
      <KycGuide
        assessment={{
          ...base,
          kyc: kyc({
            country: "IN",
            scope: "DashX for individuals and freelancers in India.",
            documents: [
              "Personal PAN card (full PDF).",
              "Indian address proof: Aadhaar card, Indian passport, or a recent utility bill.",
            ],
          }),
        }}
        provider="DashX"
      />,
    );
    expect(dashxInMarkup).toContain("Aadhaar card");
    expect(dashxInMarkup).toContain("/images/kyc-docs/aadhaar.webp");
    expect(dashxInMarkup).toContain("PAN card");
    expect(dashxInMarkup).toContain("/images/kyc-docs/pan.webp");
    expect(dashxInMarkup).toContain("Indian passport");
    expect(dashxInMarkup).toContain("/images/kyc-docs/passport.webp");
    expect(dashxInMarkup).not.toContain("/images/kyc-docs/id.webp");
  });

  it("points every DOC_SPECIMENS asset to an existing file in public/images/kyc-docs", () => {
    for (const [type, meta] of Object.entries(DOC_SPECIMENS)) {
      if (!meta) continue;
      const diskPath = path.resolve("public", meta.src.replace(/^\//, ""));
      expect(existsSync(diskPath), `${type} -> ${meta.src}`).toBe(true);
    }
  });
});

describe("the fees and delivery tabs", () => {
  const fees = (over: Partial<Parameters<typeof FeesAndLimits>[0]> = {}) => text(renderToStaticMarkup(
    <FeesAndLimits row={row({ providerSlug: "someprovider", feeAmount: 9.87, feeCurrency: "USD", feeBreakdown: "6.11 funding + 3.76 provider fee", rate: 0.911452, recipientAmount: 902.46 } as Partial<PriceRow>)} assessment={base} method="Bank transfer" from="USD" to="EUR" amount={1000} reference={0.9114} provider="Acme" {...over} />,
  ));

  it("subtracts just the cash fee when FX margin is already in the rate", () => {
    const shown = fees({ row: row({
      providerSlug: "airwallex", basis: "live_public", feeAmount: 6, feeCurrency: "USD",
      feeItems: [{ label: "FX margin", amount: 5, includedInRate: true }, { label: "Local payout fee", amount: 1 }],
      rate: 0.776707, recipientAmount: 775.93,
    }) });
    expect(shown).toContain("FX margin · in exchange rate $5.00");
    expect(shown).toContain("Deducted before conversion −$1.00");
    expect(shown).toContain("Amount converted $999.00");
    expect(shown).toContain("Estimated payout €775.93");
    expect(shown).not.toContain("−$6.00");
  });

  it("subtracts a destination fee after conversion", () => {
    const shown = fees({ row: row({ feeCurrency: "EUR", feeAmount: 3, rate: 0.9, recipientAmount: 897 }) });
    expect(shown).toContain("Before fees €900.00 Transfer fee −€3.00");
    expect(shown).toContain("Estimated payout €897.00");
  });

  const intro = row({
    basis: "live_public", feeCurrency: "USD", feeAmount: 1, rate: 0.95, recipientAmount: 949.05,
    publicOffer: { kind: "first_transfer", fundingMethod: "Bank", payoutMethod: "Deposit", displayUntil: "2030-01-01",
      standardRate: 0.9, standardFee: 5 },
  });

  it("adds the fee discount before conversion and only the FX bonus after it", () => {
    const shown = fees({ row: intro, preview: { repeat: false, unavailable: false, toggle() {} } });
    expect(shown).toContain("Standard fee −$5.00 First-transfer discount +$4.00");
    expect(shown).toContain("Amount converted $999.00");
    expect(shown).toContain("At standard rate €899.10 First-transfer rate bonus +€49.95");
    expect(shown).toContain("Estimated payout €949.05");
    const repeat = repeatTransfer(intro, 1000, "USD")!;
    const regular = fees({ row: repeat, preview: { repeat: true, unavailable: false, toggle() {} } });
    expect(regular).toContain("Transfer fee (0.50%) −$5.00");
    expect(regular).toContain("Repeat transfer estimate €895.50");
    expect(regular).not.toMatch(/bonus|discount|949.05/);
    expect(intro.recipientAmount).toBe(949.05);
  });

  it("keeps a discounted fee item and checkout credit out of the payout calculation", () => {
    const shown = fees({ row: { ...intro, publicOffer: { ...intro.publicOffer!, checkoutCredit: 20 },
      feeItems: [{ label: "Provider fee", amount: 5 }, { label: "Fee discount", amount: -4 }] } });
    expect(shown).toContain("Standard fee −$5.00 Provider fee $5.00 First-transfer discount +$4.00");
    expect(shown.match(/\+\$4\.00/g)).toHaveLength(1);
    expect(shown).toContain("+$20.00 off at checkout");
    expect(shown).toContain("Estimated payout €949.05");
  });

  it("keeps an unpriced campaign separate from the quoted payout", () => {
    const shown = fees({ promotion: { id: "example", providerSlug: "someprovider", kind: "bonus",
      headline: "Cashback available", terms: "Check eligibility", newCustomersOnly: true,
      sourceUrl: "https://example.org", endsAt: null } });
    expect(shown).toContain("Estimated payout €902.46");
    expect(shown).toContain("+ Cashback available New customers only. Excluded from this payout.");
  });

  it("never substitutes the offer or mid-market rate for missing repeat pricing", () => {
    const unknown = { ...intro, publicOffer: { ...intro.publicOffer!, standardFee: undefined } };
    expect(repeatTransfer(unknown, 1000, "USD")).toBeNull();
    expect(repeatTransfer(intro, 1000, "EUR")).toBeNull();
    const shown = fees({ row: unknown, preview: { repeat: true, unavailable: true, toggle() {} } });
    expect(shown).toContain("Price unavailable");
    expect(shown).not.toMatch(/949.05|Estimated payout|Exchange rate|below mid-market/i);
  });

  it("shows compact currency-symbolized snapshot metrics and removes 'How the provider charges'", () => {
    const shown = fees();
    expect(shown).toContain("Transfer fee");
    expect(shown).toContain("$9.87");
    expect(shown).toContain("Estimated payout €902.46");
    expect(shown).toContain("6.11 funding + 3.76 provider fee");
    expect(shown).toContain("Bank charges Check with bank");
    expect(shown).toContain("Taxes Not itemized");
    expect(shown).toContain("Bank transfer");
    expect(shown).toContain("Sender");
    expect(shown).not.toContain("How the provider charges");
  });

  it("omits repeated flat fee copy while keeping the rate and amount", () => {
    const shown = fees({ row: row({ providerSlug: "dashx", feeAmount: 3.5, feeCurrency: "USD",
      notes: ["Fee: 0.35% flat fee on fiat collections."] }) });
    expect(shown).toContain("Transfer fee (0.35%)");
    expect(shown).toContain("$3.50");
    expect(shown).not.toContain("flat fee on fiat collections");
  });

  it("itemizes a fee with tax without subtracting the tax twice", () => {
    const shown = fees({ row: row({
      feeAmount: 5.90, feeCurrency: "USD", rate: 1, recipientAmount: 994.1,
      feeItems: [{ label: "Provider fee", amount: 5 }, { label: "GST on fee (18%)", amount: .90, tax: true }],
      taxIncluded: false, notes: ["Intermediary charges are separate."],
    }) });
    expect(shown).toContain("Total fees (0.59%) −$5.90");
    expect(shown).toContain("Provider fee $5.00 GST on fee (18%) $0.90");
    expect(shown).toContain("Bank charges Intermediary charges are separate.");
    expect(shown).toContain("Amount converted $994.10");
    expect(shown).toContain("Estimated payout €994.10");
    expect(shown).not.toContain("Check separately");
  });

  it("distinguishes inclusive GST from missing bank costs on a partial quote", () => {
    const shown = fees({ row: row({
      feeAmount: 5, feeCurrency: "USD", taxIncluded: true, taxNote: "GST included in the 0.5% fee.",
      recipientAmount: 91540, rate: 92, partial: true, basis: "published",
      missing: ["Receiving bank fees", "Account eligibility"],
    }), to: "INR" });
    expect(shown).toContain("GST included in the 0.5% fee.");
    expect(shown).toContain("Bank charges Receiving bank fees");
    expect(shown).toContain("Reference payout ₹91,540.00");
    expect(shown).toContain("Still to confirm Account eligibility");
    expect(shown).not.toContain("Amount converted");
  });

  it("shows Estimated payout and Below mid-market (not Reference payout or Still to confirm) for complete live public quotes", () => {
    const shown = fees({
      row: row({
        providerSlug: "airwallex", basis: "live_public", feeAmount: 1, feeCurrency: "USD",
        rate: 1.296, recipientAmount: 1294.7, partial: false, costComplete: true,
        missing: ["Confirm your Airwallex plan tier (Grow/Accelerate waive the local fee; SWIFT transfers carry separate fees)"],
      }),
      from: "USD", to: "SGD", amount: 1000, reference: 1.30295, provider: "Airwallex",
    });
    expect(shown).toContain("Estimated payout S$1,294.70");
    expect(shown).toContain("Below mid-market");
    expect(shown).not.toContain("Reference payout");
    expect(shown).not.toContain("Reference gap");
    expect(shown).not.toContain("Still to confirm");
  });

  it("keeps a public payout marked incomplete as a reference even for a known calculator", () => {
    const shown = fees({
      row: row({
        providerSlug: "airwallex", basis: "live_public", feeAmount: 6, feeCurrency: "USD",
        rate: 1.29599, recipientAmount: 1294.7, partial: true, costComplete: false,
        missing: ["Confirm your Airwallex plan tier (Grow/Accelerate waive the local fee; SWIFT transfers carry separate fees)"],
      }),
      from: "USD", to: "SGD", amount: 1000, reference: 1.30295, provider: "Airwallex",
    });
    expect(shown).toContain("Reference payout S$1,294.70");
    expect(shown).toContain("Reference gap");
    expect(shown).toContain("Still to confirm");
    expect(shown).not.toContain("Estimated payout");
  });

  it("distinguishes missing GST data from a confirmed absence of extra GST", () => {
    const unknown = fees({ to: "INR" });
    expect(unknown).toContain("Nil data");
    expect(unknown).toContain("GST may still apply");
    expect(unknown).not.toContain("Nil added");
    const none = fees({ to: "INR", row: row({ taxNote: "DashX says it adds no GST to its platform fee." }) });
    expect(none).toContain("Nil added");
    expect(none).not.toContain("Nil data");
  });

  it("does not itemize mismatched fees or deduct a third currency from the sending amount", () => {
    const shown = fees({ row: row({
      feeAmount: 8, feeCurrency: "GBP", feeItems: [{ label: "Wrong component", amount: 2 }],
      rate: 1, recipientAmount: 992,
    }), method: "Card" });
    expect(shown).toContain("Transfer fee £8.00");
    expect(shown).not.toMatch(/Wrong component|Amount converted|Bank charges|GST/);
  });

  it("hides unavailable or placeholder fee, limit, and tax blocks instead of showing apology copy", () => {
    const shown = fees({
      row: row({ providerSlug: "someprovider", feeAmount: null, feeBreakdown: undefined, rate: 0.9114, recipientAmount: 911.4 } as Partial<PriceRow>),
      assessment: { ...base, fees: "Account and purpose-specific fees are unconfirmed", limits: "Not verified for this product. No unlimited-transfer assumption." },
      feeTax: "No verified tax treatment for this payment method.",
    });
    expect(shown).not.toMatch(/doesn’t publish|doesn’t state|not published|not verified|unconfirmed|no verified|doesn’t specify/i);
    expect(shown).not.toContain("Transfer limits");
    expect(shown).not.toContain("Taxes & charges");
  });

  it("treats 'must be confirmed' filler limits as hidden rather than rendering placeholder text", () => {
    const shown = fees({
      assessment: { ...base, limits: "Provider-specific account, monthly-volume and transaction limits must be confirmed; no unlimited-transfer assumption." },
    });
    expect(shown).not.toContain("must be confirmed");
    expect(shown).not.toContain("Transfer limits");
  });

  it("renders structured Min/Max currency-symbolized limits and live range status for major and newly verified providers", () => {
    const airwallex = fees({
      row: row({ providerSlug: "airwallex", feeAmount: 10, feeCurrency: "INR", rate: 0.00984526, recipientAmount: 9.85 } as Partial<PriceRow>),
      from: "USD",
      to: "EUR",
      amount: 1000,
      provider: "Airwallex",
    });
    expect(airwallex).toContain("Transfer limits");
    expect(airwallex).toContain("Min");
    expect(airwallex).toContain("$10");
    expect(airwallex).toContain("Max");
    expect(airwallex).toContain("$5,000,000");
    expect(airwallex).toContain("Within limit");
    expect(airwallex).not.toContain("How the provider charges");

    const wiseUsd = fees({ row: row({ providerSlug: "wise", feeAmount: 9.87, feeCurrency: "USD" } as Partial<PriceRow>), provider: "Wise" });
    expect(wiseUsd).toContain("$1,000,000");
    expect(wiseUsd).toContain("€6,000,000");

    const wiseInr = fees({ row: row({ providerSlug: "wise" } as Partial<PriceRow>), from: "GBP", to: "INR", provider: "Wise" });
    expect(wiseInr).toContain("£20,000,000");
    expect(wiseInr).toContain("₹100,000,000");
    expect(wiseInr).toContain("18% GST");

    const remitly = fees({ row: row({ providerSlug: "market:remitly" } as Partial<PriceRow>), provider: "Remitly" });
    expect(remitly).toContain("$300,000");
    expect(remitly).toContain("$0 tax on bank and card transfers");

    const higlobe = fees({ row: row({ providerSlug: "higlobe" } as Partial<PriceRow>), from: "USD", to: "MXN", provider: "Higlobe" });
    expect(higlobe).toContain("$25,000");

    const atlantic = fees({ row: row({ providerSlug: "atlantic-money" } as Partial<PriceRow>), from: "GBP", to: "USD", provider: "Atlantic Money" });
    expect(atlantic).toContain("£1,000,000");

    const panda = fees({ row: row({ providerSlug: "pandaremit" } as Partial<PriceRow>), from: "USD", to: "INR", amount: 500, provider: "PandaRemit" });
    expect(panda).toContain("$100");
    expect(panda).toContain("$2,999");
    expect(panda).toContain("Within limit");
  });

  it("hides empty Delivery tabs cleanly and excludes KYC documents, tax notes, and fee disclaimers", () => {
    expect(hasDeliveryContent(row(), base)).toBe(false);
    expect(renderToStaticMarkup(<DeliveryAndPaperwork row={row()} assessment={base} />)).toBe("");

    const onlyDuplicateFields = {
      ...base,
      documents: ["PAN card and invoice."],
      payment: { exportTax: { detail: "Zero-rated GST export.", url: "https://example.com" } },
    } as unknown as Assessment;
    const dupRow = row({ notes: ["0.35% flat fee on fiat collections."] });
    expect(hasDeliveryContent(dupRow, onlyDuplicateFields)).toBe(false);
    expect(renderToStaticMarkup(<DeliveryAndPaperwork row={dupRow} assessment={onlyDuplicateFields} />)).toBe("");

    const sepa = text(renderToStaticMarkup(
      <DeliveryAndPaperwork
        row={row({ notes: ["Pricing disclaimer only"] })}
        assessment={{ ...base, settlement: ["Pays a SEPA account."], documents: ["Passport required."] }}
        delivery="by Friday"
        from="USD"
        to="EUR"
      />,
    ));
    expect(sepa).toContain("Delivery speed");
    expect(sepa).toContain("Payout rail");
    expect(sepa).toContain("EUR bank");
    expect(sepa).toContain("Pays a SEPA account.");
    expect(sepa).not.toContain("Documents needed");
    expect(sepa).not.toContain("Passport required.");
    expect(sepa).not.toContain("Additional notes");
    expect(sepa).not.toContain("Pricing disclaimer only");
  });

  it("renders visual delivery track, corridor currency chips, and post-payout eFIRA proof without duplicate sections", () => {
    const dashx = text(renderToStaticMarkup(
      <DeliveryAndPaperwork
        row={row({ providerSlug: "dashx", side: "recipient", delivery: "Within 24h after partner receipt", notes: ["Fee: 0.35% flat fee on fiat collections."] })}
        assessment={{
          ...base,
          corridors: "USD, GBP, EUR, AED collection evidence for INR settlement in India.",
          settlement: ["Settlement to the approved Indian INR bank account."],
          documents: ["Invoice and purpose code."],
          purpose: "Commercial service-export receipts.",
          payment: {
            delivery: { label: "Within 24 hours", detail: "Within 24 hours on business days after partner receipt.", url: "https://dashx.com" },
            receipt: { label: "Free eFIRA", detail: "DashX provides a free eFIRA on each fiat collection.", url: "https://dashx.com" },
            exportTax: { detail: "Keep invoice and LUT for GST.", url: "https://dashx.com" },
          } as Assessment["payment"],
        }}
        from="USD"
        to="INR"
      />,
    ));
    expect(dashx).toContain("Delivery speed");
    expect(dashx).not.toContain("Under 24h");
    expect(dashx).toContain("Within 24 hours after partner receipt");
    expect(dashx).toContain("INR bank");
    expect(dashx).toContain("IMPS, NEFT, or RTGS");
    expect(dashx).toContain("Free eFIRA");
    expect(dashx).toContain("USD");
    expect(dashx).toContain("INR");
    expect(dashx).toContain("Supported routes");
    expect(dashx).toContain("Settlement proof");
    expect(dashx).not.toContain("Documents needed");
    expect(dashx).not.toContain("Export GST & tax");
    expect(dashx).not.toContain("Additional notes");
    expect(dashx).not.toContain("0.35% flat fee");

    const hdfc = text(renderToStaticMarkup(
      <DeliveryAndPaperwork row={row({ providerSlug: "hdfc-bank" })} assessment={base} from="INR" to="USD" />,
    ));
    expect(hdfc).toContain("RemitNow outward transfers submitted before 2:00 PM IST");
    expect(hdfc).toContain("FEMA / LRS declaration");

    const req = text(renderToStaticMarkup(
      <ProviderRequirements
        assessment={{ ...base, fees: "Account and purpose-specific fees are unconfirmed", limits: "Not verified for this product.", settlement: [] }}
        facts={providerFacts("currencies-direct", { from: "GBP", to: "EUR" })}
      />,
    ));
    expect(req).toContain("£0 transfer fee");
    expect(req).toContain("£500,000 maximum");
    expect(req).toContain("up to 3 working days overall");
    expect(req).not.toContain("unconfirmed");
  });
});
