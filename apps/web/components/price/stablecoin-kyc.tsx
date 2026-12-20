"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { ProviderKyc } from "@railor/core";
import {
  CASH_OUT_CURRENCIES,
  CASH_PICKUP_CURRENCIES,
  isCashOutCurrency,
  isCashPickupCurrency,
  type Destination,
  type StablecoinProfile,
} from "../../lib/stablecoin-routes";
import { SummaryBanner } from "./provider-summary";
import { VerificationGuide } from "../app/verification-guide";
import layout from "../app/price-check.module.css";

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
        if (kyc) kycCache.set(cacheKey, kyc);
        setState({ key: cacheKey, kyc });
      })
      .catch(() => {
        if (!ctl.signal.aborted) setState({ key: cacheKey, kyc: null });
      });
    return () => ctl.abort();
  }, [cacheKey, slug, profile, country]);

  const kyc = state.key === cacheKey ? state.kyc : cached;
  if (kyc === undefined) return <p className={layout.contextEmpty} role="status">Checking document requirements…</p>;
  const unavailable = <SummaryBanner title="Verification" value={`Check with ${provider}`} art="verification">Ask which documents you need for this account and destination.</SummaryBanner>;
  if (!kyc) return unavailable;

  if (!kyc.documents.length && !kyc.approvalTime) return unavailable;
  return (
    <>
      <VerificationGuide key={cacheKey} provider={provider} documents={kyc.documents} kyc={{ ...kyc, country: kyc.country ?? country }} />
      <a className={layout.sourceLink} href={kyc.documentsUrl} target="_blank" rel="noreferrer noopener">
        {provider} KYC source <ArrowUpRight size={12} aria-hidden />
      </a>
    </>
  );
}
