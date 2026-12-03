"use client";

import { useEffect, useState } from "react";
import { Expand, X } from "lucide-react";
import { DOC_LABEL, kycSpecimenSummary, type DocType, type KycDocumentRow } from "../../lib/kyc-documents";
import styles from "./price-check.module.css";

export interface DocSpecimenMeta {
  src: string;
  alt: string;
  hint: string;
  aspect?: "card" | "portrait";
}

/**
 * Sample / specimen images (zero real PII) stored locally under
 * /images/kyc-docs/ so users can visually confirm what each exact KYC document
 * looks like before opening an account. See public/images/kyc-docs/SOURCES.md.
 */
export const DOC_SPECIMENS: Partial<Record<DocType, DocSpecimenMeta>> = {
  aadhaar: {
    src: "/images/kyc-docs/aadhaar.webp",
    alt: "Sample Indian Aadhaar card specimen (dummy placeholder data)",
    hint: "12-digit UIDAI Aadhaar card (masked PDF, PVC card, or DigiLocker e-Aadhaar).",
  },
  pan: {
    src: "/images/kyc-docs/pan.webp",
    alt: "Sample Indian PAN card specimen (dummy placeholder data)",
    hint: "10-character Income Tax Department PAN card (personal or business PAN).",
  },
  in_passport: {
    src: "/images/kyc-docs/passport.webp",
    alt: "Sample Indian e-Passport cover specimen",
    hint: "Unexpired Indian passport — providers usually ask for a clear photo of the bio-data and address pages.",
    aspect: "portrait",
  },
  us_passport: {
    src: "/images/kyc-docs/us-passport.webp",
    alt: "Sample United States Passport cover specimen",
    hint: "Unexpired US Passport book (bio-data page) or US Passport Card.",
    aspect: "portrait",
  },
  uk_passport: {
    src: "/images/kyc-docs/uk-passport.webp",
    alt: "Sample British Passport cover specimen",
    hint: "Unexpired UK passport — upload a clear full-page photo of the bio-data page.",
    aspect: "portrait",
  },
  ca_passport: {
    src: "/images/kyc-docs/ca-passport.webp",
    alt: "Sample Canadian Passport cover specimen",
    hint: "Unexpired Canadian passport (bio-data photo page showing all four corners).",
    aspect: "portrait",
  },
  au_passport: {
    src: "/images/kyc-docs/au-passport.webp",
    alt: "Sample Australian Passport cover specimen",
    hint: "Unexpired Australian passport (photo bio-data page).",
    aspect: "portrait",
  },
  eu_passport: {
    src: "/images/kyc-docs/eu-passport.webp",
    alt: "Sample European Union Passport cover specimen",
    hint: "Unexpired EU / EEA passport (photo bio-data page).",
    aspect: "portrait",
  },
  sg_passport: {
    src: "/images/kyc-docs/sg-passport.webp",
    alt: "Sample Singapore Passport cover specimen",
    hint: "Unexpired Singapore passport (photo bio-data page).",
    aspect: "portrait",
  },
  ae_passport: {
    src: "/images/kyc-docs/ae-passport.webp",
    alt: "Sample United Arab Emirates Passport cover specimen",
    hint: "Unexpired UAE passport (photo bio-data page).",
    aspect: "portrait",
  },
  passport: {
    src: "/images/kyc-docs/generic-passport.webp",
    alt: "Sample international passport cover specimen",
    hint: "Unexpired government passport — providers usually ask for a clear photo of the bio-data page.",
    aspect: "portrait",
  },
  in_driving: {
    src: "/images/kyc-docs/in-driving.webp",
    alt: "Sample Indian Driving Licence smart card specimen (dummy placeholder data)",
    hint: "Valid Indian smart-card Driving Licence (front and back, all four corners visible).",
  },
  us_driving: {
    src: "/images/kyc-docs/driving.webp",
    alt: "Sample US state driver's license specimen (dummy placeholder data)",
    hint: "Valid US state driver’s license (front and back, all four corners visible).",
  },
  uk_driving: {
    src: "/images/kyc-docs/uk-driving.webp",
    alt: "Sample UK DVLA photocard driving licence specimen (dummy placeholder data)",
    hint: "Valid UK full or provisional DVLA photocard driving licence (front and back).",
  },
  ca_driving: {
    src: "/images/kyc-docs/ca-driving.webp",
    alt: "Sample Canadian provincial driver's licence specimen (dummy placeholder data)",
    hint: "Valid Canadian provincial photocard driver’s licence (front and back).",
  },
  au_driving: {
    src: "/images/kyc-docs/au-driving.webp",
    alt: "Sample Australian driver licence specimen (dummy placeholder data)",
    hint: "Valid Australian state or territory photocard driver licence (front and back).",
  },
  eu_driving: {
    src: "/images/kyc-docs/eu-driving.webp",
    alt: "Sample European Union photocard driving licence specimen",
    hint: "Valid EU / EEA photocard driving licence (front and back).",
  },
  driving: {
    src: "/images/kyc-docs/driving.webp",
    alt: "Sample photocard driving licence specimen (dummy placeholder data)",
    hint: "Valid photocard driving licence (front and back, all four corners visible).",
  },
  voter: {
    src: "/images/kyc-docs/voter.webp",
    alt: "Sample Indian Election Commission Voter ID (EPIC) specimen",
    hint: "Election Commission of India Voter ID / EPIC card (front and back).",
  },
  emirates_id: {
    src: "/images/kyc-docs/emirates-id.webp",
    alt: "Sample UAE Emirates ID card specimen (dummy placeholder data)",
    hint: "Valid UAE Resident Identity Card (front and back scan).",
  },
  nric: {
    src: "/images/kyc-docs/sg-nric.webp",
    alt: "Sample Singapore NRIC identity card specimen (dummy placeholder data)",
    hint: "Singapore Pink/Blue NRIC, FIN card, or instant Singpass MyInfo verification.",
  },
  sa_iqama: {
    src: "/images/kyc-docs/sa-iqama.webp",
    alt: "Sample Saudi Arabian Resident Identity (Iqama) specimen (dummy placeholder data)",
    hint: "Valid Kingdom of Saudi Arabia Resident Identity (Iqama) card.",
  },
  ssn: {
    src: "/images/kyc-docs/ssn.webp",
    alt: "Sample US Social Security card specimen (dummy number 000-00-0000)",
    hint: "US Social Security Number (SSN) for US identity & tax verification.",
  },
  us_state_id: {
    src: "/images/kyc-docs/us-state-id.webp",
    alt: "Sample US State Identification Card specimen (dummy placeholder data)",
    hint: "Valid US state-issued REAL ID / non-driver identification card (front and back).",
  },
  us_green_card: {
    src: "/images/kyc-docs/residence.webp",
    alt: "Sample US Permanent Resident Card (Green Card) specimen (dummy placeholder data)",
    hint: "Valid US Permanent Resident Card (Green Card) or Employment Authorization Document.",
  },
  uk_brp: {
    src: "/images/kyc-docs/uk-brp.webp",
    alt: "Sample UK Biometric Residence Permit (BRP) specimen (dummy placeholder data)",
    hint: "Valid UK Biometric Residence Permit (BRP) or UKVI eVisa online share code.",
  },
  ca_pr_card: {
    src: "/images/kyc-docs/ca-pr-card.webp",
    alt: "Sample Canadian Permanent Resident Card specimen (dummy placeholder data)",
    hint: "Valid Canadian Permanent Resident Card (front and back).",
  },
  au_medicare: {
    src: "/images/kyc-docs/au-medicare.webp",
    alt: "Sample Australian Medicare Card specimen (dummy placeholder data)",
    hint: "Valid Australian Medicare card for secondary identity verification.",
  },
  residence: {
    src: "/images/kyc-docs/residence.webp",
    alt: "Sample Permanent Resident Card specimen (dummy placeholder data)",
    hint: "Valid residence permit, permanent resident card, or immigration card.",
  },
  id: {
    src: "/images/kyc-docs/id.webp",
    alt: "Sample government national photo ID card specimen",
    hint: "Unexpired government-issued national photo ID card (both sides).",
  },
  selfie: {
    src: "/images/kyc-docs/selfie.webp",
    alt: "Illustration of a live selfie and Video KYC liveness screen",
    hint: "Live in-app selfie, liveness check, or brief Video KYC call with your ID ready.",
    aspect: "portrait",
  },
  gst: {
    src: "/images/kyc-docs/gst.webp",
    alt: "Sample India Form GST REG-06 registration certificate specimen",
    hint: "Indian GST Registration Certificate (Form GST REG-06) showing your 15-digit GSTIN.",
  },
  iec: {
    src: "/images/kyc-docs/iec.webp",
    alt: "Sample Indian DGFT Importer-Exporter Code (IEC) certificate specimen",
    hint: "DGFT e-IEC certificate required for Indian exporters of goods (and some services).",
  },
  ein: {
    src: "/images/kyc-docs/ein.webp",
    alt: "Sample US IRS CP 575 EIN confirmation letter specimen",
    hint: "IRS CP 575 or 147C letter confirming your US Employer Identification Number.",
  },
  business: {
    src: "/images/kyc-docs/business.webp",
    alt: "Sample Certificate of Incorporation specimen",
    hint: "Certificate of Incorporation (CIN/LLPIN), partnership deed, registry extract or UBO papers.",
  },
  cheque: {
    src: "/images/kyc-docs/cheque.webp",
    alt: "Sample Indian cancelled bank cheque specimen",
    hint: "Bank cheque marked CANCELLED across the face showing account holder name, number and IFSC.",
  },
  bank: {
    src: "/images/kyc-docs/bank.webp",
    alt: "Sample bank account statement specimen",
    hint: "Recent bank statement or account ownership letter showing name, account number and IFSC/IBAN.",
  },
  address: {
    src: "/images/kyc-docs/address.webp",
    alt: "Sample residential utility bill proof of address specimen",
    hint: "Recent electricity/utility bill, bank statement or lease (usually within the last 3 months).",
  },
  funds: {
    src: "/images/kyc-docs/funds.webp",
    alt: "Sample commercial export invoice and payslip source of funds specimen",
    hint: "Client invoice, e-FIRA/FIRC, payslip, W-2/ITR, or bank statement proving source of funds.",
  },
};

