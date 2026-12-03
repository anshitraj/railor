/**
 * Turns a provider's own KYC wording into a checklist a person can scan: which
 * exact kind of document each line is about (so the matching country-specific
 * specimen picture stands in for it), and whether the provider asks for it up
 * front or only sometimes. Nothing is fabricated: every row keeps the
 * provider's own sentence, and a document is only shown when the sentence names
 * it (Aadhaar card, PAN card, Indian/US/UK/CA/AU/EU/SG/UAE passport, country
 * driving licence, Emirates ID, Singapore NRIC, UK BRP, US Green Card, SSN,
 * GST certificate, IEC certificate, EIN letter, cancelled cheque, etc.).
 */
export type DocType =
  | "aadhaar"
  | "pan"
  | "in_passport"
  | "us_passport"
  | "uk_passport"
  | "ca_passport"
  | "au_passport"
  | "eu_passport"
  | "sg_passport"
  | "ae_passport"
  | "passport"
  | "in_driving"
  | "us_driving"
  | "uk_driving"
  | "ca_driving"
  | "au_driving"
  | "eu_driving"
  | "driving"
  | "voter"
  | "emirates_id"
  | "nric"
  | "sa_iqama"
  | "ssn"
  | "us_state_id"
  | "us_green_card"
  | "uk_brp"
  | "ca_pr_card"
  | "au_medicare"
  | "residence"
  | "id"
  | "selfie"
  | "gst"
  | "iec"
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
  in_passport: "Indian passport",
  us_passport: "US passport",
  uk_passport: "UK passport",
  ca_passport: "Canadian passport",
  au_passport: "Australian passport",
  eu_passport: "EU passport",
  sg_passport: "Singapore passport",
  ae_passport: "UAE passport",
  passport: "Passport",
  in_driving: "Indian driving licence",
  us_driving: "US driver’s license",
  uk_driving: "UK driving licence",
  ca_driving: "Canadian driver’s licence",
  au_driving: "Australian driver licence",
  eu_driving: "EU driving licence",
  driving: "Driving licence",
  voter: "Voter ID (EPIC)",
  emirates_id: "Emirates ID",
  nric: "Singapore NRIC / FIN",
  sa_iqama: "Saudi Iqama",
  ssn: "US Social Security card",
  us_state_id: "US State ID card",
  us_green_card: "US Green Card",
  uk_brp: "UK Biometric Residence Permit (BRP)",
  ca_pr_card: "Canadian PR card",
  au_medicare: "Australian Medicare card",
  residence: "Residence card / permit",
  id: "National Photo ID",
  selfie: "Selfie / Video KYC",
  gst: "GST certificate",
  iec: "IEC certificate",
  ein: "EIN letter (CP 575)",
  business: "Certificate of Incorporation",
  cheque: "Cancelled cheque",
  bank: "Bank account details",
  address: "Proof of address",
  funds: "Source of funds",
  other: "Also needed",
};

/** Display order: government identity first, then biometrics, business and banking papers. */
const ORDER: DocType[] = [
  "aadhaar",
  "pan",
  "in_passport",
  "us_passport",
  "uk_passport",
  "ca_passport",
  "au_passport",
  "eu_passport",
  "sg_passport",
  "ae_passport",
  "passport",
  "in_driving",
  "us_driving",
  "uk_driving",
  "ca_driving",
  "au_driving",
  "eu_driving",
  "driving",
  "voter",
  "emirates_id",
  "nric",
  "sa_iqama",
  "ssn",
  "us_state_id",
  "us_green_card",
  "uk_brp",
  "ca_pr_card",
  "au_medicare",
  "residence",
  "id",
  "selfie",
  "gst",
  "iec",
  "ein",
  "business",
  "cheque",
  "bank",
  "address",
  "funds",
];

const EEA_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR",
  "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK",
  "SI", "ES", "SE", "NO", "IS", "LI", "EU", "CH",
]);

const PASSPORT_BY_COUNTRY: Record<string, DocType> = {
  IN: "in_passport",
  US: "us_passport",
  GB: "uk_passport",
  CA: "ca_passport",
  AU: "au_passport",
  SG: "sg_passport",
  AE: "ae_passport",
};

const DRIVING_BY_COUNTRY: Record<string, DocType> = {
  IN: "in_driving",
  US: "us_driving",
  GB: "uk_driving",
  CA: "ca_driving",
  AU: "au_driving",
};

const RESIDENCE_BY_COUNTRY: Record<string, DocType> = {
  US: "us_green_card",
  GB: "uk_brp",
  CA: "ca_pr_card",
  SA: "sa_iqama",
};

