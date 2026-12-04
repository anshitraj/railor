"use client";

import type { ReactNode } from "react";
import { Globe, Landmark } from "lucide-react";
import logoManifest from "../../../lib/provider-logo-manifest.json";
import { providerSite } from "../../../lib/provider-sites";
import type { AnswerOption } from "../../../lib/agent/engine";
import type { PublicEvidence } from "../../../lib/agent/evidence";
import { RailorMark } from "../../brand";
import { ProviderLogo } from "../provider-logo";

const LOCAL_SLUGS = new Set(Object.keys(logoManifest));

function isKnownProviderSlug(slug: string): boolean {
  return LOCAL_SLUGS.has(slug) || providerSite(slug) !== null;
}

/** Domain or text tokens mapped to Railor provider slugs (covers local manifest + provider-sites.ts). */
const PROVIDER_ALIASES: Array<[RegExp, string, string]> = [
  [/\b(wise|transferwise)\b/i, "wise", "Wise"],
  [/\bskydo\b/i, "skydo", "Skydo"],
  [/\bpayoneer\b/i, "payoneer", "Payoneer"],
  [/\bxflow(?:pay)?\b/i, "xflow", "Xflow"],
  [/\bdashx\b/i, "dashx", "DashX"],
  [/\binfinity(?:app)?\b/i, "infinity", "Infinity"],
  [/\bzendt(?:payments)?\b/i, "zendt", "Zendt"],
  [/\bdodo[\s-]?payments?\b/i, "dodo-payments", "Dodo Payments"],
  [/\bzoltmoney\b/i, "zoltmoney", "ZoltMoney"],
  [/\bairwallex\b/i, "airwallex", "Airwallex"],
  [/\bremitly\b/i, "remitly", "Remitly"],
  [/\brevolut\b/i, "revolut", "Revolut"],
  [/\bpaypal\b/i, "paypal", "PayPal"],
  [/\bstripe\b/i, "stripe", "Stripe"],
  [/\brazorpay\b/i, "razorpay", "Razorpay"],
  [/\binstarem\b/i, "instarem", "Instarem"],
  [/\bofx\b/i, "ofx", "OFX"],
  [/\btaptap[\s-]?send\b/i, "taptap-send", "TapTap Send"],
  [/\bbriskpe\b/i, "briskpe", "BriskPE"],
  [/\bmulya\b/i, "mulya", "Mulya"],
  [/\bsalt(?:\.pe|\s+app)?\b/i, "salt", "Salt"],
  [/\bwinvesta\b/i, "winvesta", "Winvesta"],
  [/\bkarbon(?:card)?\b/i, "karbon", "Karbon"],
  [/\bpayglocal\b/i, "payglocal", "PayGlocal"],
  [/\bpingpong(?:x)?\b/i, "pingpong", "PingPong"],
  [/\bcashfree\b/i, "cashfree", "Cashfree"],
  [/\bmercury\b/i, "mercury", "Mercury"],
  [/\brefrens\b/i, "refrens", "Refrens"],
  [/\bhiwipay\b/i, "hiwipay", "HiWiPay"],
  [/\beximpe\b/i, "eximpe", "EximPe"],
  [/\bcopperx\b/i, "copperx", "CopperX"],
  [/\bhopremit\b|\bmoneyhop\b/i, "hopremit", "HopRemit"],
  [/\bbookmyforex\b/i, "bookmyforex", "BookMyForex"],
  [/\btransfi\b/i, "transfi", "TransFi"],
  [/\bworldfirst\b/i, "worldfirst", "WorldFirst"],
  [/\btransfergo\b/i, "transfergo", "TransferGo"],
  [/\bpaysend\b/i, "paysend", "Paysend"],
  [/\borbitremit\b/i, "orbitremit", "OrbitRemit"],
  [/\bprofee\b/i, "profee", "Profee"],
  [/\bsokin\b/i, "sokin", "Sokin"],
  [/\baspire\b/i, "aspire", "Aspire"],
  [/\bstatrys\b/i, "statrys", "Statrys"],
  [/\bcurrenxie\b/i, "currenxie", "Currenxie"],
  [/\belevate[\s-]?pay\b/i, "elevate-pay", "Elevate Pay"],
  [/\bnsave\b/i, "nsave", "nsave"],
  [/\bpriyo[\s-]?pay\b/i, "priyo-pay", "Priyo Pay"],
  [/\bcenoa\b/i, "cenoa", "Cenoa"],
  [/\bwestern[\s-]?union\b/i, "western-union", "Western Union"],
  [/\bmoneygram\b/i, "moneygram", "MoneyGram"],
  [/\bworld[\s-]?remit\b/i, "worldremit", "WorldRemit"],
  [/\bria(?:\s+money)?\b/i, "ria", "Ria"],
  [/\bxoom\b/i, "xoom", "Xoom"],
  [/\bxe\.com\b|\bxe\s+(?:money|transfer|currency)\b/i, "xe", "XE"],
  [/\bhdfc\b/i, "hdfc-bank", "HDFC Bank"],
  [/\bicici\b/i, "icici-bank", "ICICI Bank"],
  [/\bidfc\b/i, "idfc-first-bank", "IDFC FIRST Bank"],
  [/\b(?:sbi|state\s+bank\s+of\s+india)\b/i, "state-bank-of-india", "SBI"],
  [/\bcanara\b/i, "canara-bank", "Canara Bank"],
  [/\bcoindcx\b/i, "coindcx", "CoinDCX"],
  [/\bwazirx\b/i, "wazirx", "WazirX"],
  [/\bmudrex\b/i, "mudrex", "Mudrex"],
  [/\bgiottus\b/i, "giottus", "Giottus"],
  [/\bzebpay\b/i, "zebpay", "ZebPay"],
  [/\bcoinswitch\b/i, "coinswitch", "CoinSwitch"],
  [/\bkoinbx\b/i, "koinbx", "KoinBX"],
  [/\bsuncrypto\b/i, "suncrypto", "SunCrypto"],
  [/\bflitpay\b/i, "flitpay", "Flitpay"],
  [/\bcircle\b/i, "circle", "Circle"],
  [/\btether\b/i, "tether", "Tether"],
  [/\bcoinbase\b/i, "coinbase", "Coinbase"],
  [/\buniswap\b/i, "uniswap", "Uniswap"],
  [/\bxerof\b/i, "xerof", "XEROF"],
  [/\bledgerpe\b|\bsettle\s+by\s+ledgerpe\b/i, "ledgerpe", "LedgerPe"],
  [/\bcleartax\b/i, "cleartax", "ClearTax"],
  [/\bincometax\b/i, "incometax", "Income Tax India"],
  [/\bkoinx\b/i, "koinx", "KoinX"],
  [/\bkoinly\b/i, "koinly", "Koinly"],
  [/\blemfi\b/i, "lemfi", "LemFi"],
  [/\bsendwave\b/i, "sendwave", "Sendwave"],
  [/\bnala\b/i, "nala", "NALA"],
  [/\bclickpesa\b/i, "clickpesa", "ClickPesa"],
  [/\btriple[\s-]?a\b/i, "triple-a", "Triple-A"],
  [/\bglobal66\b/i, "global66", "Global66"],
  [/\baspora\b/i, "aspora", "Aspora"],
  [/\bcareem\b/i, "careem-pay", "Careem Pay"],
  [/\bbotim\b/i, "botim", "Botim"],
  [/\batlantic[\s-]?money\b/i, "atlantic-money", "Atlantic Money"],
  [/\bcurrencyfair\b/i, "currencyfair", "CurrencyFair"],
  [/\bremitbee\b/i, "remitbee", "Remitbee"],
  [/\bnium\b/i, "nium", "Nium"],
  [/\bbridge(?:\.xyz)?\b/i, "bridge", "Bridge"],
  [/\bmoonpay\b/i, "moonpay", "MoonPay"],
  [/\btransak\b/i, "transak", "Transak"],
  [/\bpaxos\b/i, "paxos", "Paxos"],
  [/\bbitso\b/i, "bitso", "Bitso"],
  [/\bflutterwave\b/i, "flutterwave", "Flutterwave"],
  [/\bdlocal\b/i, "dlocal", "dLocal"],
  [/\bpayzoll\b/i, "payzoll", "Payzoll"],
  [/\btazapay\b/i, "tazapay", "Tazapay"],
  [/\bthunes\b/i, "thunes", "Thunes"],
  [/\bcurrencycloud\b/i, "currencycloud", "Currencycloud"],
  [/\bcheckout\.com\b/i, "checkout-com", "Checkout.com"],
  [/\bdisburz\b/i, "disburz", "Disburz"],
  [/\bblindpay\b/i, "blindpay", "BlindPay"],
];

