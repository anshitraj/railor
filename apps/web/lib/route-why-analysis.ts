import type { Verdict } from "@railor/ui";

export interface RouteReason {
  code: string;
  message: string;
  alsoTrue: string[];
  wouldChange: string[];
}

export interface RouteEvidence {
  sourceUrl: string;
  sourceTitle: string;
  sourceType: string;
  retrievedAt: string;
  lastVerifiedAt: string;
  confidence: number;
  rawExcerpt?: string;
}

export interface RouteReceivingMode {
  stablecoinMode: string;
  endpointType: string | null;
  namedRail: string | null;
  settlementEstimate: string | null;
  complianceDocs: string | null;
}

export interface CorridorResultItem {
  provider: { slug: string; name: string; category: string; isDemo?: boolean };
  eligibility: Verdict;
  confidence: number;
  lastVerifiedAt: string | null;
  reasons: RouteReason[];
  outstandingRequirements: string[];
  facts: Record<string, string | undefined>;
  evidence: RouteEvidence[];
  receivingMode: RouteReceivingMode | null;
  routeConfirmation: string | null;
  confirmedDimensions: string[];
  unconfirmedDimensions: string[];
  rankingConfidence: number;
  score: number;
  rankingInputsUsed: string[];
  rankingInputsMissing: string[];
}

export interface RouteCountryContext {
  iso2: string;
  countryName: string | null;
  cryptoStatus: string | null;
  stablecoinStatus: string | null;
  instantPaymentSystem: string | null;
  localPaymentRails: string[];
  kycRequirements: string[];
  kybRequirements: string[];
  amlRequirements: string[];
  crossBorderRestrictions: string[];
  lastResearchedAt: string | null;
}

export interface RouteBlockerCluster {
  key: string;
  code: string;
  headline: string;
  count: number;
  providers: Array<{ slug: string; name: string }>;
  wouldChange: string[];
}

export interface RouteUnlockLever {
  action: string;
  affectedCount: number;
  sampleProviders: Array<{ slug: string; name: string }>;
}

export interface ReadinessItem {
  id: string;
  status: "pass" | "warn" | "fail" | "info";
  title: string;
  detail: string;
}

export type RouteVerdictTone = "feasible" | "conditional" | "blocked" | "sparse";

export interface RouteWhyAnalysis {
  verdictTone: RouteVerdictTone;
  verdictLabel: string;
  verdictSummary: string;
  feasibilityPct: number;
  workingRails: CorridorResultItem[];
  conditionalRails: CorridorResultItem[];
  actionableRails: CorridorResultItem[];
  blockedRails: CorridorResultItem[];
  insufficientRails: CorridorResultItem[];
  primaryRail: CorridorResultItem | null;
  blockers: RouteBlockerCluster[];
  unlockLevers: RouteUnlockLever[];
  readiness: ReadinessItem[];
}

