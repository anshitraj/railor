import { CountryCode, CustomerType, ProductType } from "@railor/types";
import { z } from "zod";

const slug = z.string().min(1).max(100).regex(/^[a-z0-9][a-z0-9._-]*$/);
const optionalCountry = z.preprocess(
  value => (value === "" || value === null ? undefined : value),
  CountryCode.optional(),
);

export const RouteComparisonRequest = z.object({
  providers: z.tuple([slug, slug]).refine(([left, right]) => left !== right),
  from: optionalCountry,
  to: optionalCountry,
  customerType: CustomerType,
  product: ProductType.optional(),
}).refine(
  data => (!data.from && !data.to) || (Boolean(data.from) && Boolean(data.to)),
  { message: "Choose both countries to filter by route, or leave both empty to compare providers directly." },
);
export type RouteComparisonRequest = z.infer<typeof RouteComparisonRequest>;

export const NEEDS_CONFIRMATION = "Needs confirmation";

export interface ComparisonSource {
  url: string;
  title: string;
  verifiedAt: string | null;
}

export interface ComparisonFact {
  label: string;
  value: string;
  detail?: string;
  source?: ComparisonSource;
}

export interface ComparisonKycSummary {
  scope: string;
  documents: string[];
  documentsNote?: string;
  documentsUrl: string;
  approvalLabel: string | null;
}

export interface ComparisonCandidate {
  slug: string;
  name: string;
  category: string;
  description?: string | null;
  website: string | null;
  product?: string | null;
  verdict: "supported" | "additional_requirements" | "unavailable" | "unknown" | "overview";
  reason: string;
  advantages: string[];
  considerations: string[];
  facts: ComparisonFact[];
  sources: ComparisonSource[];
  kyc?: ComparisonKycSummary;
  webCheck?: {
    verdict: "supported" | "contradicted" | "unclear";
    quote: string;
    source: ComparisonSource;
  };
}

export interface RouteComparison {
  mode: "route" | "general";
  request: RouteComparisonRequest;
  origin: string | null;
  destination: string | null;
  productLabel: string | null;
  pendingWebChecks?: boolean;
  candidates: ComparisonCandidate[];
  checkedAt: string;
}
