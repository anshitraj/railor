"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Banknote, BellRing, ChartNoAxesCombined, Briefcase, Building2, FileSearch, ChartColumn, Globe2, Layers, List, Map as MapIcon, ReceiptText, Smartphone, Users, type LucideIcon } from "lucide-react";
import { ProviderLogo } from "../app/provider-logo";
import { toolHref } from "../../lib/public-tools";
import styles from "./nav.module.css";

/**
 * The Business menu: a feature card, a rail of kinds of
 * provider, and the providers of the kind under the pointer, each opening its
 * live price (or its profile, where Railor has one).
 */

type Company = { slug: string; name: string };
type Rail = { id: string; label: string; icon: LucideIcon; companies: Company[]; href: (slug: string) => string; more: { label: string; href: string } };

/** Providers with a full public profile; the rest open their price in the comparison. */
const PROFILES = new Set(["wise", "moneygram", "airwallex", "payoneer", "skydo", "xflow", "payglocal"]);
const sendPrice = (slug: string) => `/app/prices?provider=${slug}`;
const receivePrice = (slug: string) => `/app/prices?profile=business&purpose=services&provider=${slug}`;
const profileOr = (fallback: (slug: string) => string) => (slug: string) => (PROFILES.has(slug) ? `/providers/${slug}` : fallback(slug));

const c = (slug: string, name: string): Company => ({ slug, name });

const COMPANY_RAILS: Rail[] = [
  { id: "apps", label: "Money transfer apps", icon: Smartphone, href: sendPrice, more: { label: "Compare transfer apps", href: "/app/prices" },
    companies: [c("remitly", "Remitly"), c("xoom", "Xoom"), c("world-remit", "WorldRemit"), c("taptap-send", "Taptap Send"), c("sendwave", "Sendwave"), c("aspora", "Aspora"), c("lemfi", "LemFi"), c("revolut", "Revolut")] },
  { id: "online", label: "Online transfer services", icon: Globe2, href: profileOr(sendPrice), more: { label: "Compare online services", href: "/app/prices" },
    companies: [c("wise", "Wise"), c("instarem", "Instarem"), c("paypal", "PayPal")] },
  { id: "cash", label: "Cash & in-person", icon: Banknote, href: profileOr(sendPrice), more: { label: "Compare cash services", href: "/app/prices" },
    companies: [c("western-union", "Western Union"), c("moneygram", "MoneyGram"), c("al-ansari-exchange", "Al Ansari Exchange"), c("lulu-exchange", "LuLu Exchange")] },
];

const BUSINESS_RAILS: Rail[] = [
  // Business accounts without a Railor profile open the infrastructure directory: an India receiving price may not apply to them.
  { id: "accounts", label: "Business accounts", icon: Building2, href: profileOr(() => "/providers?view=infrastructure"), more: { label: "Business infrastructure", href: "/providers?view=infrastructure" },
    companies: [c("airwallex", "Airwallex"), c("payoneer", "Payoneer"), c("wise", "Wise Business"), c("revolut", "Revolut Business")] },
  { id: "get-paid", label: "Get paid from abroad", icon: ReceiptText, href: profileOr(receivePrice), more: { label: "Compare ways to get paid", href: "/app/prices?profile=business&direction=receive&country=IN&purpose=services" },
    companies: [c("skydo", "Skydo"), c("xflow", "Xflow"), c("payglocal", "PayGlocal"), c("razorpay", "Razorpay"), c("briskpe", "BRISKPE"), c("infinity", "Infinity"), c("winvesta", "Winvesta"), c("karbon", "Karbon")] },
  { id: "infrastructure", label: "Payment infrastructure", icon: Layers, href: () => "/providers?view=infrastructure", more: { label: "All infrastructure providers", href: "/providers?view=infrastructure" },
    companies: [c("nium", "Nium"), c("circle", "Circle"), c("dlocal", "dLocal"), c("rapyd", "Rapyd"), c("thunes", "Thunes"), c("stripe", "Stripe")] },
];

type Tool = { label: string; hint: string; previewHint?: string; href: string; icon: LucideIcon };

const BUSINESS_TOOLS: Tool[] = [
  { label: "FX monitor", hint: "Watch payouts and set alerts", previewHint: "Explore daily exchange rates", href: "/app/fx", icon: ChartNoAxesCombined },
  { label: "Pricing intelligence", hint: "Track competitor pricing", previewHint: "Compare payout differences", href: "/app/intelligence", icon: ChartColumn },
  { label: "Payroll pricing", hint: "Price a whole file", previewHint: "Estimate team payouts", href: "/app/payroll", icon: Users },
  { label: "Payment audit", hint: "Check what arrived", href: "/app/audit", icon: FileSearch },
  { label: "Rate alerts", hint: "Email when a rate moves", previewHint: "Try a target rate", href: "/app/saved", icon: BellRing },
  { label: "Provider directory", hint: "For approved businesses", previewHint: "Browse popular providers", href: "/app/directory", icon: List },
];

