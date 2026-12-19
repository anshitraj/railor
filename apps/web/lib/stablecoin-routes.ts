/**
 * Stablecoin routes, built only from first-party sources (re-read 2026-11-18):
 *   tokens    — Circle's USDC and EURC contract lists; Tether's supported protocols
 *   swaps     — Uniswap's documented prefill link; Titan's swap app on Solana
 *   off-ramps — DashX's stablecoin collections (Polygon/Base/Arbitrum/Solana, verified
 *               2026-12-03); Xflow's stablecoin collections; XEROF's Ethereum-funded INR payouts
 *               (read rendered on 2026-11-18); Tether and Circle issuer redemption. The Indian
 *               exchanges that sell USDT or USDC for INR are priced separately (india-exchanges.ts).
 *
 * Railor never converts a stablecoin at 1:1 itself. USDT, USDC and EURC each
 * trade at their own market price; redemption at par is a product of the
 * issuer, open only to verified accounts with their own fees and minimums.
 * Funds, keys, conversion and settlement stay with the provider.
 */
export type Stablecoin = "USDT" | "USDC";
export type SwapAsset = Stablecoin | "EURC";
export const SWAP_ASSETS: readonly SwapAsset[] = ["USDT", "USDC", "EURC"];
export function isSwapAsset(value: string): value is SwapAsset {
  return value === "USDT" || value === "USDC" || value === "EURC";
}
export type StablecoinProfile = "personal" | "freelancer" | "business";
export type Network = "ethereum" | "base" | "arbitrum" | "optimism" | "polygon" | "avalanche" | "bnb" | "arc" | "solana" | "tron" | "ton" | "aptos";
export const CASH_OUT_CURRENCIES = {
  EUR: { name: "Euro", flag: "EU" },
  USD: { name: "US dollar", flag: "US" },
  GBP: { name: "British pound", flag: "GB" },
  CAD: { name: "Canadian dollar", flag: "CA" },
  AUD: { name: "Australian dollar", flag: "AU" },
  CHF: { name: "Swiss franc", flag: "CH" },
  PLN: { name: "Polish złoty", flag: "PL" },
  JPY: { name: "Japanese yen", flag: "JP" },
  SGD: { name: "Singapore dollar", flag: "SG" },
  NZD: { name: "New Zealand dollar", flag: "NZ" },
  AED: { name: "UAE dirham", flag: "AE" },
  SAR: { name: "Saudi riyal", flag: "SA" },
  ZAR: { name: "South African rand", flag: "ZA" },
  NGN: { name: "Nigerian naira", flag: "NG" },
  TRY: { name: "Turkish lira", flag: "TR" },
  KRW: { name: "South Korean won", flag: "KR" },
  TWD: { name: "New Taiwan dollar", flag: "TW" },
  IDR: { name: "Indonesian rupiah", flag: "ID" },
  THB: { name: "Thai baht", flag: "TH" },
  ARS: { name: "Argentine peso", flag: "AR" },
  PEN: { name: "Peruvian sol", flag: "PE" },
  CLP: { name: "Chilean peso", flag: "CL" },
} as const;
export type CashOutCurrency = keyof typeof CASH_OUT_CURRENCIES;
export const CASH_PICKUP_CURRENCIES = {
  MXN: { name: "Mexican peso", flag: "MX" },
  BRL: { name: "Brazilian real", flag: "BR" },
  COP: { name: "Colombian peso", flag: "CO" },
  PHP: { name: "Philippine peso", flag: "PH" },
} as const;
export type CashPickupCurrency = keyof typeof CASH_PICKUP_CURRENCIES;
export type ExchangeCashOutCurrency = CashOutCurrency | CashPickupCurrency;
export type Destination = "INR" | CashOutCurrency | CashPickupCurrency | SwapAsset;
export const DESTINATIONS: Destination[] = ["INR", ...Object.keys(CASH_OUT_CURRENCIES) as CashOutCurrency[], ...Object.keys(CASH_PICKUP_CURRENCIES) as CashPickupCurrency[], "EURC", "USDC", "USDT"];

