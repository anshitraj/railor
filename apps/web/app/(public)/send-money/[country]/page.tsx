import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveRanking, RankingSkeleton, rankAmount } from "../../../../components/marketing/guides/live-ranking";
import { SeoLanding } from "../../../../components/marketing/seo/seo-landing";
import { getSession } from "../../../../lib/auth";
import { buildCountrySeoPage, countrySeoBySlug, countrySeoPath } from "../../../../lib/country-seo";
import { pageMetadata } from "../../../../lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ country: string }> }): Promise<Metadata> {
  const { country } = await params;
  const entry = countrySeoBySlug(country);
  if (!entry) return { title: "Country not found" };
  const page = buildCountrySeoPage(entry);
  // Canonical never includes ?amount= so amount switches do not create duplicate URLs.
  return pageMetadata({ title: page.title, description: page.description, path: countrySeoPath(entry.slug) });
}

export default async function CountrySendMoneyPage({
  params,
  searchParams,
}: {
  params: Promise<{ country: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ country }, session, query] = await Promise.all([params, getSession(), searchParams]);
  const entry = countrySeoBySlug(country);
  if (!entry) notFound();
  const page = buildCountrySeoPage(entry);
  const amount = rankAmount(query.amount);

  return (
    <SeoLanding
      page={page}
      live={
        <Suspense key={`${entry.code}-${amount}`} fallback={<RankingSkeleton />}>
          <LiveRanking
            from={entry.from}
            to={entry.currency}
            destinationCountry={entry.code}
            destinationName={entry.name}
            amount={amount}
            signedIn={Boolean(session)}
          />
        </Suspense>
      }
    />
  );
}