export type SourceVisual =
  | { key: string; kind: "provider"; slug: string; label: string }
  | { key: string; kind: "railor"; label: string }
  | { key: string; kind: "reddit"; label: string }
  | { key: string; kind: "trustpilot"; label: string }
  | { key: string; kind: "quora"; label: string }
  | { key: string; kind: "regulator"; label: string }
  | { key: string; kind: "domain"; domain: string; label: string; color: string };

const DOMAIN_PALETTE = [
  "#2563eb",
  "#7c3aed",
  "#0891b2",
  "#059669",
  "#d97706",
  "#db2777",
  "#4f46e5",
  "#0d9488",
];

function colorForDomain(domain: string): string {
  let hash = 0;
  for (let i = 0; i < domain.length; i += 1) {
    hash = (hash * 31 + domain.charCodeAt(i)) >>> 0;
  }
  return DOMAIN_PALETTE[hash % DOMAIN_PALETTE.length]!;
}

export function extractHostname(url: string | null | undefined): string | null {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Matches a provider name, slug, URL, or tool text to a Railor provider slug and official website. */
export function resolveProviderSlug(
  text: string,
  hintSlug?: string | null,
): { slug: string; label: string; site: string | null } | null {
  const cleanHint = hintSlug?.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  if (cleanHint && isKnownProviderSlug(cleanHint)) {
    const alias = PROVIDER_ALIASES.find(([, slug]) => slug === cleanHint);
    return { slug: cleanHint, label: alias ? alias[2] : text.trim() || cleanHint, site: providerSite(cleanHint) };
  }

  const normalized = text.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  if (normalized && isKnownProviderSlug(normalized)) {
    const alias = PROVIDER_ALIASES.find(([, slug]) => slug === normalized);
    return { slug: normalized, label: alias ? alias[2] : text.trim(), site: providerSite(normalized) };
  }

  for (const [pattern, slug, label] of PROVIDER_ALIASES) {
    if (isKnownProviderSlug(slug) && pattern.test(text)) {
      return { slug, label, site: providerSite(slug) };
    }
  }
  return null;
}

/** Maps a live PublicEvidence item to its visual badge (provider logo, Reddit, Railor, regulator, or domain). */
export function resolveSourceVisual(item: Pick<PublicEvidence, "kind" | "title" | "url">): SourceVisual {
  const host = extractHostname(item.url);

  if (host?.includes("reddit.com") || /\br\/[a-z0-9_]+/i.test(item.title) || item.kind === "community") {
    if (host?.includes("trustpilot.")) return { key: "brand:trustpilot", kind: "trustpilot", label: "Trustpilot" };
    if (host?.includes("quora.")) return { key: "brand:quora", kind: "quora", label: "Quora" };
    return { key: "brand:reddit", kind: "reddit", label: "Reddit" };
  }

  if (host?.includes("trustpilot.")) return { key: "brand:trustpilot", kind: "trustpilot", label: "Trustpilot" };
  if (host?.includes("quora.")) return { key: "brand:quora", kind: "quora", label: "Quora" };

  const provider = resolveProviderSlug(host ? `${host} ${item.title}` : item.title);
  if (provider) {
    return { key: `provider:${provider.slug}`, kind: "provider", slug: provider.slug, label: provider.label };
  }

  if (item.kind === "railor" || item.url?.startsWith("/app/")) {
    return { key: "brand:railor", kind: "railor", label: "Railor" };
  }

  if (host && (/\b(rbi\.org\.in|gov\.in|irs\.gov|fca\.org\.uk|fincen\.gov|mas\.gov\.sg)\b/i.test(host) || /\.gov(\.[a-z]{2})?$/i.test(host))) {
    return { key: `regulator:${host}`, kind: "regulator", label: host };
  }

  if (host) {
    return { key: `domain:${host}`, kind: "domain", domain: host, label: host, color: colorForDomain(host) };
  }

  return { key: "brand:railor", kind: "railor", label: "Railor" };
}

/** Extracts immediate visual logos from live tool-call labels (even before evidence returns). */
export function extractToolSourceVisuals(labels: string[]): SourceVisual[] {
  const seen = new Map<string, SourceVisual>();
  const add = (visual: SourceVisual) => {
    if (!seen.has(visual.key)) seen.set(visual.key, visual);
  };

  for (const label of labels) {
    if (/reddit/i.test(label)) add({ key: "brand:reddit", kind: "reddit", label: "Reddit" });
    if (/trustpilot/i.test(label)) add({ key: "brand:trustpilot", kind: "trustpilot", label: "Trustpilot" });
    if (/quora/i.test(label)) add({ key: "brand:quora", kind: "quora", label: "Quora" });

    let matchedProvider = false;
    for (const [pattern, slug, name] of PROVIDER_ALIASES) {
      if (isKnownProviderSlug(slug) && pattern.test(label)) {
        add({ key: `provider:${slug}`, kind: "provider", slug, label: name });
        matchedProvider = true;
      }
    }

    if (!matchedProvider && /\brailor\b/i.test(label)) {
      add({ key: "brand:railor", kind: "railor", label: "Railor" });
    }
  }

  return [...seen.values()];
}

/** Combines evidence items + live tool labels into a deduplicated visual badge list. */
export function collectSourceVisuals(items: Array<Pick<PublicEvidence, "kind" | "title" | "url">>, toolLabels: string[] = []): SourceVisual[] {
  const seen = new Map<string, SourceVisual>();
  for (const item of items) {
    const visual = resolveSourceVisual(item);
    if (!seen.has(visual.key)) seen.set(visual.key, visual);
  }
  for (const visual of extractToolSourceVisuals(toolLabels)) {
    if (!seen.has(visual.key)) seen.set(visual.key, visual);
  }
  return [...seen.values()];
}

export interface ParsedOptionFees {
  feeLabel: string;
  fxLabel: string | null;
  taxLabel: string | null;
}

/**
 * Separates structured or legacy combined `cost` strings (e.g.
 * "$8.50 USD (0.5% total cost, GST included, 0% FX margin)") into clean,
 * scannable Fee / FX / Tax pills without altering or fabricating any figure.
 */
export function splitOptionFees(option: Pick<AnswerOption, "fee" | "fxRate" | "taxNote" | "cost">): ParsedOptionFees {
  if (option.fee || option.fxRate || option.taxNote) {
    return {
      feeLabel: option.fee ?? option.cost ?? "—",
      fxLabel: option.fxRate ?? null,
      taxLabel: option.taxNote ?? null,
    };
  }

  const raw = option.cost?.trim();
  if (!raw) return { feeLabel: "—", fxLabel: null, taxLabel: null };

  const match = raw.match(/^([^(]+?)\s*\(([^)]+)\)$/);
  if (!match) return { feeLabel: raw, fxLabel: null, taxLabel: null };

  const lead = match[1]!.trim();
  const parts = match[2]!.split(/\s*[,;·]\s*/).map((p) => p.trim()).filter(Boolean);
  const feeExtras: string[] = [];
  const fxParts: string[] = [];
  const taxParts: string[] = [];

  for (const part of parts) {
    if (/\bfx\b|exchange\s*rate|mid-?market|markup|spread/i.test(part)) fxParts.push(part);
    else if (/\bgst\b|\btax\b|\bfira\b|\bfirc\b|\btds\b|\bswift\b|wire/i.test(part)) taxParts.push(part);
    else feeExtras.push(part);
  }

  return {
    feeLabel: feeExtras.length ? `${lead} (${feeExtras.join(", ")})` : lead,
    fxLabel: fxParts.length ? fxParts.join(" · ") : null,
    taxLabel: taxParts.length ? taxParts.join(" · ") : null,
  };
}

export function RedditMark({ size = 18 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        background: "#ff4500",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "999px",
        flexShrink: 0,
      }}
    >
      <svg width={Math.round(size * 0.68)} height={Math.round(size * 0.68)} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="13.8" r="6.2" fill="#fff" />
        <circle cx="6.2" cy="12.1" r="1.9" fill="#fff" />
        <circle cx="17.8" cy="12.1" r="1.9" fill="#fff" />
        <circle cx="9.6" cy="13.2" r="1.15" fill="#ff4500" />
        <circle cx="14.4" cy="13.2" r="1.15" fill="#ff4500" />
        <path d="M9.6 16.3c.7.6 1.5.9 2.4.9s1.7-.3 2.4-.9" stroke="#ff4500" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M12.2 7.6l1.3-3.4 3.1.7" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="17.8" cy="5.2" r="1.4" fill="#fff" />
      </svg>
    </span>
  );
}

