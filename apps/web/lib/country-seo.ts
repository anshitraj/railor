import { COUNTRY_TERMS, REGION_TERMS } from "@railor/core";
import type { SeoPage } from "./seo-pages";

export interface CountrySeoEntry {
  code: string;
  name: string;
  currency: string;
  slug: string;
  from: string;
  regionLabel: string;
  updated: string;
}

const UPDATED = "2026-11-30";

function toSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function regionLabelFor(code: string): string {
  for (const region of REGION_TERMS) {
    if (region.countries.includes(code)) return region.label;
  }
  if (["US", "CA", "GB", "AU", "NZ"].includes(code)) return "Global English-speaking corridors";
  return "International corridors";
}

function localRailTips(entry: CountrySeoEntry): string[] {
  const { code, name, currency, regionLabel } = entry;
  if (code === "IN") {
    return [
      "Bank details needed: beneficiary name, 11-character IFSC code, and INR account number (or UPI ID where supported by transfer apps).",
      "Common payout rails: IMPS, NEFT, RTGS and UPI for rapid bank credits across Indian commercial and public-sector banks.",
    ];
  }
  if (regionLabel === "Europe") {
    return [
      currency === "EUR"
        ? `Bank details needed: beneficiary name and IBAN (plus BIC/SWIFT code when funded outside SEPA) for EUR transfers into ${name}.`
        : `Bank details needed: IBAN or local bank account number plus SWIFT/BIC code for ${currency} transfers into ${name}.`,
      currency === "EUR"
        ? "Common payout rails: SEPA Instant / SEPA Credit Transfer for euro accounts, or international SWIFT wires."
        : `Common payout rails: local ${currency} clearing networks via regional banks and transfer apps, or SWIFT for multi-currency accounts.`,
    ];
  }
  if (regionLabel === "GCC" || regionLabel === "MENA") {
    return [
      `Bank details needed: full beneficiary name, IBAN (${name} bank format), and branch SWIFT/BIC code.`,
      `Common payout rails: instant GCC/MENA bank credits, licensed exchange-house transfers and cash pickup partners paying ${currency}.`,
    ];
  }
  if (regionLabel === "Africa") {
    return [
      `Bank details needed: recipient bank account number + bank/branch code, OR registered mobile-money wallet number (${currency}).`,
      `Common payout rails: local bank deposits, instant mobile-money wallets (such as M-Pesa, Airtel Money, MTN MoMo or EcoCash where supported) and cash collection.`,
    ];
  }
  if (regionLabel === "LATAM") {
    return [
      `Bank details needed: recipient account details or local routing ID (CLABE in Mexico, PIX/CPF in Brazil, CCI in Peru, CBU/CVU in Argentina) for ${currency}.`,
      `Common payout rails: instant local bank rails, fintech USD/multi-currency accounts and cash pickup networks.`,
    ];
  }
  return [
    `Bank details needed: full account holder name, local routing/bank code (sort code, transit number, BSB or branch code) and account number for ${name}.`,
    `Common payout rails: local domestic clearing networks for specialist transfer apps, or SWIFT wires for traditional banks sending ${currency}.`,
  ];
}

export const COUNTRY_SEO_PAGES: readonly CountrySeoEntry[] = COUNTRY_TERMS.map((c) => ({
  code: c.code,
  name: c.name,
  currency: c.defaultCurrency,
  slug: toSlug(c.name),
  from: c.code === "US" ? "GBP" : "USD",
  regionLabel: regionLabelFor(c.code),
  updated: UPDATED,
}));

const BY_SLUG = new Map(COUNTRY_SEO_PAGES.map((item) => [item.slug, item]));
const BY_CODE = new Map(COUNTRY_SEO_PAGES.map((item) => [item.code, item]));

export function countrySeoBySlug(slug: string): CountrySeoEntry | undefined {
  return BY_SLUG.get(slug.toLowerCase());
}

export function countrySeoByCode(code: string): CountrySeoEntry | undefined {
  return BY_CODE.get(code.toUpperCase());
}