/** Infers ISO-3166 country (or "EU") from an explicit country code or the provider's KYC scope line. */
export function inferKycCountry(scope?: string | null, explicitCountry?: string | null): string | undefined {
  if (explicitCountry && /^[A-Za-z]{2}$/.test(explicitCountry.trim())) {
    return explicitCountry.trim().toUpperCase();
  }
  if (!scope) return undefined;
  if (/\b(?:India|Indian|INR|FIU-IND)\b/i.test(scope)) return "IN";
  if (/\b(?:United States|U\.S\.A?\.|US-based|USA)\b/i.test(scope)) return "US";
  if (/\b(?:United Kingdom|British|\bUK\b)\b/i.test(scope)) return "GB";
  if (/\b(?:Canada|Canadian|FINTRAC)\b/i.test(scope)) return "CA";
  if (/\b(?:Australia|Australian|AUSTRAC)\b/i.test(scope)) return "AU";
  if (/\b(?:UAE|United Arab Emirates|Emirati|Dubai)\b/i.test(scope)) return "AE";
  if (/\b(?:Singapore|Singpass|MAS)\b/i.test(scope)) return "SG";
  if (/\b(?:Saudi Arabia|Saudi|SAMA)\b/i.test(scope)) return "SA";
  if (/\b(?:Europe|European Union|EEA|SEPA|Germany|France|Netherlands|Spain|Italy|Ireland|Switzerland)\b/i.test(scope)) return "EU";
  return undefined;
}

function resolvePassportType(country?: string): DocType {
  if (!country) return "passport";
  if (PASSPORT_BY_COUNTRY[country]) return PASSPORT_BY_COUNTRY[country]!;
  if (EEA_COUNTRIES.has(country)) return "eu_passport";
  return "passport";
}

function resolveDrivingType(country?: string): DocType {
  if (!country) return "driving";
  if (DRIVING_BY_COUNTRY[country]) return DRIVING_BY_COUNTRY[country]!;
  if (EEA_COUNTRIES.has(country)) return "eu_driving";
  return "driving";
}

function resolveResidenceType(country?: string): DocType {
  if (!country) return "residence";
  return RESIDENCE_BY_COUNTRY[country] ?? "residence";
}

