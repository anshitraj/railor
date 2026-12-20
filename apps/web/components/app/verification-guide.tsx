"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { ProviderKyc } from "@railor/core";
import { formatKycApprovalTime, kycDocumentRows, resolveKycVerifiers } from "../../lib/kyc-documents";
import { VerificationDocuments, documentGroups } from "./verification-documents";
import { Explanation, SummaryBanner } from "../price/provider-summary";
import ui from "../price/provider-summary.module.css";

type VerificationInfo = Pick<ProviderKyc, "scope" | "country" | "documentsNote" | "appliesTo" | "approvalTime" | "verifiedBy">;

export function VerificationGuide({ provider, kyc, documents, useProviderWording }: {
  provider: string;
  kyc?: VerificationInfo;
  documents: string[];
  useProviderWording?: boolean;
}) {
  const [selection, setSelection] = useState("");
  const time = kyc?.approvalTime ?? null;
  const approvalDigits = time ? formatKycApprovalTime(time.label, time.detail) : null;
  const rows = kycDocumentRows(documents, kyc?.documentsNote, { country: kyc?.country, scope: kyc?.scope });
  const sender = kyc?.appliesTo === "sender";
  const verifier = kyc ? resolveKycVerifiers(provider, { ...kyc, documents }) : null;

  if (!time && !rows.length) return null;

  const groups = documentGroups(rows);
  const group = groups.find(g => g.name === selection) ?? groups[0];
  const business = groups.length > 0 || /business|compan|partnership|enterprise|KYB/i.test(kyc?.scope ?? "");
  return (
    <div className={ui.wrap}>
      <h2>{business ? "Business" : "Identity"} verification
        <Explanation label="About verification">
          {kyc?.scope} {time?.detail}
        </Explanation>
      </h2>
      {time && approvalDigits ? (
        <SummaryBanner title="Typical approval" value={approvalDigits} art="verification">
          {/full PDFs/i.test(time.detail) ? `After ${provider} receives complete PDFs` : sender ? "For the sender" : "After document submission"}
        </SummaryBanner>
      ) : (
        <SummaryBanner title="Approval time" value={`Check with ${provider}`} art="verification">
          {time?.label || (sender ? "For the sender" : "After document submission")}
        </SummaryBanner>
      )}
      {verifier && <div className={ui.verified}>
        <ShieldCheck size={20} />Verified by {verifier.primary}
        {!!verifier.partners.length && <Explanation label="Verification partners">{verifier.partners.join(", ")}</Explanation>}
      </div>}
      {sender && <p>Your sender verifies. The recipient shares bank or wallet details.</p>}
      {rows.length > 0 && <VerificationDocuments key={group?.name ?? provider} rows={group?.rows ?? rows}
        useProviderWording={useProviderWording} groups={groups} selected={group?.name} onChange={setSelection} />}
    </div>
  );
}
