"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { toolHref, workspaceForTool } from "../../lib/public-tools";
import { Suspense, use, useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ChevronDown,
  CircleDollarSign,
  Code2,
  Compass,
  History,
  KeyRound,
  LayoutDashboard,
  PanelsTopLeft,
  LifeBuoy,
  Menu,
  Package,
  ShieldCheck,
  SquareTerminal,
  Terminal,
  X,
  type LucideIcon,
} from "lucide-react";
import { RailorLogo, RailorMark } from "../brand";
import type { Destination } from "../../lib/guides/destinations";
import { GuidesMenu, GuidesMobileGroups } from "./guides/guides-menu";
import { BusinessMenu, ProvidersMobileGroups } from "./providers-menu";
import { MobileTools, ToolsMenu } from "./tools-menu";
import styles from "./nav.module.css";
export { RailorMark } from "../brand";

interface MenuLink { label: string; href: string; hint: string; icon: LucideIcon }
type NavLink = { label: string; href: string } | { label: string; mega: "personal" | "business" | "tools" | "developers" };

const LINKS: NavLink[] = [
  { label: "Personal", mega: "personal" },
  { label: "Business", mega: "business" },
  { label: "Tools", mega: "tools" },
  { label: "Pricing", href: "/pricing" },
  { label: "Developers", mega: "developers" },
];

const DEVELOPER_GROUPS: { title: string; links: MenuLink[] }[] = [
  {
    title: "Get started",
    links: [
      { label: "Documentation", href: "/docs", hint: "First answer in 60 seconds", icon: BookOpen },
      { label: "Guides", href: "/docs/guides", hint: "Step-by-step recipes", icon: Compass },
      { label: "Pricing and sources", href: "/docs/pricing", hint: "What every number means", icon: CircleDollarSign },
      { label: "API keys", href: "/app/developers", hint: "Create and manage keys", icon: KeyRound },
    ],
  },
  {
    title: "Build",
    links: [
      { label: "API reference", href: "/docs/api", hint: "REST endpoints and examples", icon: Code2 },
      { label: "SDKs", href: "/docs/sdks", hint: "TypeScript and Python", icon: Package },
      { label: "CLI", href: "/docs/cli", hint: "Railor from your terminal", icon: SquareTerminal },
      { label: "Widget library", href: "/app/developers/widget", hint: "Embed provider payouts and fees", icon: PanelsTopLeft },
      { label: "MCP for AI tools", href: "/docs/mcp", hint: "Claude, Cursor, Codex and more", icon: Terminal },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Changelog", href: "/docs/changelog", hint: "What shipped recently", icon: History },
      { label: "Trust", href: "/company/trust", hint: "How sources are checked", icon: ShieldCheck },
      { label: "Status", href: "/status", hint: "Live service status", icon: Activity },
      { label: "Help centre", href: "/help", hint: "Answers and contact", icon: LifeBuoy },
    ],
  },
];

function developerHref(href: string, signedIn: boolean) {
  if (!signedIn && href === "/app/developers") return "/docs/keys";
  return toolHref(href, signedIn);
}

/** The featured card in the Developers menu. */
function DevelopersFeature({ signedIn, onPick }: { signedIn: boolean; onPick: () => void }) {
  return (
    <Link href={signedIn ? "/app/developers" : "/login?intent=start&next=%2Fapp%2Fdevelopers"} className={styles.feature} onClick={onPick}>
      <span className={styles.featureIcon}><KeyRound size={16} aria-hidden /></span>
      <strong>Free API key</strong>
      <small>Compare prices from your own code, or let an AI agent do it.</small>
      <code>POST /v1/prices</code>
      <span className={styles.featureCta}>{signedIn ? "Open developer tools" : "Get a key"} <ArrowRight size={13} aria-hidden /></span>
    </Link>
  );
}

