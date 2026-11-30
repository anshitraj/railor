import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveRanking, RankingSkeleton, rankAmount } from "../../../components/marketing/guides/live-ranking";
import { SeoLanding } from "../../../components/marketing/seo/seo-landing";
import { getSession } from "../../../lib/auth";
import { pageMetadata } from "../../../lib/seo";
import { seoPage } from "../../../lib/seo-pages";

const page = seoPage("send-money-abroad");

export const metadata: Metadata = pageMetadata({ title: page.title, description: page.description, path: page.path });

export default async function SendMoneyAbroadPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [session, query] = await Promise.all([getSession(), searchParams]);
  const amount = rankAmount(query.amount);
  return (
    <SeoLanding
      page={page}
      live={
        <Suspense key={amount} fallback={<RankingSkeleton />}>
          <LiveRanking from="USD" to="EUR" destinationCountry="DE" destinationName="Europe (EUR)" amount={amount} signedIn={Boolean(session)} />
        </Suspense>
      }
    />
  );
}