function MegaMenu({ feature, rails, extra, tools, signedIn, onPick }: {
  signedIn: boolean;
  feature: { icon: LucideIcon; title: string; text: string; cta: string; href: string };
  rails: Rail[];
  extra: Array<{ label: string; href: string; icon: LucideIcon }>;
  tools: Tool[];
  onPick: () => void;
}) {
  const [pane, setPane] = useState(rails[0]!.id);
  const rail = rails.find((item) => item.id === pane) ?? rails[0]!;
  const FeatureIcon = feature.icon;
  return (
    <div className={styles.megaGrid}>
      <Link href={toolHref(feature.href, signedIn)} className={styles.feature} onClick={onPick}>
        <span className={styles.featureIcon}><FeatureIcon size={16} aria-hidden /></span>
        <strong>{feature.title}</strong>
        <small>{feature.text}</small>
        <span className={styles.featureCta}>{feature.cta} <ArrowRight size={13} aria-hidden /></span>
      </Link>

      <ul className={styles.megaRail} aria-label={`${feature.title} by kind`}>
        {rails.map((item) => (
          <li key={item.id}>
            <button type="button" data-active={pane === item.id || undefined} aria-pressed={pane === item.id} onMouseEnter={() => setPane(item.id)} onFocus={() => setPane(item.id)} onClick={() => setPane(item.id)}>
              <item.icon size={17} aria-hidden />{item.label}
            </button>
          </li>
        ))}
        {extra.map((item) => (
          <li key={item.href}>
            <Link href={toolHref(item.href, signedIn)} className={styles.megaRailLink} onClick={onPick}><item.icon size={17} aria-hidden />{item.label}</Link>
          </li>
        ))}
      </ul>

      <div className={styles.megaPane}>
        <ul className={styles.megaCompanies}>
          {rail.companies.map((company) => (
            <li key={`${rail.id}-${company.slug}`}>
              <Link href={toolHref(rail.href(company.slug), signedIn)} onClick={onPick}>
                <ProviderLogo slug={company.slug} name={company.name} size={24} />{company.name}
              </Link>
            </li>
          ))}
        </ul>
        <p className={`${styles.megaHeading} ${styles.megaDivider}`}>Do it with Railor</p>
        <ul className={styles.megaTools}>
          {tools.map((tool) => (
            <li key={tool.href}>
              <Link href={toolHref(tool.href, signedIn)} className={styles.menuLink} onClick={onPick}>
                <span className={styles.menuIcon}><tool.icon size={17} aria-hidden /></span>
                <span>
                  <strong>{tool.label}</strong>
                  <small>{signedIn ? tool.hint : tool.previewHint ?? tool.hint}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href={toolHref(rail.more.href, signedIn)} className={styles.megaMore} onClick={onPick}>{rail.more.label} <ArrowRight size={14} aria-hidden /></Link>
      </div>
    </div>
  );
}

/** One menu for every kind of provider: business ones first, then the transfer services. */
export function BusinessMenu({ signedIn, onPick }: { signedIn: boolean; onPick: () => void }) {
  return (
    <MegaMenu
      signedIn={signedIn}
      onPick={onPick}
      feature={{ icon: Briefcase, title: "Business", text: "Pay suppliers and get paid by clients abroad. Compare business accounts, export payments and every transfer company.", cta: "Compare business prices", href: "/app/prices?profile=business&direction=receive&country=IN&purpose=services" }}
      rails={[...BUSINESS_RAILS, ...COMPANY_RAILS]}
      tools={BUSINESS_TOOLS}
      extra={[signedIn ? { label: "Business workspace", href: "/app/business", icon: Briefcase } : { label: "Gateway fees", href: "/prices?mode=gateways", icon: Briefcase }, { label: "How businesses grow", href: "/business", icon: Building2 }, { label: "Coverage map", href: "/coverage", icon: MapIcon }]}
    />
  );
}

/** The phone menu's version: each kind with its first few companies. */
export function ProvidersMobileGroups({ signedIn, onPick }: { signedIn: boolean; onPick: () => void }) {
  const groups: Array<{ title: string; rails: Rail[]; links: Array<{ label: string; href: string }> }> = [
    { title: "Business", rails: [...BUSINESS_RAILS.slice(0, 2), ...COMPANY_RAILS], links: [
      signedIn ? { label: "Business workspace", href: "/app/business" } : { label: "Gateway fees", href: "/prices?mode=gateways" },
      ...BUSINESS_TOOLS,
      { label: "How businesses grow", href: "/business" },
      { label: "Coverage map", href: "/coverage" },
    ] },
  ];
  return (
    <>
      {groups.map((group) => (
        <div key={group.title} className={styles.sheetGroup}>
          <p>{group.title}</p>
          <ul>
            {group.rails.flatMap((rail) => rail.companies.slice(0, 2).map((company) => (
              <li key={`${rail.id}-${company.slug}`}><Link href={toolHref(rail.href(company.slug), signedIn)} onClick={onPick}><ProviderLogo slug={company.slug} name={company.name} size={16} />{company.name}</Link></li>
            )))}
            {group.links.map((link) => <li key={link.href}><Link href={toolHref(link.href, signedIn)} onClick={onPick}><ArrowRight size={16} aria-hidden />{link.label}</Link></li>)}
          </ul>
        </div>
      ))}
    </>
  );
}
