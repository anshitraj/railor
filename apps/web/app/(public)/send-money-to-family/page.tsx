import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveRanking, RankingSkeleton, rankAmount } from "../../../components/marketing/guides/live-ranking";
import { SeoLanding } from "../../../components/marketing/seo/seo-landing";
import { getSession } from "../../../lib/auth";
import { seoPage } from "../../../lib/seo-pages";
import { pageMetadata } from "../../../lib/seo";

const page = seoPage("send-money-to-family");

// The canonical never carries ?amount=, so the amount buttons below don't create duplicate pages.
export const metadata: Metadata = pageMetadata({ title: page.title, description: page.description, path: page.path });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [session, query] = await Promise.all([getSession(), searchParams]);
  const amount = rankAmount(query.amount ?? "500");
  return (
    <SeoLanding
      page={page}
      live={
        <Suspense key={amount} fallback={<RankingSkeleton />}>
          <LiveRanking amount={amount} signedIn={Boolean(session)} to="MXN" destinationCountry="MX" destinationName="Mexico" />
        </Suspense>
      }
    />
  );
}
