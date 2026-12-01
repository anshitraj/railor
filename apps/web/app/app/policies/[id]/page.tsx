import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, History, Info } from "lucide-react";
import { getPolicy, listPolicyVersions, loadProviderInputs } from "@railor/core";
import { requireSession } from "../../../../lib/auth";
import { countPendingReviews } from "../../../../lib/company-rules";
import { ControlButton } from "../../../../components/app/control-forms";
import { ruleSentences } from "../../../../components/app/policy-setup";
import { ProductHeader } from "../../../../components/app/product-ui";
import { Disclosure } from "../../../../components/app/rules/disclosure";
import { LocalTime } from "../../../../components/app/rules/local-time";
import { RulesBuilder } from "../../../../components/app/rules/rules-builder";
import { RulesNav } from "../../../../components/app/rules/rules-nav";
import styles from "../../../../components/app/rules/rules.module.css";
import { getIntentOptions } from "../../../../lib/reference";
import { COMING_SOON } from "../../../../lib/coming-soon";
import { ComingSoon } from "../../../../components/app/coming-soon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Company rules" };

const VERSION_STATE: Record<string, string> = { active: "On", draft: "Draft", superseded: "Replaced", disabled: "Off" };

async function PolicyPageLive({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const session = await requireSession();
  if (!session.organization) return null;
  const org = session.organization.id;
  const policy = await getPolicy(org, id); if (!policy) notFound();
  const [versions, pending, providerInputs, options] = await Promise.all([listPolicyVersions(org, id), countPendingReviews(org), loadProviderInputs(), getIntentOptions()]);
  const providers = providerInputs.filter((p) => !p.isDemo).map((p) => ({ slug: p.slug, name: p.name }));
  const nameOf = (slug: string) => providers.find((p) => p.slug === slug)?.name ?? slug;
  const active = versions.find((v) => v.id === policy.activeVersionId);
  // A draft saved after the rules that are on is the work in progress, so editing continues from it.
  const draft = versions[0]?.status === "draft" ? versions[0] : undefined;
  const canEdit = ["owner", "admin"].includes(session.role ?? "");
  return (
    <div className="product-page space-y-8">
      <div>
        <RulesNav pending={pending} />
        <Link href="/app/policies" className={styles.back}><ArrowLeft size={15} aria-hidden />All rules</Link>
        <div className="mt-4">
          <ProductHeader eyebrow="Company rules" title={policy.name}
            description={active ? `Version ${active.versionNumber} is on. Railor checks payments against it.` : "These rules are saved but not turned on, so nothing is checked against them yet."}
            action={<span className={styles.state} data-on={Boolean(active)}>{active ? "On" : "Not on yet"}</span>} />
        </div>
      </div>
      {draft ? (
        <div className={`${styles.notice} ${styles.reveal}`}>
          <p><Info size={17} aria-hidden />{active ? `Version ${draft.versionNumber} is a saved draft. Version ${active.versionNumber} stays on until you turn the draft on.` : `Version ${draft.versionNumber} is a saved draft. Turn it on to start checking payments against it.`}</p>
          {canEdit ? <ControlButton command={{ action: "activate_policy", policyId: id, versionId: draft.id }}>Turn on version {draft.versionNumber}</ControlButton> : null}
        </div>
      ) : null}
      <section aria-labelledby="edit-rules" className="space-y-4">
        <div className={styles.sectionHead}><h2 id="edit-rules">{canEdit ? "Edit rules" : "Rules"}</h2><p>Every save is kept as a new version.</p></div>
        <RulesBuilder policyId={id} canEdit={canEdit} providers={providers} options={options} entityCountry={session.organization.entityCountry ?? undefined} initialRules={(draft ?? active ?? versions[0])?.rules ?? {}} />
      </section>
      <Disclosure label={<><History size={16} aria-hidden />Version history · {versions.length}</>}>
        <div className={styles.table}>
          {versions.map((version) => {
            const sentences = ruleSentences(version.rules, nameOf);
            return (
              <article key={version.id} className={styles.version}>
                <div className={styles.versionHead}>
                  <div className="flex flex-wrap items-center gap-2.5"><strong>Version {version.versionNumber}</strong><span className={styles.state} data-on={version.status === "active"}>{VERSION_STATE[version.status] ?? version.status}</span></div>
                  <span className={styles.when}>Saved <LocalTime iso={version.createdAt.toISOString()} /></span>
                </div>
                {sentences.length
                  ? <ul className={styles.sentences}>{sentences.map((sentence) => <li key={sentence}><Check size={15} strokeWidth={2.6} aria-hidden />{sentence}</li>)}</ul>
                  : <p className={styles.none}>No rules were switched on in this version.</p>}
                <details className={styles.raw}><summary>Show as JSON</summary><pre>{JSON.stringify(version.rules, null, 2)}</pre></details>
                {canEdit && version.status === "draft" ? <ControlButton command={{ action: "activate_policy", policyId: id, versionId: version.id }}>Turn on this version</ControlButton> : null}
                {canEdit && version.status === "superseded" ? <ControlButton variant="secondary" command={{ action: "version_policy", policyId: id, rules: version.rules, activate: true }}>Turn this version back on</ControlButton> : null}
              </article>
            );
          })}
        </div>
      </Disclosure>
    </div>
  );
}

/** Closed for now: see lib/coming-soon.ts. */
export default async function PolicyPage(props: { params: Promise<{ id: string }> }) {
  if (COMING_SOON.rules) { await requireSession(); return <ComingSoon feature="rules" />; }
  return <PolicyPageLive {...props} />;
}