/** Strips explicit "cannot accept X" disclaimers so excluded documents never appear as required specimens. */
function stripExcludedClauses(text: string): string {
  return text.replace(/(?:cannot|can’t|can't|does not|doesn’t|doesn't|will not|won’t|won't|not)\s+accept[^.;)]*/gi, "");
}

const PATTERNS: Array<[DocType, RegExp]> = [
  ["aadhaar", /aadhaar|aadhar/i],
  ["pan", /\bPAN\b|permanent account number/i],
  // Country-specific explicit passports
  ["in_passport", /\bIndian\s+passport\b/i],
  ["us_passport", /\b(?:US|U\.S\.|American)\s+passport(?:\s+card)?\b|passport\s+issued\s+in\s+the\s+USA?\b/i],
  ["uk_passport", /\b(?:UK|British)\s+passport\b/i],
  ["ca_passport", /\bCanadian(?:\s+or\s+foreign)?\s+passport\b/i],
  ["au_passport", /\bAustralian(?:\s+or\s+foreign)?\s+passport\b/i],
  ["eu_passport", /\b(?:EU|EEA|European|German|French|Dutch|Irish|Spanish|Italian)\s+passport\b/i],
  ["sg_passport", /\bSingapore(?:an)?\s+passport\b/i],
  ["ae_passport", /\b(?:UAE|Emirati)\s+passport\b/i],
  ["passport", /passport/i],
  // Country-specific explicit driving licences
  ["in_driving", /\bIndian\s+driv(?:er|ing)\S*\s+licen[cs]e\b/i],
  ["us_driving", /\b(?:US|U\.S\.)\s+driv(?:er|ing)\S*\s+licen[cs]e\b|driv(?:er|ing)\S*\s+licen[cs]e\s+issued\s+in\s+the\s+USA?\b/i],
  ["uk_driving", /\b(?:UK|British|provisional)\s+driv(?:er|ing)\S*\s+licen[cs]e\b/i],
  ["ca_driving", /\bCanadian\s+driv(?:er|ing)\S*\s+licen[cs]e\b/i],
  ["au_driving", /\bAustralian\s+driv(?:er|ing)\S*\s+licen[cs]e\b/i],
  ["eu_driving", /\b(?:EU|EEA|European)\s+(?:full\s+)?driv(?:er|ing)\S*\s+licen[cs]e\b/i],
  ["driving", /driv(?:er|ing)\S*\s+licen[cs]e/i],
  // Regional & national photo IDs
  ["voter", /voter(?:\s+id|\s+card|\s+identity)?|\bEPIC\b/i],
  ["emirates_id", /emirates\s+id/i],
  ["nric", /\bNRIC\b|\bFIN\b|Singpass(?:\s+MyInfo)?/i],
  ["sa_iqama", /\biqama\b/i],
  ["ssn", /\bSSN\b|social security(?:\s+number|\s+card)?/i],
  ["us_state_id", /\b(?:US\s+)?state\s+id\b|ID\s+card\s+issued\s+in\s+the\s+USA?\b/i],
  ["us_green_card", /green\s+card|\bUS\s+permanent\s+resident(?:\s+card)?\b|resident\s+alien\s+card|employment\s+authori[sz]ation\s+(?:card|document)/i],
  ["uk_brp", /\bBRP\b|biometric\s+residence\s+permit/i],
  ["ca_pr_card", /\bCanadian\s+permanent\s+resident(?:\s+card)?\b|\bPR\s+card\b/i],
  ["au_medicare", /\bMedicare(?:\s+card)?\b/i],
  ["residence", /residence\s+(?:card|permit)|residency\s+(?:card|permit)|permanent\s+resident(?:\s+card)?|civil\s+id|qatar\s+id/i],
  ["id", /\bphoto\s+id\b|national\s+id(?:entity)?(?:\s+card)?|government-issued|identity\s+(?:document|card|verification|proof)|\bID\s+(?:card|proof|verification)\b|\bID\b|identity/i],
  ["selfie", /selfie|liveness|video\s+(?:call|kyc|verification|check)|holding\s+your\s+id|\bface\s+scan\b|\bfacial\s+(?:check|selfie)\b|\bface\b/i],
  // Business, tax & banking papers
  ["gst", /\bGST\b|GSTIN/i],
  ["iec", /\bIEC\b|importer[\s-]exporter\s+code/i],
  ["ein", /\bEIN\b|CP\s?575|employer identification/i],
  ["business", /incorporation|registration|registered|udyam|\bMSME\b|trade\s+licen|articles\s+of\s+association|memorandum|\bMoA\b|\bAoA\b|shareholder|partnership\s+deed|operating\s+agreement|\bLLP(?:IN)?\b|\bCIN\b|director|beneficial\s+owner|\bUBO\b|board\s+resolution|authority\s+letter|business\s+(?:proof|document|papers)/i],
  ["cheque", /cancelled\s+che(?:que|ck)|void(?:ed)?\s+check/i],
  ["bank", /bank\s+(?:account|details|proof|ownership|statement)|account\s+number|account\s+statement|\bIBAN\b|\bIFSC\b/i],
  ["address", /proof\s+of\s+address|address\s+proof|utility\s+bill|electricity\s+bill|phone\s+bill|council\s+tax|tenancy|lease|rental\s+agreement|\baddress\b/i],
  ["funds", /pay\s+stub|payslip|salary|source\s+of\s+(?:funds|money|income|wealth)|where\s+the\s+money|proof\s+of\s+income|tax\s+return|\bW-2\b|\bITR\b|income\s+tax|invoice|purpose\s+code|\bFIRA\b|\bFIRC\b/i],
];

const SPECIFIC_PASSPORTS: DocType[] = ["in_passport", "us_passport", "uk_passport", "ca_passport", "au_passport", "eu_passport", "sg_passport", "ae_passport"];
const SPECIFIC_DRIVING: DocType[] = ["in_driving", "us_driving", "uk_driving", "ca_driving", "au_driving", "eu_driving"];
const SPECIFIC_RESIDENCE: DocType[] = ["us_green_card", "uk_brp", "ca_pr_card", "sa_iqama"];
const SPECIFIC_GOV_IDS: DocType[] = [
  "aadhaar", "pan", ...SPECIFIC_PASSPORTS, "passport", ...SPECIFIC_DRIVING, "driving",
  "voter", "emirates_id", "nric", "sa_iqama", "us_state_id", "us_green_card", "uk_brp", "ca_pr_card", "au_medicare", "residence",
];

/** Explicit separate national/state ID card mention (not just a category header like "Photo ID: passport or driving licence"). */
const EXPLICIT_SEPARATE_NATIONAL_ID = /national\s+id(?:entity)?(?:\s+card)?|provincial\s+photo\s+id|Australian\s+Photo\s+ID|other\s+id|alternate\s+id/i;
/** Explicit incorporation/entity phrases (used so "GST registration" or "IEC certificate" alone doesn't duplicate incorporation papers). */
const EXPLICIT_BUSINESS_PAPERS = /incorporation|articles\s+of\s+association|memorandum|\bMoA\b|\bAoA\b|shareholder|partnership\s+deed|operating\s+agreement|\bLLP(?:IN)?\b|\bCIN\b|director|beneficial\s+owner|\bUBO\b|board\s+resolution|authority\s+letter|entity\s+registration|business\s+(?:registration|proof|document|papers)|trade\s+licen|udyam|\bMSME\b/i;

const SOMETIMES = /\b(?:if\s+(?:asked|requested|needed|required|it\s+asks|registered|applicable|exporting|\w+\s+asks)|sometimes|in\s+some\s+cases|may\s+(?:ask|need|request)|can\s+ask|only\s+when|on\s+request|for\s+(?:larger|large|higher|high-value)|extra|possibly|depending|where\s+applicable)\b/i;

export interface KycDocumentOptions {
  country?: string | null;
  scope?: string | null;
}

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

export function documentTypes(text: string, options?: KycDocumentOptions): DocType[] {
  const cleaned = stripExcludedClauses(text);
  const country = inferKycCountry(options?.scope, options?.country);
  const found = new Set<DocType>();
  for (const [type, pattern] of PATTERNS) if (pattern.test(cleaned)) found.add(type);

  // Deduplicate generic passport / driving / residence when a specific country variant already matched.
  if (SPECIFIC_PASSPORTS.some((t) => found.has(t))) {
    found.delete("passport");
  } else if (found.has("passport") && country) {
    found.delete("passport");
    found.add(resolvePassportType(country));
  }

  if (SPECIFIC_DRIVING.some((t) => found.has(t))) {
    found.delete("driving");
  } else if (found.has("driving") && country) {
    found.delete("driving");
    found.add(resolveDrivingType(country));
  }

  if (SPECIFIC_RESIDENCE.some((t) => found.has(t))) {
    // Keep generic residence only if sentence separately names another residence type without matching a specific one.
    if (!/permanent\s+resident(?:\s+card)?.*?\bBRP\b|\bBRP\b.*?permanent\s+resident/i.test(cleaned)) {
      found.delete("residence");
    }
  } else if (found.has("residence") && country) {
    found.delete("residence");
    found.add(resolveResidenceType(country));
  }

  // A bank statement shown as proof of address or proof of income is not also a bank-account-details request.
  if (found.has("address") && !/bank\s+(?:account|details|proof|ownership)|\bIBAN\b|\bIFSC\b/i.test(cleaned)) found.delete("bank");
  if (found.has("funds") && !/bank\s+(?:account|details|proof|ownership)|\bIBAN\b|\bIFSC\b/i.test(cleaned)) found.delete("bank");

  // Resolve or suppress generic "Photo ID" so country-specific docs don't spawn an unrelated Dutch ID specimen.
  if (found.has("id")) {
    const hasSpecificGovId = SPECIFIC_GOV_IDS.some((t) => found.has(t));
    if (hasSpecificGovId && !EXPLICIT_SEPARATE_NATIONAL_ID.test(cleaned)) {
      found.delete("id");
    } else if (country === "US" && !found.has("us_state_id")) {
      found.delete("id");
      found.add("us_state_id");
    } else if (country === "AE" && !found.has("emirates_id")) {
      found.delete("id");
      found.add("emirates_id");
    } else if (country === "SG" && !found.has("nric")) {
      found.delete("id");
      found.add("nric");
    } else if (country === "IN" && hasSpecificGovId) {
      found.delete("id");
    }
  }

  // Mentioning "GST registration" or "IEC certificate" alone means GST/IEC, not also generic incorporation papers.
  if ((found.has("gst") || found.has("iec")) && found.has("business") && !EXPLICIT_BUSINESS_PAPERS.test(cleaned)) {
    found.delete("business");
  }

  const ordered = ORDER.filter((type) => found.has(type));
  return ordered.length ? ordered : ["other"];
}

/** One row per sentence the provider wrote: its document list, then its note (often the only place a business's papers are named). */
export function kycDocumentRows(documents: readonly string[], note?: string | null, options?: KycDocumentOptions): KycDocumentRow[] {
  const lines = [...documents, ...(note ? note.split(/(?<=[.!?])\s+(?=[A-Z])/) : [])]
    .map((line) => line.trim())
    .filter(Boolean);
  // A provider note often repeats a listed document word for word; show it once.
  return [...new Set(lines)].map((text) => ({ types: documentTypes(text, options), text, need: SOMETIMES.test(text) ? "sometimes" : "required" }));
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
