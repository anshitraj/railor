"use client";

import type { PriceRow } from "@railor/core";
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Landmark,
  ShieldCheck,
  Smartphone,
  Wallet,
} from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import { ProviderLogo } from "../app/provider-logo";
import {
  receiveGuideForProvider,
  type ReceiveChannel,
  type ReceiveChannelGroup,
  type ReceiveChannelOption,
} from "../../lib/how-to-receive";
import styles from "./how-to-receive.module.css";

interface HowToReceiveProps {
  selected: PriceRow | null | undefined;
  groups: ReceiveChannelGroup[];
  from: string;
  to: string;
  onSelectProvider?: (slug: string) => void;
  onViewPrice?: (slug: string) => void;
}

function channelIcon(channel: ReceiveChannel) {
  switch (channel) {
    case "collection":
      return Building2;
    case "bank":
      return Landmark;
    case "wallet":
      return Wallet;
    case "upi_mobile":
      return Smartphone;
    case "cash":
      return Banknote;
  }
}

function formatAmount(amount: number, currency: string): string {
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)} ${currency.toUpperCase()}`;
}

export function HowToReceive({
  selected,
  groups,
  from,
  to,
  onSelectProvider,
  onViewPrice,
}: HowToReceiveProps) {
  const upperFrom = from.toUpperCase();
  const upperTo = to.toUpperCase();
  const guide = selected ? receiveGuideForProvider(selected, upperFrom, upperTo) : null;

  const [activeChannel, setActiveChannel] = useState<ReceiveChannel>(
    guide?.primaryChannel ?? groups[0]?.channel ?? "bank",
  );

  useEffect(() => {
    if (guide?.primaryChannel && groups.some((g) => g.channel === guide.primaryChannel)) {
      setActiveChannel(guide.primaryChannel);
    } else {
      const firstGroup = groups[0];
      if (firstGroup && !groups.some((g) => g.channel === activeChannel)) {
        setActiveChannel(firstGroup.channel);
      }
    }
  }, [guide?.slug, guide?.primaryChannel, groups, activeChannel]);

  const activeGroup = groups.find((g) => g.channel === activeChannel) ?? groups[0] ?? null;

  function onChannelKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!groups.length) return;
    const index = groups.findIndex((g) => g.channel === activeGroup?.channel);
    if (index < 0) return;

    let nextIndex = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      nextIndex = (index + 1) % groups.length;
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      nextIndex = (index - 1 + groups.length) % groups.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = groups.length - 1;
    }

    if (nextIndex >= 0) {
      e.preventDefault();
      const target = groups[nextIndex];
      if (target) {
        setActiveChannel(target.channel);
        const btn = document.getElementById(`receive-tab-${target.channel}`);
        btn?.focus();
      }
    }
  }

  return (
    <section className={styles.receive} aria-label={`How to receive ${upperTo}`}>
      <div className={styles.head}>
        <h2>Where &amp; how you receive {upperTo}</h2>
        <p>
          Pick a provider below or from the prices list to see where the {upperTo} actually lands,
          whether you need an account, and what bank or tax paperwork to keep ready.
        </p>
      </div>

      {guide ? (
        <article className={styles.spotlight} aria-label={`Receiving guide for ${guide.provider}`}>
          <header className={styles.spotHeader}>
            <div className={styles.spotIdentity}>
              <ProviderLogo slug={guide.slug} name={guide.provider} size={36} loading="eager" />
              <div className={styles.spotTitle}>
                <div className={styles.spotTitleLine}>
                  <h3>{guide.provider}</h3>
                  <span className={styles.routePill}>
                    {guide.from} {"->"} {guide.to}
                  </span>
                </div>
                <span className={styles.accountBadge} data-needed={guide.accountNeeded}>
                  <ShieldCheck size={13} aria-hidden="true" />
                  {guide.accountBadge}
                </span>
              </div>
            </div>

            {guide.recipientAmount != null && (
              <div className={styles.amount}>
                <strong>{formatAmount(guide.recipientAmount, upperTo)}</strong>
                <small>{guide.partial ? "Published reference" : "Quoted payout"}</small>
              </div>
            )}
          </header>

          <div className={styles.landsBanner}>
            <span className={styles.landsKicker}>Where your {upperTo} lands</span>
            <strong>{guide.whereItLands}</strong>
          </div>

          <div className={styles.metaPills}>
            {guide.channelLabels.map((label) => (
              <span key={label} className={styles.metaChip}>
                {label}
              </span>
            ))}
            {guide.timing && (
              <span className={styles.metaChip}>
                <Clock size={12} aria-hidden="true" />
                {guide.timing}
              </span>
            )}
            {guide.paperwork && (
              <span className={styles.metaChip}>
                <FileText size={12} aria-hidden="true" />
                {guide.paperwork}
              </span>
            )}
            {guide.feeSummary && (
              <span className={styles.metaChip}>Fee: {guide.feeSummary}</span>
            )}
          </div>

          <div className={styles.spotGrid}>
            <div className={styles.stepsCard}>
              <span className={styles.sectionLabel}>3-step payout flow</span>
              <ol className={styles.stepList}>
                {guide.steps.map((step, i) => (
                  <li key={step.title} className={styles.stepItem}>
                    <span className={styles.stepNum} aria-hidden="true">
                      {i + 1}
                    </span>
                    <div className={styles.stepText}>
                      <strong>{step.title}</strong>
                      <span>{step.detail}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className={styles.detailsCard}>
              <span className={styles.sectionLabel}>What you need ready</span>
              <ul className={styles.detailsList}>
                {guide.detailsNeeded.map((item) => (
                  <li key={item}>
                    <CheckCircle2 size={14} className={styles.detailsIcon} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {guide.corridorNote && (
            <div className={styles.rule}>
              <strong>{guide.corridorNote.label}:</strong> {guide.corridorNote.detail}
              {guide.corridorNote.sourceUrl && (
                <a href={guide.corridorNote.sourceUrl} target="_blank" rel="noreferrer">
                  {guide.corridorNote.sourceLabel ?? "Source"} <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          <footer className={styles.spotFooter}>
            <div className={styles.spotActions}>
              {onViewPrice && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => onViewPrice(guide.slug)}
                >
                  See full price <ArrowRight size={14} aria-hidden="true" />
                </button>
              )}
              {guide.sourceUrl && (
                <a
                  href={guide.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.sourceLink}
                >
                  Provider receiving source <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </div>
          </footer>
        </article>
      ) : (
        <div className={styles.promptBanner}>
          <span>
            Select any provider below to inspect step-by-step where your {upperTo} lands and what details you need.
          </span>
        </div>
      )}

      {groups.length === 0 ? (
        <div className={styles.empty}>No receiving channels mapped for {upperTo} yet.</div>
      ) : (
        <div className={styles.channelsSection}>
          <div className={styles.channelsHead}>
            <h3>All ways to receive {upperTo}</h3>
            <p>Browse by payout channel across tracked providers on {upperFrom} {"->"} {upperTo}.</p>
          </div>

          <div className={styles.body}>
            <div
              className={styles.channels}
              role="tablist"
              aria-label={`Ways to receive ${upperTo}`}
              onKeyDown={onChannelKeyDown}
            >
              {groups.map((group) => {
                const Icon = channelIcon(group.channel);
                const selectedTab = group.channel === activeGroup?.channel;
                return (
                  <button
                    key={group.channel}
                    id={`receive-tab-${group.channel}`}
                    type="button"
                    role="tab"
                    tabIndex={selectedTab ? 0 : -1}
                    aria-selected={selectedTab}
                    aria-controls={`receive-panel-${group.channel}`}
                    className={styles.channelBtn}
                    onClick={() => setActiveChannel(group.channel)}
                  >
                    <span className={styles.channelIcon}>
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className={styles.channelText}>
                      <strong>{group.shortLabel}</strong>
                      <small>
                        {group.accountNeeded ? "Receiver account needed" : "No provider login needed"}
                      </small>
                    </span>
                    <span className={styles.count}>{group.providers.length}</span>
                  </button>
                );
              })}
            </div>

            {activeGroup && (
              <div
                id={`receive-panel-${activeGroup.channel}`}
                role="tabpanel"
                aria-labelledby={`receive-tab-${activeGroup.channel}`}
                className={styles.panel}
              >
                <span className={styles.kicker}>{activeGroup.accountRequirement}</span>
                <h4>{activeGroup.label}</h4>
                <p className={styles.about}>
                  {activeGroup.tagline} <strong>Where it lands:</strong> {activeGroup.whereItLands}.
                </p>

                {activeGroup.corridorNote && (
                  <div className={styles.rule}>
                    <strong>{activeGroup.corridorNote.label}:</strong>{" "}
                    {activeGroup.corridorNote.detail}
                    {activeGroup.corridorNote.sourceUrl && (
                      <a href={activeGroup.corridorNote.sourceUrl} target="_blank" rel="noreferrer">
                        {activeGroup.corridorNote.sourceLabel ?? "Source"}{" "}
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                <div className={styles.providersList}>
                  <span className={styles.bestLabel}>
                    Providers supporting {activeGroup.shortLabel.toLowerCase()}
                  </span>
                  <ul>
                    {activeGroup.providers.slice(0, 8).map((opt) => (
                      <li key={opt.slug}>
                        <ChannelProviderRow
                          option={opt}
                          to={upperTo}
                          active={opt.slug === selected?.providerSlug}
                          onSelect={onSelectProvider}
                        />
                      </li>
                    ))}
                  </ul>
                  {activeGroup.providers.length > 8 && (
                    <span className={styles.more}>
                      + {activeGroup.providers.length - 8} more providers support{" "}
                      {activeGroup.shortLabel.toLowerCase()}.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ChannelProviderRow({
  option,
  to,
  active,
  onSelect,
}: {
  option: ReceiveChannelOption;
  to: string;
  active: boolean;
  onSelect?: (slug: string) => void;
}) {
  const subtitle = [option.accountBadge, option.timing].filter(Boolean).join(" · ");

  const inner = (
    <>
      <ProviderLogo slug={option.slug} name={option.provider} size={28} />
      <span className={styles.providerInfo}>
        <span className={styles.providerName}>{option.provider}</span>
        <span className={styles.providerSub}>{subtitle}</span>
      </span>
      <span className={styles.amount}>
        {option.recipientAmount != null ? (
          <>
            <strong>{formatAmount(option.recipientAmount, to)}</strong>
            <small>{option.partial ? "Reference" : "Quoted"}</small>
          </>
        ) : (
          <span className={styles.noPrice}>
            {option.isCandidateOnly ? "Directory coverage" : "Check provider"}
          </span>
        )}
      </span>
      <ArrowRight size={15} className={styles.go} aria-hidden="true" />
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        className={styles.providerRow}
        data-active={active}
        onClick={() => onSelect(option.slug)}
      >
        {inner}
      </button>
    );
  }

  return option.sourceUrl ? (
    <a
      href={option.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className={styles.providerRow}
      data-active={active}
    >
      {inner}
    </a>
  ) : (
    <div className={styles.providerRow} data-active={active}>
      {inner}
    </div>
  );
}