/** Normalizes a provider-specific message into a clean corridor-wide blocker label. */
function normalizeBlockerMessage(message: string, providerName: string): string {
  const escaped = providerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = message
    .replace(new RegExp(`^${escaped}\\s+`, "i"), "")
    .replace(/\.$/, "")
    .trim();
  if (!stripped) return message.trim();
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

/**
 * Synthesizes "Why this route" intelligence for companies from verified catalog results:
 * what works right now, what blocks incompatible rails, what changes would unlock more rails,
 * and concrete company readiness checks. Never fabricates rails, fees, or scores.
 */
export function analyzeWhyThisRoute({
  results,
  counts,
  providersChecked,
  countryContext,
  discoveryCount = 0,
}: {
  results: CorridorResultItem[];
  counts: Record<Verdict, number>;
  providersChecked: number;
  countryContext: RouteCountryContext | null;
  discoveryCount?: number;
}): RouteWhyAnalysis {
  const workingRails = results.filter((r) => r.eligibility === "supported");
  const conditionalRails = results.filter((r) => r.eligibility === "additional_requirements");
  const actionableRails = [...workingRails, ...conditionalRails];
  const blockedRails = results.filter((r) => r.eligibility === "unavailable");
  const insufficientRails = results.filter((r) => r.eligibility === "unknown");

  const primaryRail = workingRails[0] ?? conditionalRails[0] ?? null;

  const supportedCount = counts.supported ?? workingRails.length;
  const conditionalCount = counts.additional_requirements ?? conditionalRails.length;
  const blockedCount = counts.unavailable ?? blockedRails.length;
  const unknownCount = counts.unknown ?? insufficientRails.length;

  let verdictTone: RouteVerdictTone;
  let verdictLabel: string;
  let verdictSummary: string;

  if (supportedCount > 0) {
    verdictTone = "feasible";
    verdictLabel =
      supportedCount === 1
        ? "Viable route · 1 verified rail"
        : `Viable route · ${supportedCount} verified rails`;
    verdictSummary = primaryRail
      ? `${primaryRail.provider.name} leads with a ${primaryRail.score}/100 route fit score${conditionalCount > 0 ? `, plus ${conditionalCount} conditional option${conditionalCount === 1 ? "" : "s"}` : ""}.`
      : `${supportedCount} catalog providers publish support for this company corridor.`;
  } else if (conditionalCount > 0) {
    verdictTone = "conditional";
    verdictLabel = `Conditional · ${conditionalCount} rail${conditionalCount === 1 ? "" : "s"} need checks`;
    verdictSummary = primaryRail
      ? `${primaryRail.provider.name} can serve this corridor once onboarding or entity requirements are satisfied.`
      : `${conditionalCount} providers support this corridor with extra onboarding or licensing steps.`;
  } else if (blockedCount > 0) {
    verdictTone = "blocked";
    verdictLabel = "Blocked across verified rails";
    verdictSummary = discoveryCount > 0
      ? `0 of ${providersChecked} verified catalog providers support every constraint, but ${discoveryCount} fresh market leads were surfaced.`
      : `None of the ${providersChecked} evaluated rails publish full support for this exact combination of entity, asset, and destination.`;
  } else {
    verdictTone = "sparse";
    verdictLabel = "Insufficient route evidence";
    verdictSummary =
      providersChecked === 0
        ? "No catalog providers are indexed on this environment yet."
        : `Evaluated ${providersChecked} providers — add a destination or payout currency to narrow verified compatibility.`;
  }

  // Feasibility index: weighted share of evaluated rails with known verdicts, anchored by primary rail score when viable.
  const knownTotal = supportedCount + conditionalCount + blockedCount;
  const rawCoverageScore =
    knownTotal > 0 ? Math.round(((supportedCount + conditionalCount * 0.6) / knownTotal) * 100) : 0;
  const feasibilityPct = primaryRail
    ? Math.max(primaryRail.score, rawCoverageScore)
    : Math.min(35, rawCoverageScore);

  // Group blockers across unavailable providers by reason code + normalized message
  const blockerMap = new Map<
    string,
    {
      code: string;
      headline: string;
      providers: Array<{ slug: string; name: string }>;
      wouldChange: Set<string>;
    }
  >();

  const unlockMap = new Map<
    string,
    {
      action: string;
      providers: Map<string, { slug: string; name: string }>;
    }
  >();

  for (const item of blockedRails) {
    const primaryReason = item.reasons[0];
    const code = primaryReason?.code ?? "UNSUPPORTED_CORRIDOR";
    const headline = primaryReason?.message
      ? normalizeBlockerMessage(primaryReason.message, item.provider.name)
      : "Does not publish support for this corridor";
    const key = `${code}::${headline.toLowerCase()}`;

    const entry = blockerMap.get(key) ?? {
      code,
      headline,
      providers: [],
      wouldChange: new Set<string>(),
    };
    if (!entry.providers.some((p) => p.slug === item.provider.slug)) {
      entry.providers.push({ slug: item.provider.slug, name: item.provider.name });
    }
    for (const reason of item.reasons) {
      for (const change of reason.wouldChange ?? []) {
        const clean = change.trim();
        if (!clean) continue;
        entry.wouldChange.add(clean);
        const uKey = clean.toLowerCase();
        const lever = unlockMap.get(uKey) ?? { action: clean, providers: new Map() };
        lever.providers.set(item.provider.slug, { slug: item.provider.slug, name: item.provider.name });
        unlockMap.set(uKey, lever);
      }
    }
    blockerMap.set(key, entry);
  }

  const blockers: RouteBlockerCluster[] = [...blockerMap.entries()]
    .map(([key, value]) => ({
      key,
      code: value.code,
      headline: value.headline,
      count: value.providers.length,
      providers: value.providers,
      wouldChange: [...value.wouldChange].slice(0, 2),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const unlockLevers: RouteUnlockLever[] = [...unlockMap.values()]
    .map((entry) => ({
      action: entry.action,
      affectedCount: entry.providers.size,
      sampleProviders: [...entry.providers.values()].slice(0, 4),
    }))
    .sort((a, b) => b.affectedCount - a.affectedCount)
    .slice(0, 4);

  // Dynamic company readiness checklist
  const readiness: ReadinessItem[] = [];
  if (supportedCount > 0 && primaryRail) {
    readiness.push({
      id: "rail",
      status: "pass",
      title: `${primaryRail.provider.name} matches this corridor`,
      detail:
        primaryRail.routeConfirmation === "confirmed"
          ? `Full route confirmed across ${primaryRail.confirmedDimensions.length} verified dimensions.`
          : `${primaryRail.confirmedDimensions.length} dimensions verified · score ${primaryRail.score}/100.`,
    });
  } else if (conditionalCount > 0 && primaryRail) {
    readiness.push({
      id: "rail",
      status: "warn",
      title: `${conditionalCount} conditional rail${conditionalCount === 1 ? "" : "s"} available`,
      detail: `${primaryRail.provider.name} requires ${primaryRail.outstandingRequirements.length || 1} onboarding check(s) before live volume.`,
    });
  } else {
    readiness.push({
      id: "rail",
      status: "fail",
      title: "No direct verified rail in catalog",
      detail:
        unlockLevers[0]
          ? `Top lever: ${unlockLevers[0].action}`
          : "Try relaxing asset or payout currency constraints to unlock compatible rails.",
    });
  }

  if (countryContext?.instantPaymentSystem) {
    readiness.push({
      id: "instant-rail",
      status: "pass",
      title: `Local instant rail: ${countryContext.instantPaymentSystem}`,
      detail:
        countryContext.localPaymentRails.length > 0
          ? `Domestic rails include ${countryContext.localPaymentRails.slice(0, 3).join(", ")}.`
          : `Destination supports fast domestic settlement.`,
    });
  }

  if (countryContext?.stablecoinStatus || countryContext?.cryptoStatus) {
    const policy = countryContext.stablecoinStatus ?? countryContext.cryptoStatus ?? "";
    const restricted = /ban|prohibit|restrict|illegal|not permitted/i.test(policy);
    readiness.push({
      id: "crypto-policy",
      status: restricted ? "warn" : "info",
      title: countryContext.stablecoinStatus ? "Destination stablecoin stance" : "Destination crypto stance",
      detail: policy,
    });
  }

  const complianceCount =
    (countryContext?.kybRequirements.length ?? 0) +
    (countryContext?.amlRequirements.length ?? 0) +
    (countryContext?.crossBorderRestrictions.length ?? 0);
  if (complianceCount > 0) {
    readiness.push({
      id: "compliance",
      status: "info",
      title: `${complianceCount} KYB & cross-border rules documented`,
      detail:
        countryContext?.crossBorderRestrictions[0] ??
        countryContext?.kybRequirements[0] ??
        "Review destination onboarding documentation before integration.",
    });
  } else if (unknownCount > 0) {
    readiness.push({
      id: "coverage",
      status: "info",
      title: `${unknownCount} providers lack public route proof`,
      detail: "Watch this route to get alerted when Railor indexes new first-party documentation.",
    });
  }

  return {
    verdictTone,
    verdictLabel,
    verdictSummary,
    feasibilityPct,
    workingRails,
    conditionalRails,
    actionableRails,
    blockedRails,
    insufficientRails,
    primaryRail,
    blockers,
    unlockLevers,
    readiness,
  };
}

export function formatDimensionLabel(dim: string): string {
  return dim
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
