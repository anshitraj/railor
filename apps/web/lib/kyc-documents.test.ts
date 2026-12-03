import { describe, expect, it } from "vitest";
import {
  DOC_LABEL,
  documentTypes,
  formatKycApprovalTime,
  inferKycCountry,
  kycDocumentRows,
  kycSpecimenSummary,
  resolveKycVerifiers,
} from "./kyc-documents";

describe("which documents a sentence is about", () => {
  it("names Indian identity papers when the provider does, without spawning a redundant generic Photo ID", () => {
    expect(documentTypes("Your personal PAN and an INR bank account in your own name, with identity verification.")).toEqual(["pan", "bank"]);
    expect(documentTypes("Aadhaar-based eKYC, plus your PAN.")).toEqual(["aadhaar", "pan"]);
  });

  it("lists every kind in a photo-ID sentence, in display order", () => {
    expect(documentTypes("Photo ID that has not expired: a passport (photo page), a national ID card (both sides) or a driving licence (both sides).")).toEqual(["passport", "driving", "id"]);
    expect(documentTypes("A government-issued photo ID showing your full name: a driver’s license, passport or visa.")).toEqual(["passport", "driving"]);
  });

  it("resolves exact country-specific passports, driving licences, and resident IDs from explicit mentions or country context", () => {
    expect(documentTypes("A US passport or card, a state ID, a driver’s license, or a Permanent Resident Card.", { country: "US" })).toEqual([
      "us_passport", "us_driving", "us_state_id", "us_green_card",
    ]);
    expect(documentTypes("A valid passport, UK driving licence or Biometric Residence Permit.", { country: "GB" })).toEqual([
      "uk_passport", "uk_driving", "uk_brp",
    ]);
    expect(documentTypes("A valid passport, driver’s licence or Permanent Resident card.", { country: "CA" })).toEqual([
      "ca_passport", "ca_driving", "ca_pr_card",
    ]);
    expect(documentTypes("A valid passport, driver’s licence or Medicare card.", { country: "AU" })).toEqual([
      "au_passport", "au_driving", "au_medicare",
    ]);
    expect(documentTypes("Indian passport, Aadhaar card, PAN card and Indian driving licence.", { country: "IN" })).toEqual([
      "aadhaar", "pan", "in_passport", "in_driving",
    ]);
    expect(documentTypes("Instant verification via Singpass MyInfo or upload a passport/NRIC.", { country: "SG" })).toEqual([
      "sg_passport", "nric",
    ]);
    expect(documentTypes("Valid passport and Saudi Iqama.", { country: "SA" })).toEqual([
      "passport", "sa_iqama",
    ]);
    expect(documentTypes("Valid passport, national ID card or driving licence.", { scope: "Revolut personal accounts in Europe (EEA)." })).toEqual([
      "eu_passport", "eu_driving", "id",
    ]);
    expect(DOC_LABEL.us_passport).toBe("US passport");
    expect(DOC_LABEL.in_passport).toBe("Indian passport");
    expect(DOC_LABEL.aadhaar).toBe("Aadhaar card");
  });

  it("strips negative disclaimers like 'cannot accept Aadhaar or driving licences' so excluded docs aren't shown", () => {
    expect(documentTypes("Your valid Indian passport (Wise India cannot accept Aadhaar cards or driving licences for sending from INR).", { country: "IN" })).toEqual([
      "in_passport",
    ]);
  });

  it("infers ISO country codes cleanly from scope text or explicit codes", () => {
    expect(inferKycCountry("DashX for individuals and freelancers in India.")).toBe("IN");
    expect(inferKycCountry("Remitly for senders in the United States.")).toBe("US");
    expect(inferKycCountry("Aspora for senders in the United Kingdom.")).toBe("GB");
    expect(inferKycCountry("General rules", "ca")).toBe("CA");
  });

  it("tells proof of address from proof of funds, and a bank statement used for either", () => {
    expect(documentTypes("Proof of address: a utility bill, phone bill, or bank or credit card statement.")).toEqual(["address"]);
    expect(documentTypes("Proof of income or source of funds: a recent pay stub, a bank statement with salary deposits, or a tax return (W-2).")).toEqual(["funds"]);
  });

  it("recognises business papers and selfies, and falls back to a plain document", () => {
    expect(documentTypes("Proof of business registration: a certificate of incorporation or an official registry excerpt.")).toEqual(["business"]);
    expect(documentTypes("A selfie to confirm it is you, taken in the app.")).toEqual(["selfie"]);
    expect(documentTypes("An invoice for the first payment.")).toEqual(["funds"]);
    expect(documentTypes("Whatever the provider asks.")).toEqual(["other"]);
  });
});

