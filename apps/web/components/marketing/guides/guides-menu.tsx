"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BookOpen, CreditCard, Globe, Landmark, Star, TrendingUp, type LucideIcon } from "lucide-react";
import { Flag } from "@railor/ui";
import { GUIDES, GUIDE_TOPICS, guideHref, guidesInTopic, type GuideTopic } from "../../../lib/guides/catalog";
import { convertHref, type Destination } from "../../../lib/guides/destinations";
import { toolHref } from "../../../lib/public-tools";
import styles from "../nav.module.css";

type PaneId = "countries" | GuideTopic;

const TOPIC_ICON: Record<GuideTopic, LucideIcon> = { start: Star, ways: CreditCard, bank: Landmark, rates: TrendingUp, india: Globe };

/** Guides shown with their summaries. A shorter topic is topped up from other topics; a longer one lists titles only. */
const MENU_GUIDES = 4;

const MENU_TITLES = 16;

/** How many countries the menu lists before sending people to the full list. */
const MENU_COUNTRIES = 20;

function GuideList({ guides, onPick }: { guides: ReadonlyArray<(typeof GUIDES)[number]>; onPick: () => void }) {
  return (
    <ul className={styles.megaGuides}>
      {guides.map((guide) => (
        <li key={guide.slug}>
          <Link href={guideHref(guide.slug)} onClick={onPick}>
            <strong>{guide.title}</strong>
            <small>{guide.summary}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The Personal menu: guide topics, a list on the left and what is in it on the right.
 * "Popular countries" lists where people send money; every country opens
 * Compare transfers with that country already chosen.
 */
export function GuidesMenu({ countries, signedIn, onPick }: { countries: readonly Destination[]; signedIn: boolean; onPick: () => void }) {
  const [pane, setPane] = useState<PaneId>(countries.length ? "countries" : "start");
  const rail: Array<{ id: PaneId; label: string; icon: LucideIcon }> = [
    ...(countries.length ? [{ id: "countries" as const, label: "Popular countries", icon: Globe }] : []),
    ...GUIDE_TOPICS.map((topic) => ({ id: topic.id, label: topic.label, icon: TOPIC_ICON[topic.id] })),
  ];

  return (
    <div className={styles.megaGrid}>
      <Link href="/guides" className={styles.feature} onClick={onPick}>
        <span className={styles.featureIcon}><BookOpen size={16} aria-hidden /></span>
        <strong>Personal</strong>
        <small>How to send money abroad, what it really costs and what you need from the person receiving it.</small>
        <span className={styles.featureCta}>All guides <ArrowRight size={13} aria-hidden /></span>
      </Link>

      <ul className={styles.megaRail} aria-label="Guide topics">
        {rail.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              data-active={pane === item.id || undefined}
              aria-pressed={pane === item.id}
              onMouseEnter={() => setPane(item.id)}
              onFocus={() => setPane(item.id)}
              onClick={() => setPane(item.id)}
            >
              <item.icon size={17} aria-hidden />{item.label}
            </button>
          </li>
        ))}
        <li><Link href={toolHref("/app/prices?profile=personal", signedIn)} className={styles.megaRailLink} onClick={onPick}><Landmark size={16} aria-hidden />Compare transfers</Link></li>
        <li><Link href={toolHref("/app/compare", signedIn)} className={styles.megaRailLink} onClick={onPick}><CreditCard size={16} aria-hidden />Compare providers</Link></li>
      </ul>

      <div className={styles.megaPane}>
        {pane === "countries" ? (
          <>
            <ul className={styles.megaCountries}>
              {countries.slice(0, MENU_COUNTRIES).map((country) => (
                <li key={country.code}>
                  <Link href={convertHref(country, { signedIn })} onClick={onPick}>
                    <Flag code={country.code} size={16} />Send money to {country.name}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/guides/countries" className={styles.megaMore} onClick={onPick}>View all countries <ArrowRight size={14} aria-hidden /></Link>
          </>
        ) : (
          <>
            {guidesInTopic(pane).length > MENU_GUIDES ? (
              <ul className={styles.megaCountries}>
                {guidesInTopic(pane).slice(0, MENU_TITLES).map((guide) => (
                  <li key={guide.slug}><Link href={guideHref(guide.slug)} onClick={onPick}>{guide.title.split(":")[0]}</Link></li>
                ))}
              </ul>
            ) : (
              <>
                <GuideList guides={guidesInTopic(pane)} onPick={onPick} />
                {guidesInTopic(pane).length < MENU_GUIDES ? (
                  <>
                    <p className={`${styles.megaHeading} ${styles.megaDivider}`}>Read next</p>
                    <GuideList guides={GUIDES.filter((guide) => guide.topic !== pane).slice(0, MENU_GUIDES - guidesInTopic(pane).length)} onPick={onPick} />
                  </>
                ) : null}
              </>
            )}
            <Link href="/guides" className={styles.megaMore} onClick={onPick}>All guides <ArrowRight size={14} aria-hidden /></Link>
          </>
        )}
      </div>
    </div>
  );
}

/** The same links for the phone menu, as two plain lists. */
export function GuidesMobileGroups({ countries, signedIn, onPick }: { countries: readonly Destination[]; signedIn: boolean; onPick: () => void }) {
  return (
    <>
      <div className={styles.sheetGroup}>
        <p>Personal</p>
        <ul className={styles.sheetList}>
          <li><Link href={toolHref("/app/prices?profile=personal", signedIn)} onClick={onPick}>Compare transfers</Link></li>
          <li><Link href={toolHref("/app/compare", signedIn)} onClick={onPick}>Compare providers</Link></li>
        </ul>
      </div>
      {countries.length ? (
        <div className={styles.sheetGroup}>
          <p>Send money to</p>
          <ul>
            {countries.slice(0, 8).map((country) => (
              <li key={country.code}><Link href={convertHref(country, { signedIn })} onClick={onPick}><Flag code={country.code} size={14} />{country.name}</Link></li>
            ))}
            <li><Link href="/guides/countries" onClick={onPick}><ArrowRight size={16} aria-hidden />All countries</Link></li>
          </ul>
        </div>
      ) : null}
      <div className={styles.sheetGroup}>
        <p>Personal guides</p>
        <ul className={styles.sheetList}>
          {GUIDES.map((guide) => (
            <li key={guide.slug}><Link href={guideHref(guide.slug)} onClick={onPick}><BookOpen size={16} aria-hidden />{guide.title.split(":")[0]}</Link></li>
          ))}
        </ul>
      </div>
    </>
  );
}