function TrustpilotMark({ size = 18 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        background: "#00b67a",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "999px",
        flexShrink: 0,
      }}
    >
      <svg width={Math.round(size * 0.62)} height={Math.round(size * 0.62)} viewBox="0 0 24 24" fill="#fff">
        <path d="M12 2.4l2.9 6.2 6.8.9-5 4.7 1.3 6.7L12 17.6 6 20.9l1.3-6.7-5-4.7 6.8-.9L12 2.4z" />
      </svg>
    </span>
  );
}

function QuoraMark({ size = 18 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        background: "#b92b27",
        color: "#fff",
        fontSize: Math.round(size * 0.56),
        fontWeight: 800,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "999px",
        flexShrink: 0,
        lineHeight: 1,
      }}
    >
      Q
    </span>
  );
}

export function SourceAvatar({ visual, size = 20, className = "" }: { visual: SourceVisual; size?: number; className?: string }) {
  const ringStyle = {
    width: size,
    height: size,
    borderRadius: "999px",
    overflow: "hidden",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  };

  let inner: ReactNode;
  if (visual.kind === "provider") {
    inner = <ProviderLogo slug={visual.slug} name={visual.label} size={size} className="!rounded-full !ring-0" />;
  } else if (visual.kind === "reddit") {
    inner = <RedditMark size={size} />;
  } else if (visual.kind === "trustpilot") {
    inner = <TrustpilotMark size={size} />;
  } else if (visual.kind === "quora") {
    inner = <QuoraMark size={size} />;
  } else if (visual.kind === "railor") {
    inner = (
      <span style={{ ...ringStyle, background: "#141418", border: "1px solid rgba(255,255,255,0.16)" }}>
        <RailorMark size={Math.round(size * 0.72)} />
      </span>
    );
  } else if (visual.kind === "regulator") {
    inner = (
      <span style={{ ...ringStyle, background: "#1d4ed8", color: "#fff" }}>
        <Landmark size={Math.round(size * 0.56)} aria-hidden />
      </span>
    );
  } else {
    const letter = visual.domain.replace(/^www\./, "").charAt(0).toUpperCase() || "W";
    inner = (
      <span
        style={{
          ...ringStyle,
          background: visual.color,
          color: "#fff",
          fontSize: Math.round(size * 0.5),
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        {letter}
      </span>
    );
  }

  return (
    <span className={className} title={visual.label} aria-label={visual.label} style={ringStyle}>
      {inner}
    </span>
  );
}

export function SourceLogoStack({
  visuals,
  max = 5,
  size = 20,
  className = "",
}: {
  visuals: SourceVisual[];
  max?: number;
  size?: number;
  className?: string;
}) {
  const shown = visuals.slice(0, max);
  if (!shown.length) {
    return (
      <span
        aria-hidden
        style={{
          width: size,
          height: size,
          borderRadius: "999px",
          background: "rgba(255,255,255,0.08)",
          border: "1px solid rgba(255,255,255,0.14)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color: "rgba(255,255,255,0.65)",
        }}
      >
        <Globe size={Math.round(size * 0.58)} />
      </span>
    );
  }

  return (
    <span className={className} style={{ display: "inline-flex", alignItems: "center" }}>
      {shown.map((visual, index) => (
        <span
          key={visual.key}
          title={visual.label}
          style={{
            marginLeft: index === 0 ? 0 : -Math.round(size * 0.28),
            zIndex: shown.length - index,
            borderRadius: "999px",
            boxShadow: "0 0 0 2px #121318",
            display: "inline-flex",
          }}
        >
          <SourceAvatar visual={visual} size={size} />
        </span>
      ))}
    </span>
  );
}