describe("the checklist", () => {
  it("marks what is only sometimes asked, and keeps the provider's own words", () => {
    const rows = kycDocumentRows([
      "Photo ID that has not expired: a passport or a driving licence.",
      "Sometimes a selfie, or a picture of you holding your ID.",
      "Proof of address if Wise asks.",
      "For larger amounts, documents that show where the money came from.",
    ]);
    expect(rows.map((row) => row.need)).toEqual(["required", "sometimes", "sometimes", "sometimes"]);
    expect(rows[0]).toMatchObject({ types: ["passport", "driving"], text: expect.stringContaining("Photo ID that has not expired") });
    expect(rows[3]!.types).toEqual(["funds"]);
  });

  it("builds rows from a note when the provider gave no list, one per sentence", () => {
    const rows = kycDocumentRows([], "Your personal PAN and an INR bank account in your own name. Wise may ask for an invoice.");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ types: ["pan", "bank"], need: "required" });
    expect(rows[1]).toMatchObject({ types: ["funds"], need: "sometimes" });
  });

  it("adds the note's rows after the list, and an empty provider gives no rows", () => {
    expect(kycDocumentRows(["A passport."], "Also a selfie.").map((row) => row.types)).toEqual([["passport"], ["selfie"]]);
    expect(kycDocumentRows([], null)).toEqual([]);
  });

  it("reads a prose list of business papers as the kinds it names", () => {
    const [row] = kycDocumentRows([], "Wise asks for the documents that match your legal form: registration or incorporation papers, business PAN, bank ownership and owner or director identity.");
    expect(row!.types).toEqual(["pan", "business", "bank"]);
  });

  it("recognises expanded regional and business documents without duplicate generic cards", () => {
    expect(documentTypes("UAE Emirates ID (front and back).")).toEqual(["emirates_id"]);
    expect(documentTypes("Indian Voter ID (EPIC) card.")).toEqual(["voter"]);
    expect(documentTypes("Your Social Security Number (SSN).")).toEqual(["ssn"]);
    expect(documentTypes("A valid permanent resident card or BRP.")).toEqual(["uk_brp", "residence"]);
    expect(documentTypes("GST registration certificate (if registered).")).toEqual(["gst"]);
    expect(documentTypes("IEC certificate if exporting goods.")).toEqual(["iec"]);
    expect(documentTypes("US IRS CP 575 EIN confirmation letter.")).toEqual(["ein"]);
    expect(documentTypes("A cancelled cheque for your settlement bank account.")).toEqual(["cheque", "bank"]);
  });

  it("builds a deduplicated specimen gallery summary prioritizing required status", () => {
    const rows = kycDocumentRows([
      "Personal PAN card (full PDF).",
      "Indian address proof: Aadhaar card, Indian passport, or a recent utility bill.",
      "Live selfie in the app.",
      "Aadhaar or utility bill if asked for address verification.",
    ], null, { country: "IN" });
    expect(kycSpecimenSummary(rows)).toEqual([
      { type: "aadhaar", label: "Aadhaar card", need: "required" },
      { type: "pan", label: "PAN card", need: "required" },
      { type: "in_passport", label: "Indian passport", need: "required" },
      { type: "selfie", label: "Selfie / Video KYC", need: "required" },
      { type: "address", label: "Proof of address", need: "required" },
    ]);
  });
});

