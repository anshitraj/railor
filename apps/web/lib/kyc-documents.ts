/**
 * Turns a provider's own KYC wording into a checklist a person can scan: which
 * kind of document each line is about (so a specimen picture can stand in for
 * it), and whether the provider asks for it up front or only sometimes. Nothing
 * is added: every row keeps the provider's sentence, and a kind is only named
 * when the sentence names it (Aadhaar, PAN, passport, GST, cancelled cheque and
 * so on).
 */
export type DocType =
  | "aadhaar"
  | "pan"
  | "passport"
  | "driving"
  | "voter"
  | "emirates_id"
  | "ssn"
  | "residence"
  | "id"
  | "selfie"
  | "gst"
  | "ein"
  | "business"
  | "cheque"
  | "bank"
  | "address"
  | "funds"
  | "other";

export const DOC_LABEL: Record<DocType, string> = {
  aadhaar: "Aadhaar card",
  pan: "PAN card",
  passport: "Passport",
  driving: "Driving licence",
  voter: "Voter ID (EPIC)",
  emirates_id: "Emirates ID",
  ssn: "Social Security card",
  residence: "Residence card / permit",
  id: "Photo ID",
  selfie: "Selfie / Video KYC",
  gst: "GST certificate",
  ein: "EIN letter (CP 575)",
  business: "Business papers",
  cheque: "Cancelled cheque",
  bank: "Bank details",
  address: "Proof of address",
  funds: "Source of funds",
  other: "Also needed",
};

/** Display order: government identity first, then biometrics, business and banking papers. */
const ORDER: DocType[] = [
  "aadhaar",
  "pan",
  "passport",
  "driving",
  "voter",
  "emirates_id",
  "ssn",
  "residence",
  "id",
  "selfie",
  "gst",
  "ein",
  "business",
  "cheque",
  "bank",
  "address",
  "funds",
];

const PATTERNS: Array<[DocType, RegExp]> = [
  ["aadhaar", /aadhaar|aadhar/i],
  ["pan", /\bPAN\b|permanent account number/i],
  ["passport", /passport/i],
  ["driving", /driv(?:er|ing)\S*\s+licen[cs]e/i],
  ["voter", /voter(?:\s+id|\s+card|\s+identity)?|\bEPIC\b/i],
  ["emirates_id", /emirates\s+id/i],
  ["ssn", /\bSSN\b|social security(?:\s+number|\s+card)?/i],
  ["residence", /residence\s+(?:card|permit)|permanent\s+resident(?:\s+card)?|green\s+card|\bBRP\b|iqama|civil\s+id|qatar\s+id/i],
  ["id", /\bphoto\s+id\b|national\s+id|government-issued|state\s+id|identity\s+(?:document|card|verification|proof)|\bID\s+(?:card|proof|verification)\b|\bID\b|identity/i],
  ["selfie", /selfie|liveness|video\s+(?:call|kyc|verification|check)|holding\s+your\s+id|\bface\s+scan\b|\bface\b/i],
  ["gst", /\bGST\b|GSTIN/i],
  ["ein", /\bEIN\b|CP\s?575|employer identification/i],
  ["business", /incorporation|registration|registered|\bIEC\b|udyam|\bMSME\b|trade\s+licen|articles\s+of\s+association|memorandum|\bMoA\b|\bAoA\b|shareholder|partnership\s+deed|operating\s+agreement|\bLLP\b|\bCIN\b|director|beneficial\s+owner|\bUBO\b|board\s+resolution|authority\s+letter|business\s+(?:proof|document|papers)/i],
  ["cheque", /cancelled\s+che(?:que|ck)|void(?:ed)?\s+check/i],
  ["bank", /bank\s+(?:account|details|proof|ownership|statement)|account\s+number|account\s+statement|\bIBAN\b|\bIFSC\b/i],
  ["address", /proof\s+of\s+address|utility\s+bill|electricity\s+bill|phone\s+bill|council\s+tax|tenancy|lease|rental\s+agreement|\baddress\b/i],
  ["funds", /pay\s+stub|payslip|salary|source\s+of\s+(?:funds|money|income|wealth)|where\s+the\s+money|proof\s+of\s+income|tax\s+return|\bW-2\b|\bITR\b|income\s+tax|invoice|purpose\s+code/i],
];

