import { Suspense } from "react";
import { remittanceCostBenchmarks, remittanceProviderCatalog } from "@railor/core";
import { ensureMigrated } from "@railor/database";
import { MarketingNav } from "../components/marketing/nav";
import { MarketingFooter } from "../components/marketing/footer";
import { HomeHero } from "../components/marketing/home/hero";
import { ProviderMarquee } from "../components/marketing/home/provider-marquee";
import { HowItWorks } from "../components/marketing/home/how-it-works";
import { RouteMapSection } from "../components/marketing/home/route-map";
import { AudiencesSection, DevelopersSection, FaqSection, FinalCta } from "../components/marketing/home/sections";
import { WhyRailor } from "../components/marketing/home/why-railor";
import { OnePlaceSection } from "../components/marketing/home/one-place";
import { HowRailorCompares } from "../components/marketing/home/compare-table";
import { MetabolicVsAiSection } from "../components/marketing/home/metabolic-vs-ai";
import { MathsSection } from "../components/marketing/home/maths-section";
import { CollageSection } from "../components/marketing/home/collage";
import { HomeScrollMotion } from "../components/marketing/home/scroll-motion";
import { SmoothScroll } from "../components/marketing/motion/smooth-scroll";
import { MobileCompareBar } from "../components/marketing/home/mobile-compare-bar";
import homeStyles from "../components/marketing/home/home.module.css";
import { BusinessTeaser } from "../components/marketing/home/business-teaser";
import { TestimonialsSection } from "../components/marketing/home/testimonials";
import { siteStats } from "../lib/site-stats";
import { SignupCreditBar } from "../components/marketing/home/signup-credit-bar";
import { GuidesSection } from "../components/marketing/guides/home-guides";
import { loadGuideDestinations } from "../lib/guides/load";
import { QuickQuote, QuickQuoteSkeleton } from "../components/price/quick-quote";
import { detectRequestCountry } from "../lib/ip-country";
import { loadPricePage } from "../lib/pricing";
import { getSession } from "../lib/auth";
import { JsonLd } from "../components/seo/json-ld";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, pageMetadata } from "../lib/seo";
import { organizationJsonLd, webApplicationJsonLd, websiteJsonLd } from "../lib/seo-schema";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({ title: `${SITE_NAME} | ${SITE_TAGLINE}`, absoluteTitle: true, description: SITE_DESCRIPTION, path: "/" });

const PROFILES = new Set(["personal", "freelancer", "business"]);

/** The calculator streams in on its own, so the page never waits on a provider's quote. */
async function HeroQuote({ params }: { params: Record<string, string | undefined> }) {
  const profile = PROFILES.has(params.profile ?? "") ? (params.profile as "personal" | "freelancer" | "business") : "personal";
  const detectedCountry = await detectRequestCountry();
  const page = await loadPricePage({ from: params.from, to: params.to, amount: params.amount ?? "1000" }, null, detectedCountry, profile);
  // The hero calculator never reads market coverage or the historical survey, which together were about
  // half a megabyte of the page. They load on /prices, where they are used.
  const { marketCoverage: _coverage, historicalPricing: _history, ...result } = page.result ?? {};
  return (
    <QuickQuote
      variant="hero"
      compareBase="/app/prices"
      currencies={page.currencies}
      initial={{ from: page.initial.from, to: page.initial.to, amount: page.initial.amount, context: page.initial.context }}
      initialResult={page.result ? (result as typeof page.result) : null}
      initialError={page.error}
    />
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await ensureMigrated();
  const [params, session, destinations, stats] = await Promise.all([searchParams, getSession(), loadGuideDestinations(), siteStats()]);
  const trackedProviders = remittanceProviderCatalog().length;

  return (
    <>
      <JsonLd data={[organizationJsonLd(), websiteJsonLd(), webApplicationJsonLd()]} />
      <SignupCreditBar signedIn={Boolean(session)} />
      <MarketingNav overHero belowBar signedIn={Boolean(session)} guideCountries={destinations.popular} />
      <main id="main" className={homeStyles.motionPage} data-curtain>
        <SmoothScroll />
        <HomeScrollMotion />
        <HomeHero
          stats={stats}
          providerCount={trackedProviders}
          calculator={
            <Suspense fallback={<QuickQuoteSkeleton />}>
              <HeroQuote params={params} />
            </Suspense>
          }
        />
        <div className={homeStyles.container} style={{ paddingTop: 12 }}>
          <ProviderMarquee />
        </div>
        <CollageSection />
        <HowItWorks />
        <OnePlaceSection />
        <HowRailorCompares />
        <MetabolicVsAiSection signedIn={Boolean(session)} />
        <WhyRailor signedIn={Boolean(session)} />
        <MathsSection benchmarks={remittanceCostBenchmarks()} />
        <RouteMapSection />
        <BusinessTeaser />
        <AudiencesSection />
        <TestimonialsSection />
        <DevelopersSection />
        <FaqSection />
        <GuidesSection />
        <FinalCta />
        <MobileCompareBar providerCount={trackedProviders} />
      </main>
      <MarketingFooter />
    </>
  );
}
