import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveBlockSkeleton, UsdInrFeeTable } from "../../../components/marketing/seo/live-blocks";
import { SeoLanding } from "../../../components/marketing/seo/seo-landing";
import { seoPage } from "../../../lib/seo-pages";
import { pageMetadata } from "../../../lib/seo";

const page = seoPage("usd-to-inr-fees");

export const metadata: Metadata = pageMetadata({ title: page.title, description: page.description, path: page.path });

export default function Page() {
  return (
    <SeoLanding
      page={page}
      after={<Suspense fallback={<LiveBlockSkeleton label="Loading provider fees" />}><UsdInrFeeTable /></Suspense>}
    />
  );
}
