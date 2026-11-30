import type { Metadata } from "next";
import { SeoLanding } from "../../../components/marketing/seo/seo-landing";
import { pageMetadata } from "../../../lib/seo";
import { seoPage } from "../../../lib/seo-pages";

const page = seoPage("stablecoin-cash-out");

export const metadata: Metadata = pageMetadata({ title: page.title, description: page.description, path: page.path });

export default function StablecoinCashOutPage() {
  return <SeoLanding page={page} />;
}