/** The Developers menu: the same panel size as the other two, with every link visible at once. */
function DevelopersMenu({ signedIn, onPick }: { signedIn: boolean; onPick: () => void }) {
  return (
    <div className={`${styles.megaGrid} ${styles.megaGridDev}`}>
      <DevelopersFeature signedIn={signedIn} onPick={onPick} />
      <div className={styles.megaDev}>
        {DEVELOPER_GROUPS.map((group) => (
          <div key={group.title} className={styles.megaColumn}>
            <p className={styles.megaHeading}>{group.title}</p>
            <ul>
              {group.links.map((item) => (
                <li key={item.href}>
                  <Link href={developerHref(item.href, signedIn)} className={styles.menuLink} onClick={onPick}>
                    <span className={styles.menuIcon}><item.icon size={18} aria-hidden /></span>
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.hint}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

type GuideCountries = readonly Destination[] | Promise<readonly Destination[]>;

// Keep the animated container in the DOM and retain its contents after the
// first open so that closing transitions and the selected pane are preserved.
function MenuContents({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(false);
  useEffect(() => { if (active) setVisited(true); }, [active]);
  return active || visited ? children : null;
}

function GuideLinks({ countries, mobile, ...props }: {
  countries: GuideCountries; mobile?: boolean; signedIn: boolean; onPick: () => void;
}) {
  const Menu = mobile ? GuidesMobileGroups : GuidesMenu;
  return <Menu {...props} countries={"then" in countries ? use(countries) : countries} />;
}

/** `guideCountries`: where the Personal menu offers to send money, already limited to currencies Railor can price. */
export function MarketingNav({
  signedIn = false,
  guideCountries = [],
  overHero = false,
  belowBar = false,
}: {
  signedIn?: boolean;
  guideCountries?: GuideCountries;
  overHero?: boolean;
  /** A 40px strip sits above the page, so the floating bar starts under it. */
  belowBar?: boolean;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const workspace = workspaceForTool(pathname, search.toString());
  const next = workspace ? encodeURIComponent(workspace) : "";
  const login = next ? "/login?next=" + next : "/login";
  const signup = "/login?intent=start" + (next ? "&next=" + next : "");
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const header = useRef<HTMLElement>(null);
  const clicked = useRef<string | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => { setMobileOpen(false); setOpen(null); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!header.current?.contains(event.target as Node)) setOpen(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // The mobile sheet owns the screen while open (lock both html & body to prevent double scrollbars).
  useEffect(() => {
    if (!mobileOpen) return;
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, [mobileOpen]);

  const openMenu = (label: string) => {
    window.clearTimeout(closeTimer.current);
    if (open !== label) clicked.current = null;
    setOpen(label);
  };
  const closeSoon = () => { window.clearTimeout(closeTimer.current); closeTimer.current = window.setTimeout(() => setOpen(null), 120); };

  return (
    <header
      ref={header}
      className={styles.header}
      data-over-hero={overHero || undefined}
      data-below-bar={belowBar || undefined}
      data-scrolled={scrolled || mobileOpen || undefined}
      onKeyDown={(event) => { if (event.key === "Escape") {
        if (open) header.current?.querySelector<HTMLButtonElement>("button[aria-expanded=true]")?.focus();
        if (mobileOpen) header.current?.querySelector<HTMLButtonElement>('[aria-controls="mobile-menu"]')?.focus();
        setOpen(null);
        setMobileOpen(false);
      } }}
    >
      <nav className={styles.bar} aria-label="Main">
        <Link href="/" className={styles.brand} aria-label="Railor home">
          <RailorLogo height={38} priority />
        </Link>

        <ul className={styles.links} onMouseLeave={() => setHover(null)}>
          {LINKS.map((link) => "href" in link ? (
            <li key={link.label} onMouseEnter={() => setHover(link.label)}>
              <Link href={link.href} className={styles.link} aria-current={pathname === link.href || pathname.startsWith(`${link.href}/`) ? "page" : undefined}>
                {hover === link.label ? <motion.span layoutId="nav-hover" className={styles.hoverPill} transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0 }} /> : null}
                <span className={styles.linkText}>{link.label}</span>
              </Link>
            </li>
          ) : (
            <li key={link.label} className={styles.megaItem} onMouseEnter={() => { setHover(link.label); openMenu(link.label); }} onMouseLeave={closeSoon}
              onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(null); }}>
              <button
                type="button"
                className={styles.link}
                aria-expanded={open === link.label}
                aria-controls={"nav-" + link.mega}
                aria-current={link.mega === "tools" && pathname.startsWith("/tools/") ? "page" : undefined}
                onFocus={event => { if (event.currentTarget.matches(":focus-visible")) openMenu(link.label); }}
                onClick={() => {
                  if (open === link.label && clicked.current === link.label) setOpen(null);
                  else { openMenu(link.label); clicked.current = link.label; }
                }}
              >
                {hover === link.label || open === link.label ? <motion.span layoutId="nav-hover" className={styles.hoverPill} transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0 }} /> : null}
                <span className={styles.linkText}>{link.label}</span>
                <ChevronDown size={14} aria-hidden className={styles.chevron} data-open={open === link.label || undefined} />
              </button>
              <div className={styles.mega} id={"nav-" + link.mega} data-open={open === link.label || undefined} inert={open !== link.label}>
                <MenuContents active={!overHero || open === link.label}>
                  {link.mega === "personal" ? (
                    <Suspense fallback={null}>
                      <GuideLinks countries={guideCountries} signedIn={signedIn} onPick={() => setOpen(null)} />
                    </Suspense>
                  )
                  : link.mega === "business" ? <BusinessMenu signedIn={signedIn} onPick={() => setOpen(null)} />
                  : link.mega === "tools" ? <ToolsMenu onPick={() => setOpen(null)} />
                  : <DevelopersMenu signedIn={signedIn} onPick={() => setOpen(null)} />}
                </MenuContents>
              </div>
            </li>
          ))}
        </ul>

        <div className={styles.actions}>
          {signedIn ? (
            <Link href={workspace ?? "/app/prices"} className={`${styles.cta} press`} aria-label="Open Railor"><LayoutDashboard size={15} aria-hidden /><span className={styles.ctaLong}>Open Railor</span><span className={styles.ctaShort}>Railor</span></Link>
          ) : (
            <>
              <Link href={login} className={styles.signIn}>Sign in</Link>
              <Link prefetch={true} href={signup} className={`${styles.cta} press`}>
                Get started
              </Link>
            </>
          )}
          <button
            type="button"
            className={styles.menuButton}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((value) => !value)}
          >
            {mobileOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
        </div>
      </nav>

      <div id="mobile-menu" className={styles.sheet} data-open={mobileOpen || undefined} inert={!mobileOpen}>
        <MenuContents active={!overHero || mobileOpen}>
          <div className={styles.sheetInner}>
            {mobileOpen && <MobileTools onPick={() => setMobileOpen(false)} />}
            <ul className={styles.sheetLinks}>
              {LINKS.filter((link): link is { label: string; href: string } => "href" in link).map((link) => (
                <li key={link.href}><Link href={link.href} onClick={() => setMobileOpen(false)}>{link.label}<ArrowRight size={18} aria-hidden /></Link></li>
              ))}
              <li><Link href="/guides" onClick={() => setMobileOpen(false)}>All guides<ArrowRight size={18} aria-hidden /></Link></li>
            </ul>
            <Suspense fallback={null}>
              <GuideLinks mobile countries={guideCountries} signedIn={signedIn} onPick={() => setMobileOpen(false)} />
            </Suspense>
            <ProvidersMobileGroups signedIn={signedIn} onPick={() => setMobileOpen(false)} />
            <div className={styles.sheetGroup}>
              <p>Developers</p>
              <ul>
                {DEVELOPER_GROUPS.flatMap((group) => group.links).map((item) => (
                  <li key={item.href}><Link href={developerHref(item.href, signedIn)} onClick={() => setMobileOpen(false)}><item.icon size={16} aria-hidden />{item.label}</Link></li>
                ))}
              </ul>
            </div>
            <div className={styles.sheetActions}>
              {signedIn ? (
                <Link href={workspace ?? "/app/prices"} className={`${styles.cta} press`} onClick={() => setMobileOpen(false)}>Open Railor</Link>
              ) : (
                <>
                  <Link prefetch={true} href={signup} className={`${styles.cta} press`} onClick={() => setMobileOpen(false)}>Get started</Link>
                  <Link href={login} className={styles.sheetSecondary} onClick={() => setMobileOpen(false)}>Sign in</Link>
                </>
              )}
            </div>
          </div>
        </MenuContents>
      </div>

    </header>
  );
}