export function countrySeoPath(slug: string): `/send-money/${string}` {
  return `/send-money/${slug}`;
}

export function countrySeoHrefByCode(code: string): `/send-money/${string}` | null {
  const entry = countrySeoByCode(code);
  return entry ? countrySeoPath(entry.slug) : null;
}

export function buildCountrySeoPage(entry: CountrySeoEntry): SeoPage {
  const { code, name, currency, slug, from, regionLabel, updated } = entry;
  const fullTitle = `Send Money to ${name}: Live ${from} to ${currency} Rates`;
  const title = fullTitle.length <= 70 ? fullTitle : `Send Money to ${name}: ${from} to ${currency}`;
  const description = `Compare live ${from} to ${currency} exchange rates, transfer fees and payout speeds for sending money to ${name}. Every price shows its source.`;
  const compareHref = `/prices?from=${from}&to=${currency}&amount=1000&destinationCountry=${code}&direction=send`;

  const peers = COUNTRY_SEO_PAGES.filter((p) => p.code !== code && p.regionLabel === regionLabel).slice(0, 2);
  const related = [
    ...peers.map((p) => ({
      href: countrySeoPath(p.slug),
      label: `Send money to ${p.name} (${p.currency})`,
      note: `Live ${p.from} to ${p.currency} comparison.`,
    })),
    { href: "/guides/countries", label: "All 109 destination countries", note: "Browse every corridor Railor tracks." },
    { href: "/compare-payment-providers", label: "How Railor compares providers", note: "Pricing sources, partial vs live labels." },
  ];

  return {
    id: slug as SeoPage["id"],
    path: countrySeoPath(slug),
    title,
    description: description.length <= 160 ? description : `Compare ${from} to ${currency} transfer rates, fees and payout speeds for ${name}, with sources on every quote.`,
    eyebrow: `Send money to ${name}`,
    h1: `Send money to ${name}: live ${from} to ${currency} rates & fees`,
    intro: [
      `When sending money to ${name} (${currency}), the headline rate on a bank website rarely tells the full story. Compare what actually lands in ${currency} after transfer fees, exchange-rate spreads and local payout charges.`,
    ],
    updated,
    cta: {
      label: `Compare ${from} to ${currency} with your amount`,
      href: compareHref,
      hint: `Switch sending currency, amount and payment method anytime.`,
    },
    sections: [
      {
        id: "details-and-rails",
        heading: `What you need to send ${currency} to ${name}`,
        items: localRailTips(entry),
      },
      {
        id: "cost-check",
        heading: `How to check the real cost of transferring to ${name}`,
        items: [
          `Compare net ${currency} delivered against the live mid-market rate, not just the advertised transfer fee.`,
          "Check whether the provider quote is a live public calculator, an account quote, or a partial published fee schedule (where FX spread is extra).",
          "Watch out for one-time first-transfer promotions: Railor marks these with a Special offer badge so repeat transfer costs stay clear.",
          "Confirm delivery timing and recipient verification rules before paying.",
        ],
      },
    ],
    faq: [
      {
        q: `What currency does ${name} receive?`,
        a: `${name} uses ${currency} for domestic bank and wallet settlements. Some banks and multi-currency apps can also hold major foreign currencies such as USD or EUR.`,
      },
      {
        q: `What is the cheapest way to send money to ${name}?`,
        a: `The lowest-cost option depends on your sending currency, amount and payment method (local bank transfer, debit card or SWIFT wire). The live table on this page ranks available providers by net ${currency} delivered.`,
      },
      {
        q: `How long do money transfers to ${name} take?`,
        a: "Local-rail transfer apps and mobile wallets often credit in minutes to 1 business day, while international SWIFT bank wires typically take 1 to 3 working days.",
      },
      {
        q: `Does Railor process transfers to ${name}?`,
        a: "No. Railor is an independent comparison platform and never holds funds. Choose the provider that fits your route and complete your transfer on their site or app.",
      },
    ],
    related,
  };
}
