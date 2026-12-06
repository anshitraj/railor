import Link from "next/link";
import { ChevronRight, Download, ListChecks, Search, SearchX } from "lucide-react";
import { DecisionListQuery, listDecisions, listPolicies, loadProviderInputs } from "@railor/core";
import { requireSession } from "../../../lib/auth";
import { countPendingReviews } from "../../../lib/company-rules";
import { CHECK_STATUSES, checkStatus, intentSummary } from "../../../lib/rule-checks";
import { businessReviewContactEmail } from "../../../lib/business-verification";
import { CompanyGate } from "../../../components/app/company-gate";
import { hasCompanyAccess } from "../../../lib/workspace-profile";
import { DecisionForm } from "../../../components/app/control-forms";
import { ProductHeader } from "../../../components/app/product-ui";
import { ProviderLogo } from "../../../components/app/provider-logo";
import { Disclosure } from "../../../components/app/rules/disclosure";
import { LocalTime } from "../../../components/app/rules/local-time";
import { RulesNav } from "../../../components/app/rules/rules-nav";
import styles from "../../../components/app/rules/rules.module.css";
import { getIntentOptions } from "../../../lib/reference";

export const metadata = { title: "Check history" };

export const dynamic = "force-dynamic";
export default async function DecisionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession(); if (!session.organization) return null;
  if (!hasCompanyAccess(session.organization, session.user.isAdmin)) return <div className="product-page"><CompanyGate feature="Rule checks" next="/app/decisions" contactEmail={businessReviewContactEmail()} /></div>;
  const org = session.organization.id;
  const params = await searchParams;
  const query = DecisionListQuery.safeParse({ search: params.q, before: params.before, beforeId: params.beforeId, status: params.status });
  const status = query.success ? query.data.status : undefined;
  const [rows, policies, providerInputs, options, pending] = await Promise.all([listDecisions(org, query.success ? query.data : {}), listPolicies(org), loadProviderInputs(), getIntentOptions(), countPendingReviews(org)]);
  const providers = providerInputs.filter((p) => !p.isDemo).map((p) => ({ slug: p.slug, name: p.name }));
  const href = (next: Record<string, string | undefined>) => {
    const search = new URLSearchParams(Object.entries({ q: params.q, status, ...next }).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return `/app/decisions${search.size ? `?${search}` : ""}`;
  };
  const filtered = Boolean(params.q || status);
  const search = (
    <form className={styles.search} role="search">
      <Search size={16} aria-hidden />
      <input aria-label="Search check history" name="q" defaultValue={params.q} placeholder="Search by provider, currency or country" />
      {status ? <input type="hidden" name="status" value={status} /> : null}
    </form>
  );
  return (
    <div className="product-page space-y-7">
      <div>
        <RulesNav pending={pending} />
        <ProductHeader eyebrow="Company" title="Check history" description="Every payment checked against your rules, with the result and the reason. A saved result is never changed afterwards." />
      </div>
      {session.role === "viewer" ? <div className={styles.toolbar}>{search}</div> : (
        <Disclosure variant="primary" label="Check a payment" before={search}>
          <DecisionForm policies={policies.filter((p) => p.status === "active")} providers={providers} entityCountry={session.organization.entityCountry ?? undefined} options={options} />
        </Disclosure>
      )}
      <section className="space-y-4" aria-labelledby="checks-heading">
        <h2 id="checks-heading" className="sr-only">Checks</h2>
        <div className={styles.toolbar}>
          <nav aria-label="Filter by result" className={styles.filters}>
            <Link href={href({ status: undefined })} className={styles.filter} aria-current={status ? undefined : "true"}>All</Link>
            {CHECK_STATUSES.map((value) => <Link key={value} href={href({ status: value })} className={styles.filter} aria-current={status === value ? "true" : undefined}>{checkStatus(value).label}</Link>)}
          </nav>
          <a className={styles.link} href="/api/decisions/export"><Download size={14} aria-hidden />Export CSV</a>
        </div>
        {rows.length ? (
          <div className={styles.table}>
            {rows.map((d, i) => {
              const { label, tone } = checkStatus(d.status);
              const { amount, to } = intentSummary(d.intentSnapshot);
              const slug = d.proposedExecutor ?? d.recommendedProviderSlug;
              const name = slug ? providerInputs.find((p) => p.slug === slug)?.name ?? slug : null;
              return (
                <Link key={d.id} href={`/app/decisions/${d.id}`} className={styles.row} style={{ "--i": i } as React.CSSProperties}>
                  <span><span className="product-badge" data-tone={tone}>{label}</span></span>
                  <span className={styles.route}>{amount}<span aria-hidden>→</span><span className="sr-only"> to </span>{to}</span>
                  <span className={styles.provider}>{slug && name ? <><ProviderLogo slug={slug} name={name} size={22} /><span>{name}</span></> : <span>No provider passed</span>}</span>
                  <span className={styles.when}><LocalTime iso={d.evaluatedAt.toISOString()} /></span>
                  <ChevronRight size={16} aria-hidden />
                </Link>
              );
            })}
          </div>
        ) : filtered ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}><SearchX size={22} aria-hidden /></span>
            <h3>No checks match</h3>
            <p>Try a different search or result.</p>
            <Link href="/app/decisions" className={styles.link}>Clear filters</Link>
          </div>
        ) : (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}><ListChecks size={22} aria-hidden /></span>
            <h3>No checks yet</h3>
            <p>Check a payment to see whether it passes your rules. Every result is saved here with its reasons, so you can show later why a payment went the way it did.</p>
          </div>
        )}
        {rows.length === 30 ? <Link className={styles.link} href={href({ before: rows.at(-1)!.evaluatedAt.toISOString(), beforeId: rows.at(-1)!.id })}>Older checks<ChevronRight size={14} aria-hidden /></Link> : null}
      </section>
    </div>
  );
}