/** Explicit generic photo-ID phrases (used so "Emirates ID" or "Voter ID" alone does not also add a redundant generic ID card). */
const EXPLICIT_GENERIC_ID = /\bphoto\s+id\b|national\s+id|government-issued|state\s+id|identity\s+(?:document|card|verification|proof)|other\s+id|alternate\s+id/i;
/** Explicit incorporation/entity phrases (used so "GST registration" alone doesn't duplicate business incorporation papers). */
const EXPLICIT_BUSINESS_PAPERS = /incorporation|articles\s+of\s+association|memorandum|\bMoA\b|\bAoA\b|shareholder|partnership\s+deed|operating\s+agreement|\bLLP\b|\bCIN\b|director|beneficial\s+owner|\bUBO\b|board\s+resolution|authority\s+letter|entity\s+registration|business\s+(?:registration|proof|document|papers)|trade\s+licen|\bIEC\b|udyam|\bMSME\b/i;

const SOMETIMES = /\b(?:if\s+(?:asked|requested|needed|required|it\s+asks|registered|applicable|\w+\s+asks)|sometimes|in\s+some\s+cases|may\s+(?:ask|need|request)|can\s+ask|only\s+when|on\s+request|for\s+(?:larger|large|higher|high-value)|extra|possibly|depending|where\s+applicable)\b/i;

export interface KycDocumentRow {
  /** The kinds of document the sentence names, in display order. */
  types: DocType[];
  /** The provider's own wording. */
  text: string;
  /** "required" unless the sentence says it is only sometimes asked for. */
  need: "required" | "sometimes";
}

export interface KycSpecimenItem {
  type: DocType;
  label: string;
  need: "required" | "sometimes";
}

export function documentTypes(text: string): DocType[] {
  const found = new Set<DocType>();
  for (const [type, pattern] of PATTERNS) if (pattern.test(text)) found.add(type);
  // A bank statement shown as proof of address or proof of income is not also a bank-account-details request.
  if (found.has("address") && !/bank\s+(?:account|details|proof|ownership)|\bIBAN\b|\bIFSC\b/i.test(text)) found.delete("bank");
  if (found.has("funds") && !/bank\s+(?:account|details|proof|ownership)|\bIBAN\b|\bIFSC\b/i.test(text)) found.delete("bank");
  // Specific IDs (Emirates ID, Voter ID, Residence card) shouldn't spawn a redundant generic Photo ID unless the sentence names generic IDs too.
  if (found.has("id") && (found.has("emirates_id") || found.has("voter") || found.has("residence")) && !EXPLICIT_GENERIC_ID.test(text)) {
    found.delete("id");
  }
  // Mentioning "GST registration" alone means GST certificate, not also generic incorporation papers.
  if (found.has("gst") && found.has("business") && !EXPLICIT_BUSINESS_PAPERS.test(text)) {
    found.delete("business");
  }
  const ordered = ORDER.filter((type) => found.has(type));
  return ordered.length ? ordered : ["other"];
}

/** One row per sentence the provider wrote: its document list, then its note (often the only place a business's papers are named). */
export function kycDocumentRows(documents: readonly string[], note?: string | null): KycDocumentRow[] {
  const lines = [...documents, ...(note ? note.split(/(?<=[.!?])\s+(?=[A-Z])/) : [])]
    .map((line) => line.trim())
    .filter(Boolean);
  // A provider note often repeats a listed document word for word; show it once.
  return [...new Set(lines)].map((text) => ({ types: documentTypes(text), text, need: SOMETIMES.test(text) ? "sometimes" : "required" }));
}

/** Deduplicated visual specimen cards to show in the KYC document gallery, ordered by identity first. */
export function kycSpecimenSummary(rows: readonly KycDocumentRow[]): KycSpecimenItem[] {
  const needs = new Map<DocType, "required" | "sometimes">();
  for (const row of rows) {
    for (const type of row.types) {
      if (type === "other") continue;
      const existing = needs.get(type);
      if (!existing || row.need === "required") needs.set(type, row.need);
    }
  }
  return ORDER.filter((type) => needs.has(type)).map((type) => ({
    type,
    label: DOC_LABEL[type],
    need: needs.get(type)!,
  }));
}
