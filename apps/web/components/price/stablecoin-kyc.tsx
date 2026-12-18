"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, IdCard, ShieldCheck, Timer } from "lucide-react";
import type { ProviderKyc } from "@railor/core";
import { DOC_LABEL, formatKycApprovalTime, kycDocumentRows, resolveKycVerifiers } from "../../lib/kyc-documents";
import {
  CASH_OUT_CURRENCIES,
  CASH_PICKUP_CURRENCIES,
  isCashOutCurrency,
  isCashPickupCurrency,
  type Destination,
  type StablecoinProfile,
} from "../../lib/stablecoin-routes";
import { DocumentSpecimenGallery } from "../app/kyc-document-art";
import layout from "../app/price-check.module.css";
import styles from "./stablecoin.module.css";

const kycCache = new Map<string, ProviderKyc | null>();

export function countryForStablecoinDestination(destination: Destination): string {
  if (destination === "INR") return "IN";
  if (destination === "EUR" || destination === "EURC") return "DE";
  if (isCashOutCurrency(destination)) return CASH_OUT_CURRENCIES[destination].flag;
  if (isCashPickupCurrency(destination)) return CASH_PICKUP_CURRENCIES[destination].flag;
  return "US";
}

export function StablecoinKyc({
  slug,
  provider,
  profile,
  destination,
}: {
  slug: string;
  provider: string;
  profile: StablecoinProfile;
  destination: Destination;
}) {
  const country = countryForStablecoinDestination(destination);
  const cacheKey = `${slug}:${profile}:${country}`;
  const cached = kycCache.has(cacheKey) ? kycCache.get(cacheKey)! : undefined;
  const [state, setState] = useState<{ key: string; kyc: ProviderKyc | null | undefined }>({
    key: cacheKey,
    kyc: cached,
  });

  useEffect(() => {
    if (kycCache.has(cacheKey)) {
      setState({ key: cacheKey, kyc: kycCache.get(cacheKey)! });
      return;
    }
    const ctl = new AbortController();
    const params = new URLSearchParams({ slug, profile, country, direction: "receive" });
    fetch(`/api/kyc?${params}`, { signal: ctl.signal })
      .then(async (res) => {
        if (!res.ok) return null;
        const body = (await res.json()) as { kyc?: ProviderKyc | null };
        return body.kyc ?? null;
      })
      .then((kyc) => {
        if (ctl.signal.aborted) return;
        kycCache.set(cacheKey, kyc);
        setState({ key: cacheKey, kyc });
      })
      .catch(() => {
        if (!ctl.signal.aborted) setState({ key: cacheKey, kyc: null });
      });
    return () => ctl.abort();
  }, [cacheKey, slug, profile, country]);

  const kyc = state.key === cacheKey ? state.kyc : cached;
  if (kyc === undefined) return <p className={layout.contextEmpty} role="status">Checking document requirements…</p>;
  const unavailable = <p className={layout.contextEmpty}>Ask {provider} which documents you need for this account and destination.</p>;
  if (!kyc) return unavailable;

  const rows = kycDocumentRows(kyc.documents, kyc.documentsNote, { country: kyc.country ?? country, scope: kyc.scope });
  if (!rows.length) return unavailable;
  const approvalDigits = kyc.approvalTime
    ? formatKycApprovalTime(kyc.approvalTime.label, kyc.approvalTime.detail)
    : null;
  const verifier = resolveKycVerifiers(provider, kyc);

  return (
    <section className={styles.kycBox} aria-label={`${provider} KYC documents`}>
      <header className={styles.kycHead}>
        <div className={styles.kycTitle}>
          <IdCard size={15} aria-hidden />
          <h4>KYC &amp; documents to prepare</h4>
        </div>
        <span className={styles.kycTime} data-published={Boolean(approvalDigits) || undefined}>
          <Timer size={12} aria-hidden />
          {approvalDigits ?? "Turnaround not published"}
        </span>
      </header>
      <div className={styles.kycVerifierRow}>
        <span className={styles.kycVerifierLabel}>
          <ShieldCheck size={12} aria-hidden /> Verified by <strong>{verifier.primary}</strong>
        </span>
        {verifier.partners.length > 0 ? (
          <ul className={styles.kycPartnerPills} aria-label="KYC verification partners">
            {verifier.partners.map((partner) => (
              <li key={partner}>{partner}</li>
            ))}
          </ul>
        ) : null}
      </div>
      <p className={styles.kycScope}>{kyc.scope}</p>

      <DocumentSpecimenGallery rows={rows} />

      <ul className={styles.kycDocList}>
        {rows.map((row) => (
          <li key={row.text}>
            <div className={styles.kycDocRowHead}>
              <strong>{row.types.map((type) => DOC_LABEL[type]).join(" · ")}</strong>
              <em data-need={row.need}>{row.need === "required" ? "Required" : "If asked"}</em>
            </div>
            <p>{row.text}</p>
          </li>
        ))}
      </ul>

      <footer className={styles.kycFoot}>
        <span>{kyc.approvalTime ? kyc.approvalTime.detail : `${provider} doesn’t publish a fixed KYC turnaround for this account.`}</span>
        <a href={kyc.documentsUrl} target="_blank" rel="noreferrer noopener">
          {provider} KYC source <ArrowUpRight size={12} aria-hidden />
        </a>
      </footer>
    </section>
  );
}
