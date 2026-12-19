import Link from "next/link";
import { redirect } from "next/navigation";
import { interpretRules } from "@railor/core";
import { ReferralSource } from "@railor/types";
import { getSession, loginPathFor } from "../../lib/auth";
import { getReferenceOptions } from "../../lib/reference";
import { createOrganizationForUser } from "../../lib/org";
import { billingRegion } from "../../lib/billing/region";
import { OnboardingFlow } from "../../components/onboarding/onboarding-flow";
import { RailorBrand } from "../../components/brand";
import { getBusinessProgress } from "../../lib/business-activation";
import { listUserWorkspaces } from "../../lib/invites";
import { suggestedProfileName } from "../../lib/workspace-name";
import { workspaceSlots } from "../../lib/workspace-profile";
import { onboardingFinishPath } from "../../lib/security";

export const dynamic = "force-dynamic";
export const metadata = { title: "Welcome" };

/** ccTLD → country. A defensible guess, always shown as "Detected" and editable. */
const TLD_COUNTRY: Record<string, string> = {
  in: "IN",
  ae: "AE",
  sg: "SG",
  uk: "GB",
  de: "DE",
  fr: "FR",
  nl: "NL",
  ng: "NG",
  br: "BR",
  mx: "MX",
  ke: "KE",
  za: "ZA",
  ph: "PH",
  id: "ID",
  ca: "CA",
  au: "AU",
  hk: "HK",
  ch: "CH",
  sa: "SA",
  tr: "TR",
};

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  const params = await searchParams;
  const startBusiness = params.setup === "business" || (params.next === "/app/business" && session?.organization?.businessStatus !== "approved");
  if (!session) redirect(loginPathFor(startBusiness ? "/welcome?setup=business" : "/welcome"));
  if (!startBusiness && session.organization?.businessStatus === "approved") redirect("/app/business");
  if (!session.organization) {
    // Signed in without a workspace (left their last one, or declined an invite): make one
    // rather than bouncing between /login and /welcome.
    await createOrganizationForUser(session.user.id, session.user.email);
    const qs = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    redirect(`/welcome${qs.size ? `?${qs}` : ""}`);
  }

  const { business } = workspaceSlots(await listUserWorkspaces(session.user.id));
  const hasBusiness = !!business && (business.businessStatus !== null || business.role !== "owner");
  if (startBusiness && hasBusiness) redirect("/app/business");
  const verification = hasBusiness ? null : await getBusinessProgress(session.user.id);

  const query = typeof params.q === "string" ? params.q : undefined;
  const returnTo = onboardingFinishPath(params.next);
  const reference = await getReferenceOptions();

  // Anything the visitor typed before signing up becomes the starting point.
  const interpretation = query ? interpretRules(query) : null;
  const domain = session.organization.emailDomain ?? "";
  const tld = domain.split(".").pop() ?? "";
  const detectedCountry = interpretation?.query.entityCountry ?? TLD_COUNTRY[tld];

  const org = session.organization;
  const confirmName = session.role === "owner" && !org.onboardingCompletedAt && org.onboardingStep === 0 &&
    !business && !verification;

  return (
    <main id="main" className="min-h-dvh">
      <header className="mx-auto flex w-[min(1080px,calc(100%-2rem))] flex-wrap items-center gap-3 py-6">
        <Link href="/" className="flex items-center gap-2">
          <RailorBrand />
        </Link>
        <span className="flex-1" />
        <Link href={startBusiness ? "/app/prices" : returnTo} className="rounded-full px-3 py-2 text-[14px] font-semibold text-[var(--color-ink-soft)] hover:bg-[var(--color-sand)]">
          Do this later
        </Link>
      </header>

      <div className="mx-auto w-[min(1080px,calc(100%-2rem))] pb-10">
        <OnboardingFlow
          region={await billingRegion()}
          countries={reference.countries}
          currencies={reference.currencies}
          seed={{
            startBusiness,
            workspaceId: org.id,
            userEmail: session.user.email,
            suggestedName: confirmName ? suggestedProfileName(session.user) : undefined,
            isAdmin: session.user.isAdmin,
            businessStatus: org.businessStatus ?? null,
            companyName: org.name,
            companyDomain: org.companyDomain ?? undefined,
            teamSize: org.teamSize ?? undefined,
            hasBusiness,
            verification,
            legacyBusiness: !hasBusiness ? business?.name : undefined,
            initialStep: org.onboardingCompletedAt ? 0 : org.onboardingStep,
            assumptions: org.assumptions ?? [],
            building: org.building ?? undefined,
            entityCountry: org.entityCountry ?? interpretation?.query.entityCountry,
            detectedCountry,
            targetCountries:
              org.targetCountries?.length
                ? org.targetCountries
                : interpretation?.query.destinationCountry
                  ? [interpretation.query.destinationCountry]
                  : [],
            settlementCurrencies:
              org.settlementCurrencies?.length
                ? org.settlementCurrencies
                : interpretation?.query.destinationCurrency
                  ? [interpretation.query.destinationCurrency]
                  : [],
            interests: org.interests ?? [],
            collectReferral: !org.onboardingCompletedAt,
            referralSource: ReferralSource.safeParse(org.referralSource).data,
            fromQuery: query,
            returnTo,
          }}
        />
      </div>
    </main>
  );
}