function FallbackDocSvg({ height }: { height: number }) {
  return (
    <svg viewBox="0 0 88 58" width={(height * 88) / 58} height={height} aria-hidden="true" focusable="false" style={{ display: "block", flex: "none" }}>
      <path d="M22 2h30l14 14v36a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill="#fff" stroke="#e3dccd" strokeWidth={1.5} />
      <path d="M52 2v10a4 4 0 0 0 4 4h10" fill="#f3eee4" stroke="#e3dccd" strokeWidth={1.5} />
      <rect x={26} y={24} width={32} height={3.6} rx={1.8} fill="#e3dccd" />
      <rect x={26} y={32} width={26} height={3.6} rx={1.8} fill="#e3dccd" />
      <rect x={26} y={40} width={30} height={3.6} rx={1.8} fill="#e3dccd" />
    </svg>
  );
}

/** Crisp specimen card thumbnail for a single document type. */
export function DocumentArt({ type, height = 52 }: { type: DocType; height?: number }) {
  const meta = DOC_SPECIMENS[type];
  if (!meta) return <FallbackDocSvg height={height} />;
  const width = Math.round(height * 1.54);
  return (
    <span className={styles.docThumb} style={{ width, height }} data-aspect={meta.aspect ?? "card"}>
      <img src={meta.src} alt={meta.alt} loading="lazy" decoding="async" />
    </span>
  );
}