export function isCashOutCurrency(value: string): value is CashOutCurrency {
  return Object.hasOwn(CASH_OUT_CURRENCIES, value);
}

export function isCashPickupCurrency(value: string): value is CashPickupCurrency {
  return Object.hasOwn(CASH_PICKUP_CURRENCIES, value);
}

export function isExchangeCashOutCurrency(value: string): value is ExchangeCashOutCurrency {
  return isCashOutCurrency(value) || isCashPickupCurrency(value);
}

export const STABLECOIN_CHECKED = "2026-11-19";

/** Every network Railor shows, in picker order. A token is only offered where its issuer lists it. */
export const NETWORKS: Record<Network, { label: string; family: "evm" | "solana" | "tron" | "other"; color: string; uniswap?: string }> = {
  ethereum: { label: "Ethereum", family: "evm", color: "#627eea", uniswap: "ethereum" },
  base: { label: "Base", family: "evm", color: "#0052ff", uniswap: "base" },
  arbitrum: { label: "Arbitrum", family: "evm", color: "#28a0f0", uniswap: "arbitrum" },
  optimism: { label: "OP Mainnet", family: "evm", color: "#ff0420", uniswap: "optimism" },
  polygon: { label: "Polygon", family: "evm", color: "#8247e5", uniswap: "polygon" },
  avalanche: { label: "Avalanche", family: "evm", color: "#e84142", uniswap: "avalanche" },
  bnb: { label: "BNB Chain", family: "evm", color: "#f0b90b", uniswap: "bnb" },
  arc: { label: "Arc", family: "evm", color: "#1a1a1a" },
  solana: { label: "Solana", family: "solana", color: "#14f195" },
  tron: { label: "Tron", family: "tron", color: "#eb0029" },
  ton: { label: "TON", family: "other", color: "#0098ea" },
  aptos: { label: "Aptos", family: "other", color: "#2ed8a7" },
};
export const ALL_NETWORKS = Object.keys(NETWORKS) as Network[];

/** Issuer-published addresses (Tether's supported protocols; Circle's USDC and EURC lists). A token missing here is not offered on that network. */
export const TOKENS: Record<Stablecoin | "EURC", { issuer: string; source: string; addresses: Partial<Record<Network, string>> }> = {
  USDT: {
    issuer: "Tether",
    source: "https://tether.to/en/supported-protocols/",
    addresses: {
      ethereum: "0xdac17f958d2ee523a2206206994597c13d831ec7",
      avalanche: "0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7",
      solana: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
      tron: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
      ton: "EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs",
      aptos: "0xf73e887a8754f540ee6e1a93bdc6dde2af69fc7ca5de32013e89dd44244473cb",
    },
  },
  USDC: {
    issuer: "Circle",
    source: "https://developers.circle.com/stablecoins/usdc-contract-addresses",
    addresses: {
      ethereum: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      base: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      arbitrum: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      optimism: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
      polygon: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      avalanche: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E",
      arc: "0x3600000000000000000000000000000000000000",
      solana: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      aptos: "0xbae207659db88bea0cbead6da0ed00aac12edcdda169e591cd41c94180b46f3b",
    },
  },
  EURC: {
    issuer: "Circle",
    source: "https://developers.circle.com/stablecoins/eurc-contract-addresses",
    addresses: {
      ethereum: "0x1aBaEA1f7C830bD89Acc67eC4af516284b1bC33c",
      base: "0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42",
      avalanche: "0xC891EB4cbdEFf6e073e859e987815Ed1505c2ACD",
      arc: "0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1",
      solana: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
    },
  },
};

/**
 * Canonical L2 contracts for DEX swap routing on EVM chains where Tether does not list a legacy
 * native issuance in `TOKENS.USDT` (Arbitrum USDT0, OP Mainnet USDT, Polygon PoS USDT).
 * Kept separate from `TOKENS` so issuer-native deposit/off-ramp lists remain exact.
 */
