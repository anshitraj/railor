import "server-only";

import { evaluateProvider, loadProviderBySlug, loadProviderInputs, loadReferenceData, PRODUCT_TERMS, type Evaluation } from "@railor/core";
import { kycFor, type ProviderKyc } from "@railor/core/kyc";
import { evidence, getDb } from "@railor/database";
import type { CorridorQuery } from "@railor/types";
import { inArray } from "drizzle-orm";
import { providerFacts } from "./provider-facts";
import { NEEDS_CONFIRMATION as UNKNOWN, type ComparisonCandidate, type ComparisonFact, type ComparisonKycSummary, type ComparisonSource, type RouteComparison, type RouteComparisonRequest } from "./route-comparison-model";
import { addPublishedComparisonFacts } from "./route-comparison-published";

export function comparisonLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function lookupKyc(slug: string, customerType: RouteComparisonRequest["customerType"], country?: string): ProviderKyc | null {
  const profile = customerType === "individual" ? "personal" : "business";
  const countries = country ? [country] : ["US", "IN", "GB"];
  for (const code of countries) {
    const send = kycFor(slug, { profile, country: code, direction: "send" });
    if (send && (!country || send.match === "country" || send.match === "general")) return send;
    const receive = kycFor(slug, { profile, country: code, direction: "receive" });
    if (receive && (!country || receive.match === "country" || receive.match === "general")) return receive;
  }
  return (
    kycFor(slug, { profile, country: country ?? "US", direction: "send" })
    ?? kycFor(slug, { profile, country: country ?? "US", direction: "receive" })
  );
}

function toKycSummary(kyc: ProviderKyc | null): ComparisonKycSummary | undefined {
  if (!kyc || (!kyc.documents.length && !kyc.documentsNote)) return undefined;
  return {
    scope: kyc.scope,
    documents: kyc.documents,
    ...(kyc.documentsNote ? { documentsNote: kyc.documentsNote } : {}),
    documentsUrl: kyc.documentsUrl,
    approvalLabel: kyc.approvalTime?.label ?? null,
  };
}

function enrichWithPublishedReferences(
  facts: ComparisonFact[],
  sources: Map<string, ComparisonSource>,
  slug: string,
  kyc: ProviderKyc | null,
  allowFeesAndLimits: boolean,
  currencies?: { from?: string; to?: string },
) {
  const byLabel = new Map(facts.map(fact => [fact.label, fact]));
  const addSrc = (url: string | null | undefined, title: string, verifiedAt: string | null = null): ComparisonSource | undefined => {
    const clean = comparisonLink(url);
    if (!clean) return undefined;
    const item = sources.get(clean) ?? { url: clean, title, verifiedAt };
    sources.set(clean, item);
    return item;
  };

  if (kyc) {
    const kycSource = addSrc(kyc.documentsUrl, "Provider KYC requirements", kyc.reviewedAt ? `${kyc.reviewedAt}T00:00:00.000Z` : null);
    const currentKyc = byLabel.get("KYC / KYB requirements");
    const kycText = kyc.documents.length ? kyc.documents.join(" · ") : kyc.documentsNote;
    if (currentKyc && currentKyc.value === UNKNOWN && kycText) {
      byLabel.set("KYC / KYB requirements", {
        label: "KYC / KYB requirements",
        value: kycText,
        detail: kyc.scope,
        source: kycSource,
      });
    }
    const currentOnboarding = byLabel.get("Onboarding time");
    if (currentOnboarding && currentOnboarding.value === UNKNOWN && kyc.approvalTime) {
      const timeSource = addSrc(kyc.approvalTime.url, "Provider verification turnaround", kyc.reviewedAt ? `${kyc.reviewedAt}T00:00:00.000Z` : null);
      byLabel.set("Onboarding time", {
        label: "Onboarding time",
        value: kyc.approvalTime.label,
        detail: kyc.approvalTime.detail,
        source: timeSource ?? kycSource,
      });
    }
  }

  const published = providerFacts(slug, { from: currencies?.from ?? "", to: currencies?.to ?? "" });
  if (published && allowFeesAndLimits) {
    const feeEntry = published.fees;
    const currentFees = byLabel.get("Published fees");
    if (currentFees && currentFees.value === UNKNOWN && feeEntry?.lines.length) {
      const s = feeEntry.sources[0] ? addSrc(feeEntry.sources[0].url, feeEntry.sources[0].label) : undefined;
      byLabel.set("Published fees", {
        label: "Published fees",
        value: feeEntry.lines.join(" "),
        detail: "Published provider fee schedule",
        source: s,
      });
    }
    const limitEntry = published.limits;
    const currentLimits = byLabel.get("Published limits");
    if (currentLimits && currentLimits.value === UNKNOWN && limitEntry?.lines.length) {
      const s = limitEntry.sources[0] ? addSrc(limitEntry.sources[0].url, limitEntry.sources[0].label) : undefined;
      byLabel.set("Published limits", {
        label: "Published limits",
        value: limitEntry.lines.join(" "),
        detail: "Published transfer limits",
        source: s,
      });
    }
    const taxEntry = published.tax;
    const currentTax = byLabel.get("Tax on transfer");
    if (currentTax && currentTax.value === UNKNOWN && taxEntry?.lines.length) {
      const s = taxEntry.sources[0] ? addSrc(taxEntry.sources[0].url, taxEntry.sources[0].label) : undefined;
      byLabel.set("Tax on transfer", {
        label: "Tax on transfer",
        value: taxEntry.lines.join(" "),
        detail: "Published tax note",
        source: s,
      });
    }
    const deliveryEntry = published.delivery;
    const currentTiming = byLabel.get("Payout timing");
    if (currentTiming && currentTiming.value === UNKNOWN && deliveryEntry) {
      const s = deliveryEntry.sources[0] ? addSrc(deliveryEntry.sources[0].url, deliveryEntry.sources[0].label) : undefined;
      byLabel.set("Payout timing", {
        label: "Payout timing",
        value: deliveryEntry.label,
        detail: deliveryEntry.detail,
        source: s,
      });
    }
    const paperworkEntry = published.paperwork;
    const currentOther = byLabel.get("Other requirements");
    if (currentOther && currentOther.value === UNKNOWN && paperworkEntry?.lines.length) {
      const s = paperworkEntry.sources[0] ? addSrc(paperworkEntry.sources[0].url, paperworkEntry.sources[0].label) : undefined;
      byLabel.set("Other requirements", {
        label: "Other requirements",
        value: paperworkEntry.lines.join(" "),
        detail: "Remittance paperwork & receipts",
        source: s,
      });
    }
  }

  return [...byLabel.values()];
}