describe("digit-formatted KYC approval time", () => {
  it("converts prose-only labels into faithful digit durations", () => {
    expect(formatKycApprovalTime("Account details the same day")).toBe("≤ 24 hrs");
    expect(formatKycApprovalTime("Same day")).toBe("≤ 24 hrs");
    expect(formatKycApprovalTime("Same-day onboarding advertised")).toBe("≤ 24 hrs");
    expect(formatKycApprovalTime("Next business day, usually", "Activation in under 24 hours.")).toBe("≤ 24 hrs");
    expect(formatKycApprovalTime("Next business day, usually")).toBe("≤ 1 business day");
    expect(formatKycApprovalTime("Instant via Nafath")).toBe("< 1 min");
    expect(formatKycApprovalTime("Real-time (eKYC/eKYB)")).toBe("< 1 min");
    expect(formatKycApprovalTime("Within minutes", "Typically completes within minutes (often 5–10 minutes).")).toBe("5–10 min");
    expect(formatKycApprovalTime("Often within minutes")).toBe("< 1 hr");
    expect(formatKycApprovalTime("A few minutes, sometimes a few hours")).toBe("< 24 hrs");
    expect(formatKycApprovalTime("A day to a week or more")).toBe("1–7+ days");
    expect(formatKycApprovalTime("A few business days")).toBe("2+ business days");
    expect(formatKycApprovalTime("Several weeks")).toBe("2+ weeks");
  });

  it("normalizes verbose numeric labels into crisp digit ranges", () => {
    expect(formatKycApprovalTime("Usually within 1 business day")).toBe("≤ 1 business day");
    expect(formatKycApprovalTime("10 minutes to 2 working days")).toBe("10 min – 2 working days");
    expect(formatKycApprovalTime("About 2 working days, up to 10")).toBe("2–10 working days");
    expect(formatKycApprovalTime("Usually instant, up to 2 hours")).toBe("< 1 min – 2 hrs");
    expect(formatKycApprovalTime("Minutes, up to 24–48 hours", "WorldRemit verifies most accounts within 5 minutes, up to 48 hours.")).toBe("5 min – 48 hrs");
    expect(formatKycApprovalTime("Minutes (DigiLocker) to 24–72 hours")).toBe("≤ 72 hrs");
    expect(formatKycApprovalTime("Minutes (personal) to 5+ days (Pro/business)")).toBe("< 1 hr – 5+ days");
    expect(formatKycApprovalTime("12–72 hours (up to ~1 week)")).toBe("12 hrs – 7 days");
    expect(formatKycApprovalTime("A few minutes (usually under 5 min)")).toBe("≤ 5 min");
    expect(formatKycApprovalTime("About 2 working days")).toBe("~2 working days");
  });
});

describe("KYC verifier & partner resolution", () => {
  it("lists multiple disclosed KYC partners and detects partner-run checks", () => {
    expect(
      resolveKycVerifiers("DashX", {
        verifiedBy: ["Bridge", "PACB partner"],
        scope: "DashX. Its partners run the KYC and KYB checks.",
      }),
    ).toEqual({
      primary: "DashX partners",
      partners: ["Bridge", "PACB partner"],
      partnerRun: true,
    });

    expect(
      resolveKycVerifiers("Coinbase", {
        verifiedBy: ["Jumio", "Onfido", "Persona", "Au10tix", "Shufti", "Refinitiv"],
      }),
    ).toEqual({
      primary: "Coinbase",
      partners: ["Jumio", "Onfido", "Persona", "Au10tix", "Shufti", "Refinitiv"],
      partnerRun: false,
    });
  });

  it("falls back to inferring explicitly mentioned eKYC rails and otherwise names the provider directly", () => {
    expect(
      resolveKycVerifiers("CoinDCX", {
        country: "IN",
        documents: ["Aadhaar card verified via DigiLocker."],
      }),
    ).toEqual({
      primary: "CoinDCX",
      partners: ["DigiLocker"],
      partnerRun: false,
    });

    expect(resolveKycVerifiers("Wise", { scope: "Wise’s general rules." })).toEqual({
      primary: "Wise",
      partners: [],
      partnerRun: false,
    });
  });
});