export const CANONICAL_SWAP_ADDRESSES: Partial<Record<SwapAsset, Partial<Record<Network, string>>>> = {
  USDT: {
    arbitrum: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
    optimism: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58",
    polygon: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
  },
};

export function swapTokenAddress(asset: SwapAsset, network: Network): string | undefined {
  return TOKENS[asset]?.addresses[network] ?? CANONICAL_SWAP_ADDRESSES[asset]?.[network];
}

/** Why a token isn't offered on a network, in the issuer's terms. */
export function notIssuedReason(asset: Stablecoin, network: Network): string {
  const label = NETWORKS[network].label;
  const issued = networksFor(asset).map((value) => NETWORKS[value].label).join(", ");
  if (asset === "USDT" && (network === "bnb" || network === "polygon" || network === "arbitrum" || network === "base" || network === "optimism"))
    return `Tether doesn’t issue USDT on ${label}. USDT there is a bridged copy, not Tether’s own token. Tether issues it on ${issued}.`;
  if (asset === "USDC" && network === "bnb") return `Circle doesn’t issue USDC on BNB Chain; tokens there are bridged copies. Circle issues it on ${issued}.`;
  return `${TOKENS[asset].issuer} doesn’t list ${asset} on ${label}. It does on ${issued}.`;
}

/** Normalizes a URL or onboarding profile into one of the three stablecoin user profiles. */
export function parseStablecoinProfile(value: string | undefined | null, fallback: StablecoinProfile = "personal"): StablecoinProfile {
  const normalized = value?.toLowerCase();
  if (normalized === "business") return "business";
  if (normalized === "freelancer" || normalized === "sole_proprietor") return "freelancer";
  if (normalized === "personal") return "personal";
  return fallback;
}

/** The stablecoin view's starting state from the URL; anything unexpected falls back to a default. */
export function stablecoinInitial(
  params: Record<string, string | undefined>,
  defaultProfile: StablecoinProfile = "personal",
): { asset: Stablecoin; network: Network | null; destination: Destination; amount: number; profile: StablecoinProfile } {
  const asset: Stablecoin = params.asset?.toUpperCase() === "USDC" ? "USDC" : "USDT";
  const network = params.network && Object.hasOwn(NETWORKS, params.network) ? (params.network as Network) : null;
  const target = params.dest?.toUpperCase() ?? "INR";
  const destination: Destination = isSwapAsset(target) || isCashOutCurrency(target) || isCashPickupCurrency(target) ? target : "INR";
  const amount = Math.min(10_000_000, Math.max(0, Number(params.amount) || 1_000));
  const profile = parseStablecoinProfile(params.profile, defaultProfile);
  return { asset, network, destination, amount, profile };
}

export function networksFor(asset: Stablecoin): Network[] {
  return (Object.keys(NETWORKS) as Network[]).filter((network) => TOKENS[asset].addresses[network]);
}

export type SwapOption =
  | { kind: "uniswap"; name: "Uniswap"; url: string; network: Network; prefilled: true }
  | { kind: "titan"; name: "Titan"; url: string; network: "solana"; prefilled: false; mints: { from: string; to: string } }
  | { kind: "none"; reason: string };

/**
 * Where to swap between stablecoins (USDT, USDC, EURC) on the network they're already on.
 * Uniswap documents prefill parameters (chain, inputCurrency, outputCurrency,
 * value, field), so its link opens with the swap filled in. Titan documents
 * no prefill link, so it opens on the swap page and the mints are shown.
 */
