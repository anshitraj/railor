import { Suspense } from "react";
import { redirect } from "next/navigation";
import { remittanceCostBenchmarks, remittanceProviderCatalog } from "@railor/core";
import { ensureMigrated } from "@railor/database";
import { onQuota } from "../lib/public-availability";
import { ServiceNotice } from "../components/service-notice";
import { MarketingNav } from "../components/marketing/nav";
import { MarketingFooter } from "../components/marketing/footer";
import { HomeHero } from "../components/marketing/home/hero";
import { ProviderMarquee } from "../components/marketing/home/provider-marquee";
import { HowItWorks } from "../components/marketing/home/how-it-works";
import { RouteMapSection } from "../components/marketing/home/route-map";
import { DevelopersSection, FaqSection, FinalCta } from "../components/marketing/home/sections";
import { WhyRailor } from "../components/marketing/home/why-railor";
import { OnePlaceSection } from "../components/marketing/home/one-place";
import { HowRailorCompares } from "../components/marketing/home/compare-table";
import { MetabolicVsAiSection } from "../components/marketing/home/metabolic-vs-ai";
import { MathsSection } from "../components/marketing/home/maths-section";
import { CollageSection } from "../components/marketing/home/collage";
import { HomeScrollMotion } from "../components/marketing/home/scroll-motion";
import { MobileCompareBar } from "../components/marketing/home/mobile-compare-bar";
import homeStyles from "../components/marketing/home/home.module.css";
import { TestimonialsSection } from "../components/marketing/home/testimonials";
import { SignupCreditBar } from "../components/marketing/home/signup-credit-bar";
import { GuidesSection } from "../components/marketing/guides/home-guides";
import { loadGuideDestinations } from "../lib/guides/load";
import { QuickQuote } from "../components/price/quick-quote";
import { detectRequestCountry } from "../lib/ip-country";
import { loadPricePage } from "../lib/pricing";
import { workspacePricesPath, type PriceSearchParams } from "../lib/workspace-prices-path";
import { getSession } from "../lib/auth";
import { JsonLd } from "../components/seo/json-ld";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, pageMetadata } from "../lib/seo";
import { organizationJsonLd, webApplicationJsonLd, websiteJsonLd } from "../lib/seo-schema";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({ markdown: true, title: `${SITE_NAME} | ${SITE_TAGLINE}`, absoluteTitle: true, description: SITE_DESCRIPTION, path: "/" });

const PROFILES = new Set(["personal", "freelancer", "business"]);

/** Keep the first public payout in the visible document, including for readers without JS. */
async function HeroQuote({ profile, signedIn, availability }: { availability: Promise<boolean>; profile: string | string[] | undefined; signedIn: boolean }) {
  const [ready, detectedCountry] = await Promise.all([availability, detectRequestCountry()]);
  if (!ready) return <ServiceNotice prices />;
  const customer = typeof profile === "string" && PROFILES.has(profile) ? (profile as "personal" | "freelancer" | "business") : "personal";
  const page = await loadPricePage({ amount: "1000" }, null, detectedCountry, customer, { compact: true });
  return (
    <QuickQuote
      variant="hero"
      compareBase={signedIn ? "/app/prices" : "/prices"}
      currencies={page.currencies}
      initial={{ from: page.initial.from, to: page.initial.to, amount: page.initial.amount, context: page.initial.context }}
      entityCountry={detectedCountry}
      initialQuote={{ result: page.result, error: page.error, renderedAt: Date.now() }}
    />
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<PriceSearchParams> }) {
  const params = await searchParams;
  // Let the full comparison parse the exact transfer once, including send vs receive.
  if (params.from || params.to || params.amount || params.provider || params.mode === "gateways" || params.mode === "stablecoin") {
    redirect(workspacePricesPath(params, "/prices"));
  }
  const availability = ensureMigrated().then(() => true, onQuota(false));
  const countries = availability.then(async ready => ready ? (await loadGuideDestinations()).popular : []);
  const session = await getSession().catch(onQuota(null));
  const trackedProviders = remittanceProviderCatalog().length;

  return (
    <>
      <link rel="preload" href="/fonts/bricolage-grotesque-latin-wght.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <link rel="preload" href="/video/hero-film-m.jpg" as="image" media="(max-width: 719px)" fetchPriority="high" />
      <link rel="preload" href="/video/hero-film.jpg" as="image" media="(width > 719px)" fetchPriority="high" />
      <JsonLd data={[organizationJsonLd(), websiteJsonLd(), webApplicationJsonLd()]} />
      <SignupCreditBar signedIn={Boolean(session)} />
      <MarketingNav overHero belowBar signedIn={Boolean(session)} guideCountries={countries} />
      <main id="main" className={homeStyles.motionPage} data-curtain>
        <HomeHero
          providerCount={trackedProviders}
          calculator={<HeroQuote profile={params.profile} signedIn={Boolean(session)} availability={availability} />}
        />
        <div className={homeStyles.container} style={{ paddingTop: 12 }}>
          <ProviderMarquee />
          <p className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 py-4 text-sm">
            <span>Check $1,000 from the US</span>
            <a className="underline underline-offset-4" href="/prices/usd-to-inr-personal">Send to family in India</a>
            <a className="underline underline-offset-4" href="/prices/usd-to-eur-business">Pay a business in Germany</a>
            <a className="underline underline-offset-4" href="/prices/usd-to-inr-business">Pay a business in India</a>
          </p>
        </div>
        <Suspense fallback={null}>
          <HomeSections availability={availability} signedIn={Boolean(session)} providerCount={trackedProviders} />
        </Suspense>
      </main>
      <MarketingFooter phoneAssistants={false} />
    </>
  );
}

// Mount the scroll observers with their targets, including the database-backed
// product rail. The film and provider marquee have independent playback.
async function HomeSections({ availability, signedIn, providerCount }: {
  availability: Promise<boolean>; signedIn: boolean; providerCount: number;
}) {
  const available = await availability;
  return <>
    <HomeScrollMotion />
    <CollageSection />
    <HowItWorks />
    {available && <OnePlaceSection />}
    <HowRailorCompares />
    <MetabolicVsAiSection signedIn={signedIn} />
    <WhyRailor signedIn={signedIn} />
    <MathsSection benchmarks={remittanceCostBenchmarks()} />
    <RouteMapSection />
    <TestimonialsSection />
    <DevelopersSection />
    <FaqSection />
    <GuidesSection />
    <FinalCta />
    {available && <MobileCompareBar providerCount={providerCount} />}
  </>;
}
