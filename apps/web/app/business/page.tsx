import { ensureMigrated } from "@railor/database";
import { MarketingNav } from "../../components/marketing/nav";
import { MarketingFooter } from "../../components/marketing/footer";
import { BusinessHero, BusinessTeams, BusinessTools, MetabolicBusiness, SundayBusiness } from "../../components/marketing/business/business-sections";
import { CompanyRulesSection } from "../../components/marketing/home/company-rules";
import { HomeScrollMotion } from "../../components/marketing/home/scroll-motion";
import { SmoothScroll } from "../../components/marketing/motion/smooth-scroll";
import homeStyles from "../../components/marketing/home/home.module.css";
import { getSession } from "../../lib/auth";
import { loadGuideDestinations } from "../../lib/guides/load";
import { pageMetadata } from "../../lib/seo";

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
  title: "Railor for business",
  absoluteTitle: true,
  description: "How businesses use Railor: compare cross-border prices, price payroll, audit payouts, set company rules, and watch competitors with Sunday.",
  path: "/business",
});

export default async function BusinessPage() {
  await ensureMigrated();
  const [session, destinations] = await Promise.all([getSession(), loadGuideDestinations()]);

  return (
    <>
      <MarketingNav signedIn={Boolean(session)} guideCountries={destinations.popular} />
      <main id="main" className={homeStyles.motionPage}>
        <SmoothScroll />
        <HomeScrollMotion />
        <BusinessHero />
        <BusinessTools />
        <MetabolicBusiness />
        <SundayBusiness />
        <CompanyRulesSection />
        <BusinessTeams />
      </main>
      <MarketingFooter />
    </>
  );
}