export function swapOption(asset: SwapAsset, network: Network, amount: number, target: SwapAsset = "EURC"): SwapOption {
  if (asset === target) return { kind: "none", reason: `Choose two different stablecoins to swap.` };
  const from = swapTokenAddress(asset, network);
  const to = swapTokenAddress(target, network);
  const label = NETWORKS[network].label;
  if (!from) return { kind: "none", reason: `${TOKENS[asset].issuer} doesn’t list ${asset} on ${label}.` };
  if (!to) {
    const both = (Object.keys(NETWORKS) as Network[])
      .filter((value) => Boolean(swapTokenAddress(asset, value)) && Boolean(swapTokenAddress(target, value)))
      .map((value) => NETWORKS[value].label);
    return {
      kind: "none",
      reason: `${TOKENS[target].issuer} doesn’t issue ${target} on ${label}.${both.length ? ` ${asset} and ${target} are both available on ${both.join(", ")}.` : ""}`,
    };
  }
  if (network === "solana") return { kind: "titan", name: "Titan", url: "https://app.titan.exchange/swap", network, prefilled: false, mints: { from, to } };
  const chain = NETWORKS[network].uniswap;
  if (!chain) return { kind: "none", reason: `No verified swap link for ${label} yet.` };
  const params = new URLSearchParams({ chain, inputCurrency: from, outputCurrency: to });
  if (amount > 0 && Number.isFinite(amount)) {
    params.set("value", String(amount));
    params.set("field", "input");
  }
  return { kind: "uniswap", name: "Uniswap", url: `https://app.uniswap.org/swap?${params}`, network, prefilled: true };
}

export interface RouteCard {
  id: string;
  provider: string;
  /** For the provider logo. */
  slug: string;
  title: string;
  /** What lands, in plain words. */
  delivers: string;
  points: string[];
  /** Never a computed INR or EURC amount: either "Price on request" or a published fee. */
  price: string;
  priceNote: string;
  /** Optional published percentage fee in basis points (e.g. 35 for 0.35%). */
  feeBps?: number;
  /** Optional short fee headline when fees are flat/custom instead of percentage BPS (e.g. "₹50 + 3 USDT"). */
  feeSummary?: string;
  /** Optional short fee detail shown beside the fee on the card. */
  feeDetail?: string;
  /** Optional published delivery/settlement speed. */
  timing?: string;
  /** Short tax/compliance note shown on the card (e.g. "e-FIRA · slab tax" or "Before 1% TDS & 31.2% VDA tax"). */
  taxNote?: string;
  /** Networks this route supports for the active stablecoin (shown as badges on the card). */
  supportedNetworks?: readonly Network[];
  /** Explicit network-support state when the route is listed across networks. */
  networkSupported?: boolean;
  /** Customer profiles this route serves (Personal, Freelancer, Business). */
  profiles: readonly StablecoinProfile[];
  /** True for Indian export-compliant routes that settle through AD Category I banks with e-FIRA. */
  exportCompliant?: boolean;
  /** A caveat for this exact selection, e.g. a network the provider names only generically. */
  caution?: string;
  sourceUrl: string;
  checkedAt: string;
}

const XFLOW_NAMED: Network[] = ["solana", "tron", "ethereum", "polygon"];
const DASHX_NETWORKS: readonly Network[] = ["polygon", "base", "arbitrum", "solana"];
const SETTLE_NETWORKS: Record<Stablecoin, Network[]> = {
  USDT: ["ethereum", "polygon", "bnb", "solana", "arbitrum", "base"],
  USDC: ["ethereum", "solana", "bnb", "polygon", "arbitrum", "base", "optimism", "avalanche"],
};
export const SETTLE_MODELED_FEE = 0.005;

export function hasSettleInrRoute(asset: Stablecoin, network: Network) {
  return Boolean(TOKENS[asset].addresses[network]) && SETTLE_NETWORKS[asset].includes(network);
}

export function hasDashxInrRoute(asset: Stablecoin, network: Network) {
  return Boolean(TOKENS[asset].addresses[network]) && DASHX_NETWORKS.includes(network);
}