export async function buildRouteComparison(request: RouteComparisonRequest): Promise<RouteComparison | null> {
  const [inputs, reference, profiles] = await Promise.all([
    loadProviderInputs(),
    loadReferenceData(),
    Promise.all(request.providers.map(loadProviderBySlug)),
  ]);
  const hasRoute = Boolean(request.from && request.to);
  const from = request.from ? reference.countries.find(country => country.code === request.from) : undefined;
  const to = request.to ? reference.countries.find(country => country.code === request.to) : undefined;
  if ((hasRoute && (!from || !to)) || profiles.some(profile => !profile || profile.provider.isDemo)) return null;

  const now = new Date();

  if (!hasRoute) {
    const generalItems = profiles.flatMap(profile => {
      if (!profile) return [];
      const input = inputs.find(provider => provider.slug === profile.provider.slug && !provider.isDemo);
      if (!input) return [];
      const requirements = profile.requirements.filter(row => row.mandatory && (!row.customerType || row.customerType === request.customerType));
      const fees = request.product ? profile.fees.filter(row => row.product === request.product) : profile.fees;
      const limits = profile.limits.filter(row => (!request.product || row.product === request.product) && (!row.customerType || row.customerType === request.customerType));
      return [{ profile, input, requirements, fees, limits }];
    });
    if (generalItems.length !== 2) return null;

    const evidenceIds = [...new Set(generalItems.flatMap(item =>
      [...item.requirements, ...item.fees, ...item.limits].flatMap(row => row.evidenceId ? [row.evidenceId] : [])))];
    const citations = evidenceIds.length
      ? await (await getDb()).select({
        id: evidence.id, url: evidence.sourceUrl, title: evidence.sourceTitle, verifiedAt: evidence.lastVerifiedAt,
      }).from(evidence).where(inArray(evidence.id, evidenceIds))
      : [];
    const byId = new Map(citations.map(row => [row.id, row]));

    const candidates = generalItems.map(({ profile, input, requirements, fees, limits }): ComparisonCandidate => {
      const { provider } = profile;
      const sources = new Map<string, ComparisonSource>();
      function addSource(value: string | null | undefined, title: string | null, date: Date | null) {
        const url = comparisonLink(value);
        if (url && !sources.has(url)) sources.set(url, { url, title: title || new URL(url).hostname, verifiedAt: date?.toISOString() ?? null });
      }
      for (const row of [...requirements, ...fees, ...limits]) {
        const source = row.evidenceId ? byId.get(row.evidenceId) : undefined;
        if (source) addSource(source.url, source.title, source.verifiedAt);
      }
      for (const row of profile.sources.filter(source =>
        source.sourceType === "official_docs" || source.sourceType === "pricing" || source.sourceType === "terms").slice(0, 4)) {
        addSource(row.url, row.title, row.lastCheckedAt);
      }
      addSource(provider.docsUrl, "Provider documentation", null);

      const supportedFacets = input.facets.filter(facet => facet.availability === "supported" || facet.availability === "partial");
      const productList = [...new Set(input.products ?? supportedFacets.map(facet => facet.product))];
      const productLabels = productList.map(code => PRODUCT_TERMS.find(term => term.product === code)?.label ?? code.replaceAll("_", " "));
      const destCountries = new Set(supportedFacets.map(facet => facet.destinationCountry).filter((c): c is string => Boolean(c)));
      const destCurrencies = [...new Set(supportedFacets.map(facet => facet.destinationCurrency).filter((c): c is string => Boolean(c)))];
      const rails = [...new Set(supportedFacets.map(facet => facet.sourceNamedRail ?? facet.paymentMethod ?? facet.sourceEndpointType?.replaceAll("_", " ")).filter((r): r is string => Boolean(r)))];

      const kyc = lookupKyc(provider.slug, request.customerType);
      const otherProfileKyc = !kyc ? lookupKyc(provider.slug, request.customerType === "business" ? "individual" : "business") : null;
      const verificationRequirements = [...new Set(requirements.filter(row => row.kind === "kyc" || row.kind === "kyb").map(row => row.label))];
      const otherRequirements = [...new Set(requirements.filter(row => row.kind !== "kyc" && row.kind !== "kyb").map(row => row.label))];
      const onboarding = provider.onboardingDays === null ? null : `About ${provider.onboardingDays} ${provider.onboardingDays === 1 ? "day" : "days"}`;
      const feeSummary = [...new Set(fees.map(row => row.summary))].slice(0, 3).join(" • ");
      const limitSummary = [...new Set(limits.map(row => row.summary))].slice(0, 3).join(" • ");

      const coverageSummary = destCountries.size || destCurrencies.length
        ? [
          destCountries.size ? `${destCountries.size} destination ${destCountries.size === 1 ? "country" : "countries"}` : null,
          destCurrencies.length ? `${destCurrencies.length} ${destCurrencies.length === 1 ? "currency" : "currencies"} (${destCurrencies.slice(0, 5).join(", ")}${destCurrencies.length > 5 ? "…" : ""})` : null,
        ].filter(Boolean).join(" · ")
        : UNKNOWN;

      const baseFacts: ComparisonFact[] = [
        { label: "Supported products", value: productLabels.join(", ") || UNKNOWN },
        { label: "Documented coverage", value: coverageSummary, detail: supportedFacets.length ? `${supportedFacets.length} catalog route entries` : undefined },
        { label: "KYC / KYB requirements", value: verificationRequirements.join(" · ") || UNKNOWN, detail: verificationRequirements.length ? "Published documents and eligibility conditions" : undefined },
        { label: "Onboarding time", value: onboarding ?? UNKNOWN, detail: onboarding ? "Provider-wide estimate" : undefined },
        { label: "Payout timing", value: provider.advertisedSettlement ?? UNKNOWN, detail: provider.advertisedSettlement ? "Provider-wide estimate" : undefined },
        { label: "Supported rails", value: rails.slice(0, 6).join(", ") || UNKNOWN },
        { label: "Published fees", value: feeSummary || UNKNOWN },
        { label: "Tax on transfer", value: UNKNOWN },
        { label: "Published limits", value: limitSummary || UNKNOWN },
        { label: "Other requirements", value: otherRequirements.join(", ") || UNKNOWN },
      ];

      const enrichedFacts = enrichWithPublishedReferences(baseFacts, sources, provider.slug, kyc, true);
      const publishedFeesFact = enrichedFacts.find(f => f.label === "Published fees");
      const timingFact = enrichedFacts.find(f => f.label === "Payout timing");
      const onboardingFact = enrichedFacts.find(f => f.label === "Onboarding time");

      const advantages = [
        productLabels.length ? `Offers ${productLabels.join(", ").toLowerCase()}.` : null,
        timingFact && timingFact.value !== UNKNOWN ? `Published timing: ${timingFact.value}.` : null,
        publishedFeesFact && publishedFeesFact.value !== UNKNOWN ? "Publishes transparent fee schedules on its own site." : null,
        kyc?.approvalTime ? `Published KYC turnaround: ${kyc.approvalTime.label}.` : onboardingFact && onboardingFact.value !== UNKNOWN ? `Onboarding estimate: ${onboardingFact.value}.` : null,
      ].filter((value): value is string => Boolean(value)).slice(0, 3);

      const considerations = [
        !kyc && otherProfileKyc
          ? `Published KYC on file is for ${request.customerType === "business" ? "personal" : "business"} accounts — confirm ${request.customerType === "business" ? "business" : "personal"} eligibility directly.`
          : null,
        "Add a From → To country route above to verify corridor eligibility, local rails and country-specific taxes.",
      ].filter((value): value is string => Boolean(value));

      return {
        slug: provider.slug,
        name: provider.name,
        category: provider.category,
        description: provider.description ?? null,
        website: comparisonLink(provider.websiteUrl),
        product: request.product ?? productList[0] ?? null,
        verdict: "overview",
        reason: provider.description || `${provider.name} (${provider.category}). Pick a From → To route above to check exact corridor eligibility.`,
        advantages,
        considerations,
        facts: enrichedFacts,
        sources: [...sources.values()],
        kyc: toKycSummary(kyc),
      };
    });

    return {
      mode: "general",
      request,
      origin: null,
      destination: null,
      candidates,
      checkedAt: now.toISOString(),
      productLabel: PRODUCT_TERMS.find(term => term.product === request.product)?.label ?? null,
    };
  }

  // Corridor-specific comparison mode (From -> To selected)
  const query: CorridorQuery = {
    sourceCountry: request.from!,
    destinationCountry: request.to!,
    entityCountry: request.customerType === "business" ? request.from! : undefined,
    customerType: request.customerType,
    product: request.product,
  };
  const reviewed = profiles.flatMap(profile => {
    if (!profile) return [];
    const input = inputs.find(provider => provider.slug === profile.provider.slug && !provider.isDemo);
    if (!input) return [];
    const evaluation = evaluateProvider(input, query, { now });
    const product = request.product ?? evaluation.matchedProduct;
    const destinationCurrency = input.facets.find(facet => facet.id === evaluation.dependedOnRouteId)?.destinationCurrency;
    const requirements = profile.requirements.filter(row => row.mandatory
      && (!row.customerType || row.customerType === request.customerType)
      && (!row.entityCountry || row.entityCountry === request.from));
    const fees = product && evaluation.verdict !== "unavailable" ? profile.fees.filter(row =>
      row.product === product && (!row.destinationCurrency || row.destinationCurrency === destinationCurrency)) : [];
    const limits = product && evaluation.verdict !== "unavailable" ? profile.limits.filter(row =>
      row.product === product && (!row.customerType || row.customerType === request.customerType)
      && (!row.currency || row.currency === destinationCurrency)) : [];
    return [{ profile, evaluation, product, destinationCurrency, requirements, fees, limits }];
  });
  if (reviewed.length !== 2) return null;

  const evidenceIds = [...new Set(reviewed.flatMap(item =>
    [...item.requirements, ...item.fees, ...item.limits].flatMap(row => row.evidenceId ? [row.evidenceId] : [])))];
  const citations = evidenceIds.length
    ? await (await getDb()).select({
      id: evidence.id, url: evidence.sourceUrl, title: evidence.sourceTitle, verifiedAt: evidence.lastVerifiedAt,
    }).from(evidence).where(inArray(evidence.id, evidenceIds))
    : [];
  const byId = new Map(citations.map(row => [row.id, row]));

  const candidates = reviewed.map(({ profile, evaluation, product, destinationCurrency, requirements, fees, limits }): ComparisonCandidate => {
    const { provider } = profile;
    const sources = new Map<string, ComparisonSource>();
    function addSource(value: string | null | undefined, title: string | null, date: Date | null) {
      const url = comparisonLink(value);
      if (url && !sources.has(url)) sources.set(url, { url, title: title || new URL(url).hostname, verifiedAt: date?.toISOString() ?? null });
    }
    for (const row of evaluation.evidence) addSource(row.sourceUrl, row.sourceTitle, row.lastVerifiedAt);
    for (const row of [...requirements, ...fees, ...limits]) {
      const source = row.evidenceId ? byId.get(row.evidenceId) : undefined;
      if (source) addSource(source.url, source.title, source.verifiedAt);
    }
    for (const row of profile.sources.filter(source =>
      source.sourceType === "official_docs" || source.sourceType === "pricing" || source.sourceType === "terms").slice(0, 3)) {
      addSource(row.url, row.title, row.lastCheckedAt);
    }
    addSource(provider.docsUrl, "Provider documentation", null);

    const kyc = lookupKyc(provider.slug, request.customerType, request.from);
    const verificationRequirements = [...new Set(requirements.filter(row => row.kind === "kyc" || row.kind === "kyb").map(row => row.label))];
    const otherRequirements = [...new Set(requirements.filter(row => row.kind !== "kyc" && row.kind !== "kyb").map(row => row.label))];
    const onboarding = provider.onboardingDays === null ? null : `About ${provider.onboardingDays} ${provider.onboardingDays === 1 ? "day" : "days"}`;
    const routeTiming = evaluation.receivingMode?.settlementEstimate;
    const timing = routeTiming ?? provider.advertisedSettlement;
    const productLabel = PRODUCT_TERMS.find(term => term.product === product)?.label;
    const feeSummary = [...new Set(fees.map(row => row.summary))].join(" • ");
    const limitSummary = [...new Set(limits.map(row => row.summary))].join(" • ");
    const missingProductEvidence = evaluation.reasons[0]?.code === "product_unavailable" && !evaluation.evidence.length;
    const verdict = missingProductEvidence ? "unknown" : evaluation.verdict;
    const reason = missingProductEvidence ? "Railor has no catalog entry for this product on the selected route." : primaryReason(evaluation);
    const advantages = [
      verdict === "supported" && "The eligibility rules support this country pair.",
      routeTiming && `Published settlement for the receiving method: ${routeTiming}.`,
      feeSummary && "Publishes pricing information for this product.",
    ].filter((value): value is string => Boolean(value));
    const considerations = missingProductEvidence ? [] : evaluation.reasons.flatMap(row => row.wouldChange).slice(0, 1);

    const baseFacts: ComparisonFact[] = [
      { label: "Product reviewed", value: productLabel ?? UNKNOWN },
      { label: "KYC / KYB requirements", value: verificationRequirements.join(" · ") || UNKNOWN, detail: verificationRequirements.length ? "Published documents and eligibility conditions" : undefined },
      { label: "Onboarding time", value: onboarding ?? UNKNOWN, detail: onboarding ? "Provider-wide estimate" : undefined },
      { label: "Payout timing", value: timing ?? UNKNOWN, detail: routeTiming ? "Published for the receiving method" : timing ? "Provider-wide estimate" : undefined },
      { label: "Receiving method", value: evaluation.receivingMode?.namedRail ?? evaluation.receivingMode?.endpointType?.replaceAll("_", " ") ?? UNKNOWN },
      { label: "Published fees", value: feeSummary || UNKNOWN, detail: feeSummary ? productLabel : undefined },
      { label: "Tax on transfer", value: UNKNOWN },
      { label: "Published limits", value: limitSummary || UNKNOWN, detail: limitSummary ? productLabel : undefined },
      { label: "Other requirements", value: otherRequirements.join(", ") || UNKNOWN },
    ];

    const enrichedFacts = enrichWithPublishedReferences(
      baseFacts,
      sources,
      provider.slug,
      kyc,
      evaluation.verdict !== "unavailable",
      { to: destinationCurrency ?? undefined },
    );

    return addPublishedComparisonFacts({
      slug: provider.slug, name: provider.name, category: provider.category, description: provider.description ?? null,
      website: comparisonLink(provider.websiteUrl), product,
      verdict, reason, advantages, considerations, sources: [...sources.values()],
      kyc: toKycSummary(kyc),
      facts: enrichedFacts,
    }, request);
  });
  return {
    mode: "route",
    request, origin: from!.name, destination: to!.name, candidates, checkedAt: now.toISOString(),
    productLabel: PRODUCT_TERMS.find(term => term.product === request.product)?.label ?? null,
  };
}

function primaryReason(evaluation: Evaluation) {
  return evaluation.reasons[0]?.message ?? "Confirm availability for this country pair.";
}
