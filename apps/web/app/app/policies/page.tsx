import Link from "next/link";
import { ArrowRight, Check, Plus } from "lucide-react";
import { loadProviderInputs } from "@railor/core";
import { requireSession } from "../../../lib/auth";
import { countPendingReviews, loadRuleSets } from "../../../lib/company-rules";
import { businessReviewContactEmail } from "../../../lib/business-verification";
import { CompanyGate } from "../../../components/app/company-gate";
import { hasCompanyAccess } from "../../../lib/workspace-profile";
import { ruleSentences } from "../../../components/app/policy-setup";
import { ProductHeader } from "../../../components/app/product-ui";
import { Disclosure } from "../../../components/app/rules/disclosure";
import { RulesBuilder } from "../../../components/app/rules/rules-builder";
import { RulesExplainer } from "../../../components/app/rules/rules-explainer";
import { RulesFaq } from "../../../components/app/rules/rules-faq";
import { RulesNav } from "../../../components/app/rules/rules-nav";
import styles from "../../../components/app/rules/rules.module.css";
import { getIntentOptions } from "../../../lib/reference";
import { isFeatureClosed } from "../../../lib/coming-soon";
import { ComingSoon } from "../../../components/app/coming-soon";

export const metadata = { title: "Company rules" };

export const dynamic = "force-dynamic";

const STARTING_RULES = { requireExactRouteEvidence: true, requireConfirmedEntityEligibility: true, denyDuringActiveIncident: true, maximumEvidenceAgeHours: 168 };
const SHOWN = 4;

async function PoliciesPageLive() {
  const session = await requireSession();
  if (!session.organization) return null;
  if (!hasCompanyAccess(session.organization, session.user.isAdmin)) return <div className="product-page"><CompanyGate feature="Company rules" next="/app/policies" contactEmail={businessReviewContactEmail()} /></div>;
  const org = session.organization.id;
  const [sets, pending, providerInputs, options] = await Promise.all([loadRuleSets(org), countPendingReviews(org), loadProviderInputs(), getIntentOptions()]);
  const providers = providerInputs.filter((p) => !p.isDemo).map((p) => ({ slug: p.slug, name: p.name }));
  const nameOf = (slug: string) => providers.find((p) => p.slug === slug)?.name ?? slug;
  const canEdit = ["owner", "admin"].includes(session.role ?? "");
  const builder = <RulesBuilder canEdit={canEdit} providers={providers} options={options} entityCountry={session.organization.entityCountry ?? undefined} initialRules={STARTING_RULES} />;
  return (
    <div className="product-page space-y-9">
      <div>
        <RulesNav pending={pending} />
        <ProductHeader eyebrow="Company" title="Company rules" description="Decide which payments go through on their own and which ones wait for a second person. Railor checks every payment against these rules." />
      </div>
      {sets.length ? (
        <section aria-labelledby="your-rules" className="space-y-4">
          <div className={styles.sectionHead}><h2 id="your-rules">Your rules</h2><span>{sets.filter((set) => set.on).length} of {sets.length} on</span></div>
          <div className={styles.sets}>
            {sets.map((set, i) => {
              const sentences = ruleSentences(set.rules, nameOf);
              return (
                <Link key={set.id} href={`/app/policies/${set.id}`} className={`${styles.set} ${styles.reveal}`} style={{ "--i": i } as React.CSSProperties}>
                  <div className={styles.setHead}><h3>{set.name}</h3><span className={styles.state} data-on={set.on}>{set.on ? "On" : "Not on yet"}</span></div>
                  {sentences.length ? (
                    <ul className={styles.sentences}>
                      {sentences.slice(0, SHOWN).map((sentence) => <li key={sentence}><Check size={15} strokeWidth={2.6} aria-hidden />{sentence}</li>)}
                    </ul>
                  ) : <p className={styles.none}>No rules are switched on in this set.</p>}
                  {sentences.length > SHOWN ? <span className={styles.more}>+ {sentences.length - SHOWN} more</span> : null}
                  <span className={styles.link}>{canEdit ? (set.on ? "Edit rules" : "Review and turn on") : "See rules"}<ArrowRight size={14} aria-hidden /></span>
                </Link>
              );
            })}
          </div>
          {canEdit ? <Disclosure label={<><Plus size={16} aria-hidden />Add another rule set</>}>{builder}</Disclosure> : null}
        </section>
      ) : (
        <>
          <RulesExplainer />
          <section id="create-policy" aria-labelledby="create-rules" className="scroll-mt-24 space-y-4">
            <div className={styles.sectionHead}><h2 id="create-rules">Set up your rules</h2><p>Nothing takes effect until you save.</p></div>
            {builder}
          </section>
        </>
      )}
      <RulesFaq />
    </div>
  );
}

/** Closed for now: see lib/coming-soon.ts. */
export default async function PoliciesPage() {
  const session = await requireSession();
  if (isFeatureClosed("rules", session.user.isAdmin)) return <ComingSoon feature="rules" />;
  return <PoliciesPageLive />;
}