function usd(value: number) {
  return `USD ${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** Verified ways out of a stablecoin, for the destination chosen (optionally filtered by user profile). */
export function stablecoinRoutes(asset: Stablecoin, network: Network, destination: Destination, amount: number, profile?: StablecoinProfile): RouteCard[] {
  const cards: RouteCard[] = [];
  if (isCashOutCurrency(destination)) return [];
  const allow = (route: RouteCard) => !profile || route.profiles.includes(profile);
  const push = (route: RouteCard) => { if (allow(route)) cards.push(route); };

  if (asset === "USDC" && network === "solana" && (destination === "INR" || isCashPickupCurrency(destination))) {
    push({
      id: "moneygram-ramps",
      slug: "moneygram",
      provider: "MoneyGram",
      title: "Wallet cash-out · MoneyGram Ramps",
      delivers: destination + " cash pickup at a participating agent, subject to the wallet’s payout options",
      price: "Quote in supported wallet",
      priceNote: "FX rate and fees are shown by the wallet before confirmation.",
      feeSummary: "Wallet quote",
      feeDetail: "FX + partner fee shown in wallet",
      timing: "Minutes after wallet quote",
      supportedNetworks: ["solana"],
      profiles: ["personal"],
      points: [
        "Deposit asset: native USDC on Solana. Start in a wallet that offers MoneyGram Ramps.",
        "The wallet quote shows the payout currency, FX rate, MoneyGram and wallet partner fees before confirmation.",
        "MoneyGram verifies identity. Confirm the pickup location, ID requirements and local limits in the wallet.",
        "Wallet network charges and personal taxes depend on the transaction and your circumstances.",
      ],
      sourceUrl: "https://xramps.moneygram.com/",
      checkedAt: STABLECOIN_CHECKED,
    });
  }
  if (isCashPickupCurrency(destination)) return cards;
  if (destination === "INR") {
    if (hasSettleInrRoute(asset, network)) {
      push({
        id: "settle-inr",
        provider: "SETTLE by LedgerPe",
        slug: "ledgerpe",
        title: "Cash out from a wallet to an Indian bank",
        delivers: "INR to a linked Indian bank account, via the payout method shown in your quote",
        profiles: ["personal", "freelancer"],
        points: [
          "Complete identity checks and link an eligible bank account before settlement.",
          "Confirm this token and network in the live wallet quote. Availability can vary by provider.",
          "The partner quote API requires a provisioned key and expires quotes after 30 seconds.",
        ],
        price: "0.50% illustrative fee",
        priceNote: "SETTLE's public calculator uses 0.50%. Final rate, fees and what reaches the bank are shown in its quote.",
        feeBps: 50,
        feeDetail: "IMPS / UPI · wallet gas extra",
        timing: "Minutes (IMPS/UPI)",
        taxNote: "Before 1% TDS & 31.2% VDA tax",
        supportedNetworks: SETTLE_NETWORKS[asset].filter((chain) => Boolean(TOKENS[asset].addresses[chain])),
        sourceUrl: `https://settle.ledgerpe.com/convert/${asset.toLowerCase()}-inr`,
        checkedAt: "2026-11-20",
      });
    }
    if (asset === "USDT" && network === "tron") {
      push({
        id: "disburz-inr",
        provider: "Disburz",
        slug: "disburz",
        title: "Cash out TRC20 USDT through Trans Ramp",
        delivers: "INR to your own Indian bank account by IMPS, NEFT or RTGS",
        profiles: ["personal", "freelancer"],
        price: "Fee ₹50 + 3 USDT",
        priceNote: "The public calculator shows a ₹50 payout fee and a 3 USDT network deduction. It excludes the sending wallet’s own charges. Confirm the current rate, minimum and fees before proceeding.",
        feeSummary: "₹50 + 3 USDT",
        feeDetail: "Min 13.95 USDT · TRC20 only",
        timing: "Minutes (IMPS) – few hours",
        taxNote: "Before 1% TDS & 31.2% VDA tax",
        supportedNetworks: ["tron"],
        points: [
          "USDT on Tron only. The calculator displayed a 13.95 USDT minimum when reviewed.",
          "Disburz collects name, email, phone and bank details. Trans Ramp handles the payout and may ask for further verification.",
          "Disburz estimates IMPS in minutes or NEFT within a few hours after the on-chain payment clears.",
          "The displayed payout is before any applicable TDS and income tax.",
        ],
        sourceUrl: "https://disburz.money/usdt-to-inr-calculator",
        checkedAt: "2026-11-20",
      });
    }
    const dashxSupported = hasDashxInrRoute(asset, network);
    const dashxChains = DASHX_NETWORKS.filter((chain) => Boolean(TOKENS[asset].addresses[chain]));
    const dashxNativeChains = dashxChains.map((chain) => NETWORKS[chain].label);
    const xflowChains = XFLOW_NAMED.filter((chain) => Boolean(TOKENS[asset].addresses[chain]));
    push({
      id: "dashx-stablecoins",
      provider: "DashX",
      slug: "dashx",
      title: "Stablecoin collections, settled in INR",
      delivers: "INR in your Indian bank account",
      profiles: ["freelancer", "business"],
      exportCompliant: true,
      points: [
        "Accepts USDC and USDT on Polygon, Base, Arbitrum and Solana only. Do not deposit on Ethereum mainnet, Tron or other chains — funds sent on unsupported networks may be irrecoverable.",
        "Published fee: 0.35% flat on settlement with 0% FX spread (mid-market rate) and no added GST, plus USD 3 for eFIRA at confirmation (USD 4 if requested later).",
        "Converted to USD outside India through regulated partners; INR settles within 24 hours on business days via an AD Category I bank with bank-issued eFIRA.",
        "Available to Indian freelancers, individuals, agencies and businesses after KYC; sender wallet network gas is separate.",
      ],
      price: "0.35% fee + USD 3 FIRA",
      priceNote: "DashX publishes a 0.35% flat stablecoin fee (no added GST), 0% FX spread, and USD 3 for eFIRA at confirmation (USD 4 later). Final INR payout depends on the settlement rate and excludes wallet gas and taxes.",
      feeBps: 35,
      feeDetail: "+ USD 3 FIRA · 0% FX spread",
      timing: "Within 24 hours",
      taxNote: "Export income · AD-I e-FIRA (no 1% VDA TDS)",
      supportedNetworks: dashxChains,
      networkSupported: dashxSupported,
      ...(dashxSupported
        ? {}
        : {
            caution: `DashX supports Polygon, Base, Arbitrum and Solana only — do not send ${asset} on ${NETWORKS[network].label}, because funds may be irrecoverable. Switch to ${dashxNativeChains.join(", ")} for native ${asset}.`,
          }),
      sourceUrl: "https://dashx.xyz/pricing",
      checkedAt: "2026-12-03",
    });
    push({
      id: "xflow-stablecoins",
      provider: "Xflow",
      slug: "xflow",
      title: "Stablecoin collections, settled in INR",
      delivers: "INR in your Indian bank account",
      profiles: ["freelancer", "business"],
      exportCompliant: true,
      points: [
        "Accepts USDC and USDT on Solana, Tron and EVM chains (Xflow names Ethereum and Polygon).",
        "Converted to USD outside India; INR settles T+2 with an e-FIRA from an AD Category I bank.",
        "Offered through Xflow’s platform partners, subject to their onboarding and approval.",
      ],
      price: "Price on request",
      priceNote: "Xflow doesn’t publish stablecoin fees or its conversion rate.",
      feeSummary: "Partner quote",
      feeDetail: "AD-I bank · e-FIRA included",
      timing: "T+2 business days",
      taxNote: "Export income · AD-I e-FIRA (no 1% VDA TDS)",
      supportedNetworks: xflowChains,
      ...(XFLOW_NAMED.includes(network) ? {} : { caution: NETWORKS[network].family === "evm" ? `${NETWORKS[network].label} is an EVM chain Xflow doesn’t name. Confirm it before sending.` : `Xflow doesn’t name ${NETWORKS[network].label}. Confirm it before sending.` }),
      sourceUrl: "https://www.xflowpay.com/products/stablecoins",
      checkedAt: STABLECOIN_CHECKED,
    });
    // XEROF funds a payout with USDT or USDC on Ethereum only, so it is a route only there. It also pays
    // fiat EUR over SEPA, but that is a bank payout, not EURC, so the EURC destination has no XEROF route.
    if (network === "ethereum") {
      push({
        id: "xerof-payouts",
        provider: "XEROF",
        slug: "xerof",
        title: "Stablecoin payout to an Indian bank account",
        delivers: "INR in a bank account in India",
        profiles: ["personal", "freelancer", "business"],
        exportCompliant: true,
        points: [
          "Funded with USDT or USDC on Ethereum (ERC-20) only. Tron, Solana, Polygon and other networks can’t fund a payout.",
          "Pays INR by local bank transfer. Trade payments up to INR 1,500,000 per invoice; person-to-person payments up to INR 500,000,000.",
          "Swiss-regulated brokerage. Needs a XEROF account, the beneficiary’s IFSC and account number, the invoice for a trade payment and an RBI purpose code.",
        ],
        price: "Price on request",
        priceNote: "XEROF’s brokerage fee is 1.00% at the entry tier, plus 0.25% to pay someone else. It quotes the INR leg per payment, so no INR total is published.",
        feeBps: 100,
        feeDetail: "+ 0.25% 3rd-party · ERC-20 only",
        timing: "Local INR bank rail",
        taxNote: "Trade (RBI purpose code) or P2P",
        supportedNetworks: ["ethereum"],
        sourceUrl: "https://xerof.com/payouts/india",
        checkedAt: STABLECOIN_CHECKED,
      });
    }
  }
  if (asset === "USDT" && destination === "INR") {
    const below = amount < 100_000;
    push({
      id: "tether-redemption",
      provider: "Tether",
      slug: "tether",
      title: "Redeem with the issuer",
      delivers: "US dollars, not INR, to a verified bank account",
      profiles: ["personal", "freelancer", "business"],
      points: [
        "Verified Tether accounts only, at Tether’s discretion. Verification costs USD 150 in USDT and isn’t refunded.",
        "Minimum redemption USD 100,000. Fee: the greater of USD 1,000 or 0.1%.",
        "You still need a bank route to bring the dollars to India.",
      ],
      price: below ? "Below the USD 100,000 minimum" : `Fee ${usd(Math.max(1_000, Math.round(amount * 0.001 * 100) / 100))}`,
      priceNote: below ? "Use a provider route for smaller amounts." : "Published redemption fee. Bank and transfer costs to India are extra.",
      feeBps: 10,
      feeDetail: "Min USD 1,000 fee · $100k min",
      timing: "USD wire (INR leg extra)",
      supportedNetworks: ALL_NETWORKS.filter((chain) => Boolean(TOKENS.USDT.addresses[chain])),
      sourceUrl: "https://tether.to/en/fees/",
      checkedAt: STABLECOIN_CHECKED,
    });
  }
  if (asset === "USDC" && (destination === "INR" || destination === "EURC")) {
    push({
      id: "circle-mint",
      provider: "Circle",
      slug: "circle",
      title: destination === "EURC" ? "Circle Mint: USDC to EURC" : "Circle Mint redemption",
      delivers: destination === "EURC" ? "EURC from the issuer, for qualifying businesses" : "US dollars, not INR, to a business bank account",
      profiles: ["business"],
      points: [
        "For institutions that qualify as Circle Mint distributors. Not available to individuals.",
        destination === "EURC" ? "Trades between USDC and EURC inside Circle Mint, with a lockable rate on supported pairs." : "USDC redeems 1:1 for US dollars through Circle, by wire.",
        "Background, KYC and sanctions checks first; approval can take a day to a week or more.",
      ],
      price: "Price on request",
      priceNote: "Circle Mint publishes 0% fees on Standard USDC redemptions (up to 2 business days) and 5 bps (0.05%) on Express redemptions, with $0 Circle wire fees.",
      feeBps: 0,
      feeSummary: "$0.00 fee (0%)",
      feeDetail: destination === "EURC" ? "Lockable USDC ↔ EURC rate · KYB institutions" : "0% Standard (1–2d) · 0.05% Express",
      timing: "1–2 business days (wire)",
      supportedNetworks: ALL_NETWORKS.filter((chain) => Boolean(TOKENS.USDC.addresses[chain])),
      sourceUrl: "https://www.circle.com/circle-mint",
      checkedAt: STABLECOIN_CHECKED,
    });
  }
  return cards;
}