/** Visual grid of specimen document cards with click-to-enlarge preview so users can confirm what they need. */
export function DocumentSpecimenGallery({ rows }: { rows: readonly KycDocumentRow[] }) {
  const items = kycSpecimenSummary(rows).filter((item) => Boolean(DOC_SPECIMENS[item.type]));
  const [preview, setPreview] = useState<DocType | null>(null);

  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  if (!items.length) return null;
  const activeMeta = preview ? DOC_SPECIMENS[preview] : null;

  return (
    <div className={styles.docGalleryWrap}>
      <div className={styles.docGalleryHead}>
        <span>Sample documents to have ready</span>
        <small>Tap any card to preview</small>
      </div>
      <div className={styles.docGallery} role="list" aria-label="Sample KYC documents">
        {items.map((item) => {
          const meta = DOC_SPECIMENS[item.type]!;
          return (
            <button
              key={item.type}
              type="button"
              role="listitem"
              className={styles.docCard}
              onClick={() => setPreview(item.type)}
              aria-label={`Preview sample ${item.label}`}
            >
              <span className={styles.docCardMedia} data-aspect={meta.aspect ?? "card"}>
                <img src={meta.src} alt={meta.alt} loading="lazy" decoding="async" />
                <span className={styles.docCardZoom} aria-hidden="true"><Expand size={11} /></span>
              </span>
              <span className={styles.docCardCaption}>
                <strong>{item.label}</strong>
                <em data-need={item.need}>{item.need === "required" ? "Required" : "If asked"}</em>
              </span>
            </button>
          );
        })}
      </div>

      {preview && activeMeta ? (
        <div
          className={styles.docLightbox}
          role="dialog"
          aria-modal="true"
          aria-label={`Sample ${DOC_LABEL[preview]}`}
          onClick={() => setPreview(null)}
        >
          <div className={styles.docLightboxCard} onClick={(event) => event.stopPropagation()}>
            <header className={styles.docLightboxHead}>
              <div>
                <strong>{DOC_LABEL[preview]}</strong>
                <small>Illustrative specimen only · dummy placeholder data</small>
              </div>
              <button type="button" onClick={() => setPreview(null)} aria-label="Close sample preview">
                <X size={16} />
              </button>
            </header>
            <div className={styles.docLightboxImg} data-aspect={activeMeta.aspect ?? "card"}>
              <img src={activeMeta.src} alt={activeMeta.alt} />
            </div>
            <p className={styles.docLightboxHint}>{activeMeta.hint}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
