"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Building2, Check, Clock, Code2, Gift, Globe2, Mail, PartyPopper, ShieldCheck } from "lucide-react";
import { Flag } from "@railor/ui";
import { RailorMark } from "../brand";
import { AGENT_SETUP_PATH } from "../../lib/developer-setup";
import { formatChoice } from "../../lib/wallet-options";
import { ProviderLogo } from "../app/provider-logo";
import styles from "./onboarding.module.css";

/**
 * Live preview card showing onboarding choices (Personal or Business, domain verification, team size, markets & plan).
 */
export function WorkspacePreview({
  step,
  profile,
  country,
  targets,
  api,
  companyName,
  companyDomain,
  domainVerified,
  teamSize,
  planLabel,
}: {
  step: number;
  profile?: string;
  country?: { code: string; name: string };
  targets: Array<{ code: string; name: string }>;
  api: boolean;
  companyName?: string;
  companyDomain?: string;
  domainVerified?: boolean;
  teamSize?: string;
  planLabel?: string;
}) {
  return (
    <aside className={styles.preview} aria-label="Your workspace preview">
      <div className={styles.previewHead}>
        <RailorMark size={26} />
        <div>
          <strong>{companyName?.trim() || "Your workspace"}</strong>
          <small>Updates as you answer</small>
        </div>
      </div>
      <dl className={styles.previewList}>
        <div data-active={step === 0 || undefined}>
          <dt>Account type</dt>
          <dd>
            {profile ? (
              <span key={profile} className={`sticker ${styles.previewValue}`} data-tone="ink" style={{ "--tilt": "-2deg" } as CSSProperties}>
                <Check size={13} />
                {profile}
              </span>
            ) : (
              <span className={styles.previewEmpty}>Choose Personal or Business</span>
            )}
          </dd>
        </div>

        {companyDomain ? (
          <div data-active={step === 1 || undefined}>
            <dt>Verified company domain</dt>
            <dd>
              <span className={styles.previewDomain} data-verified={domainVerified ? "true" : "false"}>
                {domainVerified ? <ShieldCheck size={14} /> : <Building2 size={14} />}
                <span>{companyDomain}</span>
              </span>
            </dd>
          </div>
        ) : null}

        {teamSize ? (
          <div>
            <dt>Team size</dt>
            <dd>
              <span className={styles.previewCountry}>{teamSize} people</span>
            </dd>
          </div>
        ) : null}

        {!companyDomain && (
          <div data-active={step === 1 || undefined}>
            <dt>Based in</dt>
            <dd>
              {country ? (
                <span key={country.code} className={styles.previewCountry}>
                  <span className="sticker-flag" style={{ "--tilt": "-6deg" } as CSSProperties}>
                    <Flag code={country.code} size={26} round />
                  </span>
                  {country.name}
                </span>
              ) : (
                <span className={styles.previewEmpty}>Not chosen yet</span>
              )}
            </dd>
          </div>
        )}

        {targets.length > 0 && (
          <div data-active={step === 1 || undefined}>
            <dt>Markets</dt>
            <dd>
              <span className={styles.previewFlags}>
                {targets.slice(0, 5).map((target, index) => (
                  <span
                    key={target.code}
                    className="sticker-flag"
                    title={target.name}
                    style={{ "--tilt": `${index % 2 ? 6 : -6}deg`, "--delay": `${index * 0.05}s` } as CSSProperties}
                  >
                    <Flag code={target.code} size={24} round />
                  </span>
                ))}
                {targets.length > 5 ? <em>+{targets.length - 5}</em> : null}
              </span>
            </dd>
          </div>
        )}

        {planLabel ? (
          <div data-active={step >= 2 || undefined}>
            <dt>Selected plan</dt>
            <dd>
              <span className={styles.previewCountry}>{planLabel}</span>
            </dd>
          </div>
        ) : null}
      </dl>

      {country && targets.length > 0 && (
        <div className={styles.previewRoutes}>
          <p>Routes you’ll see first</p>
          <ul>
            {targets.slice(0, 3).map((target) => (
              <li key={target.code}>
                <Flag code={country.code} size={18} round />
                <span aria-hidden>→</span>
                <Flag code={target.code} size={18} round />
                <span>
                  {country.name} to {target.name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {api ? (
        <p className={styles.previewApi}>
          <Code2 size={15} />
          Connect an agent and get a test API key after setup
        </p>
      ) : null}

      <div className={styles.previewProviders} aria-hidden>
        <ProviderLogo slug="wise" name="Wise" size={22} />
        <ProviderLogo slug="remitly" name="Remitly" size={22} />
        <ProviderLogo slug="skydo" name="Skydo" size={22} />
        <ProviderLogo slug="airwallex" name="Airwallex" size={22} />
        <span>and more, compared for you</span>
      </div>
    </aside>
  );
}

/** Mounted only after the server confirms that workspace setup succeeded — bursts a party popper celebration! */
export function OnboardingComplete({
  destination,
  markets,
  creditCents = 0,
  accountType = "personal",
  planName,
}: {
  destination: string;
  markets: string[];
  creditCents?: number;
  accountType?: "personal" | "business";
  planName?: string;
}) {
  const reduce = useReducedMotion();
  const [celebrating, setCelebrating] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => setCelebrating(false), 3400);
    return () => window.clearTimeout(timer);
  }, []);
  const developer = destination.split(/[?#]/)[0] === AGENT_SETUP_PATH;
  const targetCount = markets.length;
  return (
    <motion.section
      className={styles.complete}
      aria-label="Setup complete"
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35 }}
    >
      {celebrating && !reduce && (
        <div className={styles.confetti} aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  "--x": `${(i % 2 ? 1 : -1) * (40 + (i * 11) % 260)}px`,
                  "--y": `${110 + (i * 41) % 220}px`,
                  "--spin": `${(i % 2 ? 1 : -1) * (180 + i * 33)}deg`,
                  "--delay": `${(i % 10) * 35}ms`,
                  "--confetti-color": ["#f97316", "#10b981", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6"][i % 6],
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
      <div className={styles.successArtwork} aria-hidden="true">
        <PartyPopper className={styles.popperLeft} size={32} />
        <span className={styles.successMark}>
          <RailorMark size={64} />
          <span className={styles.successCheck}>
            <Check size={16} strokeWidth={3} />
          </span>
        </span>
        <PartyPopper className={styles.popperRight} size={32} />
      </div>
      <h1 ref={heading} tabIndex={-1}>
        You’re all set!
      </h1>
      <p>
        {accountType === "business"
          ? "Your verified Business workspace is ready with full company tools unlocked."
          : "Your Personal workspace is ready. Let’s put your next transfer in focus."}
      </p>
      {creditCents > 0 ? (
        <p className={styles.creditPill} role="status">
          <Gift size={16} aria-hidden />
          Yay! {formatChoice(creditCents)} credited
        </p>
      ) : null}
      <div className={styles.successChips}>
        <span>
          <Check size={14} />
          {accountType === "business" ? "Business workspace" : "Personal workspace"}
        </span>
        {planName ? (
          <span>
            <Check size={14} />
            {planName}
          </span>
        ) : null}
        <span>
          {targetCount ? markets.slice(0, 2).map((code) => <Flag key={code} code={code} size={13} />) : <Globe2 size={14} />}
          {targetCount ? `${targetCount} market${targetCount === 1 ? "" : "s"} to explore` : "Ready to explore"}
        </span>
      </div>
      <Link href={destination} className={styles.primaryLink}>
        {developer ? (
          <>
            <Code2 size={17} />
            Set up your agent
          </>
        ) : destination === "/app" ? (
          "Open my workspace"
        ) : (
          "Continue to Railor"
        )}
        <ArrowRight size={17} />
      </Link>
      <small>Your quick-start guide is waiting on Overview. Open it anytime.</small>
    </motion.section>
  );
}

/** Shown when a Business applicant submits a verified domain and awaits 24-hour admin approval. */
export function BusinessPendingReview({
  companyName,
  companyDomain,
  workEmail,
  contactEmail,
}: {
  companyName: string;
  companyDomain: string;
  workEmail: string;
  contactEmail: string;
}) {
  return (
    <section className={styles.pendingCard} aria-label="Business request received">
      <div className={styles.pendingBadge}>
        <Clock size={14} aria-hidden />
        <span>Request received · Admin review within 24 hours</span>
      </div>
      <div className={styles.pendingIcon}>
        <Building2 size={28} aria-hidden />
      </div>
      <h1>Your Business request is under review</h1>
      <p>
        We verified <strong>{companyDomain}</strong> and received the company request for <strong>{companyName}</strong> ({workEmail}). Only approved businesses can unlock company accounts — our admin team will review and approve your workspace within <strong>24 hours</strong>.
      </p>
      <div className={styles.pendingContact}>
        <Mail size={16} aria-hidden />
        <span>
          Didn’t get a reply within 24 hours? Email us at{" "}
          <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(`Railor Business approval — ${companyName}`)}`}>
            {contactEmail}
          </a>
        </span>
      </div>
      <Link href="/app/prices" className={styles.primaryLink}>
        Explore Personal tools while you wait
        <ArrowRight size={17} />
      </Link>
      <small>Company tools unlock automatically the moment your request is approved.</small>
    </section>
  );
}
