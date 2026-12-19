"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  ArrowRight, ArrowRightLeft, Banknote, BellRing, BookOpen, Briefcase, Building2,
  Calculator, ChartColumn, ChartNoAxesCombined, ChevronDown, Code2, Coins, CreditCard,
  FileSearch, Globe2, Map, Newspaper, PanelsTopLeft, ReceiptText, Scale, Sparkles,
  Users, type LucideIcon,
} from "lucide-react";
import { toolPaths } from "../../lib/public-tools";
import s from "./nav.module.css";

type Tool = readonly [href: string, label: string, hint: string, icon: LucideIcon];
type Group = { label: string; icon: LucideIcon; tools: readonly Tool[] };
type Props = { onPick: () => void };

const converter: Tool = ["/tools/currency-converter", "Currency converter", "See what arrives after fees", Calculator];
const compare: Tool = [toolPaths["/app/compare"], "Compare providers", "Check two payouts side by side", Scale];
const check: Tool = [toolPaths["/app/freelancer"], "Transfer check", "Check a quote against other offers", ReceiptText];
const alerts: Tool = [toolPaths["/app/saved"], "Rate alerts", "Try a target rate", BellRing];
const fees: Tool = ["/prices?mode=gateways", "Gateway fees", "Estimate processing costs", CreditCard];
const monitor: Tool = [toolPaths["/app/fx"], "FX monitor", "Explore daily exchange rates", ChartNoAxesCombined];
const widget: Tool = [toolPaths["/app/developers/widget"], "FX widget library", "Preview a widget for your site", PanelsTopLeft];

const popular: Group = { label: "Popular tools", icon: Sparkles, tools: [converter, compare, monitor, fees, check, alerts] };
const groups: Group[] = [
  { label: "Transfers", icon: ArrowRightLeft, tools: [
    converter, ["/prices", "Compare transfers", "Check fees and delivery times", Banknote],
    compare, check, alerts, ["/prices?mode=stablecoin", "Stablecoins", "Explore supported networks", Coins],
  ] },
  { label: "Business tools", icon: Briefcase, tools: [
    monitor, [toolPaths["/app/intelligence"], "Pricing intelligence", "Compare payout differences", ChartColumn],
    fees, ["/tools/compare?type=gateways", "Compare gateways", "Check rates and settlement", Scale],
    [toolPaths["/app/payroll"], "Payroll pricing", "Estimate team payouts", Users],
    [toolPaths["/app/audit"], "Payment audit", "Check a bank credit", FileSearch],
  ] },
  { label: "Coverage & API", icon: Globe2, tools: [
    [toolPaths["/app/map"], "Route map", "Explore payment routes by city", Map],
    ["/providers", "Providers", "Find a payment service", Building2],
    ["/coverage", "Country coverage", "Check payout destinations", Globe2],
    ["/changes", "Change feed", "See provider updates", Newspaper],
    widget, ["/docs/quickstart", "API quickstart", "Build a payment comparison", Code2],
  ] },
];

export function ToolsMenu({ onPick }: Props) {
  const [group, select] = useState(popular);
  const list = useRef<HTMLUListElement>(null);
  const enter = (item: Group) => {
    select(item);
    requestAnimationFrame(() => list.current?.querySelector("a")?.focus());
  };

  return <div className={`${s.megaGrid} ${s.toolGrid}`}>
    <Link href={widget[0]} className={s.feature} onClick={onPick}>
      <span className={s.featureIcon}><PanelsTopLeft size={16} aria-hidden /></span>
      <strong>FX widget library</strong>
      <small>Try an exchange rate chart, a converter or a payout comparison for your website.</small>
      <span className={s.featureCta}>Preview widgets <ArrowRight size={14} aria-hidden /></span>
    </Link>
    <ul className={s.megaRail} aria-label="Tool categories">
      {[popular, ...groups].map(item => <li key={item.label}>
        <button type="button" data-active={group === item || undefined} aria-pressed={group === item}
          aria-controls="tool-options" onMouseEnter={() => select(item)} onFocus={() => select(item)}
          onClick={event => event.detail === 0 ? enter(item) : select(item)}
          onKeyDown={event => { if (event.key === "ArrowRight") enter(item); }}>
          <item.icon size={17} aria-hidden />{item.label}
        </button>
      </li>)}
      <li><Link href="/docs/pricing" className={s.megaRailLink} onClick={onPick}>
        <BookOpen size={17} aria-hidden />How prices work
      </Link></li>
    </ul>
    <div className={s.megaPane}>
      <p className={s.megaHeading}>{group.label}</p>
      <ul id="tool-options" className={s.megaTools} ref={list} aria-label={group.label}>
        {group.tools.map(([href, label, hint, Icon]) => <li key={href}>
          <Link href={href} className={s.menuLink} onClick={onPick}>
            <span className={s.menuIcon}><Icon size={17} aria-hidden /></span>
            <span><strong>{label}</strong><small>{hint}</small></span>
          </Link>
        </li>)}
      </ul>
    </div>
  </div>;
}

export function MobileTools({ onPick }: Props) {
  const [expanded, toggle] = useState(false);
  return <div>
    <button type="button" className={s.sheetSearch} aria-expanded={expanded} aria-controls="mobile-tools" onClick={() => toggle(!expanded)}>
      Tools <ChevronDown className={s.chevron} data-open={expanded || undefined} size={18} aria-hidden />
    </button>
    <div id="mobile-tools" hidden={!expanded} className={s.mobileTools}>
      {groups.map(group => <div key={group.label} className={s.sheetGroup}>
        <p>{group.label}</p>
        <ul>{group.tools.map(([href, label, , Icon]) => <li key={href}>
          <Link href={href} onClick={onPick}><Icon size={16} aria-hidden />{label}</Link>
        </li>)}</ul>
      </div>)}
    </div>
  </div>;
}
