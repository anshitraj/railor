import type { Metadata } from "next";
import { SeoLanding } from "../../../components/marketing/seo/seo-landing";
import { seoPage } from "../../../lib/seo-pages";
import { pageMetadata } from "../../../lib/seo";

const page = seoPage("first-transfer-offers");

export const metadata: Metadata = pageMetadata({ title: page.title, description: page.description, path: page.path });

export default function Page() {
  return <SeoLanding page={page} />;
}
