"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type FormEvent, type JSX } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Coins,
  FileText,
  Landmark,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import type {
  DirectoryConverterDefaults,
  DirectoryQuickCorridor,
} from "../../../lib/provider-directory-types";
import { CurrencyLogo } from "../../marketing/currency-logo";
import { NetworkLogo } from "../../marketing/network-logo";
import styles from "./railor-swap-card.module.css";

export interface RailorSwapCardProps {
  variant: "strip" | "detail";
  defaults: DirectoryConverterDefaults;
  /** Optional provider context (used on `/app/directory/[slug]` to pre-select `?provider=slug`). */
  providerSlug?: string;
  providerName?: string;
  /** Optional custom heading & subtitle override. */
  heading?: string;
  subtitle?: string;
  /** Destination converter path; defaults to `"/app/prices"`. */
  converterPath?: string;
}

export interface ConverterHrefInput {
  mode: "fiat" | "stablecoin";
  from: string;
  to: string;
  amount: number;
  profile: "personal" | "freelancer" | "business";
  direction: "send" | "receive";
  asset?: "USDC" | "USDT";
  network?: string;
  dest?: string;
  providerSlug?: string;
  converterPath?: string;
}

const DEFAULT_AMOUNT = 1000;
const QUICK_AMOUNTS = [500, 1000, 5000, 10000] as const;

const FIAT_CURRENCIES: ReadonlyArray<{ code: string; name: string }> = [
  { code: "USD", name: "US dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British pound" },
  { code: "INR", name: "Indian rupee" },
  { code: "AED", name: "UAE dirham" },
  { code: "SGD", name: "Singapore dollar" },
  { code: "AUD", name: "Australian dollar" },
  { code: "CAD", name: "Canadian dollar" },
  { code: "JPY", name: "Japanese yen" },
  { code: "CHF", name: "Swiss franc" },
  { code: "HKD", name: "Hong Kong dollar" },
  { code: "MXN", name: "Mexican peso" },
  { code: "BRL", name: "Brazilian real" },
  { code: "COP", name: "Colombian peso" },
  { code: "PHP", name: "Philippine peso" },
  { code: "NGN", name: "Nigerian naira" },
  { code: "KES", name: "Kenyan shilling" },
  { code: "ZAR", name: "South African rand" },
  { code: "SAR", name: "Saudi riyal" },
  { code: "PLN", name: "Polish zloty" },
  { code: "TRY", name: "Turkish lira" },
  { code: "KRW", name: "South Korean won" },
  { code: "TWD", name: "New Taiwan dollar" },
  { code: "IDR", name: "Indonesian rupiah" },
  { code: "THB", name: "Thai baht" },
  { code: "NZD", name: "New Zealand dollar" },
  { code: "ARS", name: "Argentine peso" },
  { code: "PEN", name: "Peruvian sol" },
  { code: "CLP", name: "Chilean peso" },
  { code: "SEK", name: "Swedish krona" },
  { code: "NOK", name: "Norwegian krone" },
  { code: "DKK", name: "Danish krone" },
  { code: "MYR", name: "Malaysian ringgit" },
  { code: "VND", name: "Vietnamese dong" },
  { code: "BDT", name: "Bangladeshi taka" },
  { code: "PKR", name: "Pakistani rupee" },
  { code: "LKR", name: "Sri Lankan rupee" },
  { code: "NPR", name: "Nepalese rupee" },
  { code: "EGP", name: "Egyptian pound" },
  { code: "GHS", name: "Ghanaian cedi" },
];

const STABLECOIN_ASSETS: ReadonlyArray<"USDC" | "USDT"> = ["USDC", "USDT"];

const STABLECOIN_NETWORKS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "ethereum", label: "Ethereum" },
  { id: "base", label: "Base" },
  { id: "arbitrum", label: "Arbitrum" },
  { id: "optimism", label: "Optimism" },
  { id: "polygon", label: "Polygon" },
  { id: "avalanche", label: "Avalanche" },
  { id: "bnb", label: "BNB Chain" },
  { id: "solana", label: "Solana" },
  { id: "tron", label: "TRON" },
  { id: "ton", label: "TON" },
  { id: "aptos", label: "Aptos" },
  { id: "arc", label: "Arc" },
];

const STABLECOIN_DESTINATIONS: ReadonlyArray<string> = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AED",
  "SGD",
  "AUD",
  "CAD",
  "MXN",
  "BRL",
  "COP",
  "PHP",
  "NGN",
  "ZAR",
  "JPY",
  "CHF",
  "EURC",
];

const CURRENCY_NAME_MAP: Readonly<Record<string, string>> = Object.fromEntries([
  ...FIAT_CURRENCIES.map((c) => [c.code, c.name]),
  ["USDC", "USD Coin"],
  ["USDT", "Tether USD"],
  ["EURC", "Euro Coin"],
]);

const CURRENCY_SYMBOLS: Readonly<Record<string, string>> = {
  USD: "$",
  USDC: "$",
  USDT: "$",
  EUR: "€",
  EURC: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  KRW: "₩",
  BRL: "R$",
  PHP: "₱",
  NGN: "₦",
  TRY: "₺",
  THB: "฿",
  VND: "₫",
  AUD: "$",
  CAD: "$",
  SGD: "$",
  HKD: "$",
  NZD: "$",
  MXN: "$",
  COP: "$",
  ARS: "$",
  CLP: "$",
  TWD: "$",
  PLN: "zł",
  CHF: "CHF",
  AED: "AED",
  SAR: "SAR",
  ZAR: "R",
  KES: "KSh",
  SEK: "kr",
  NOK: "kr",
  DKK: "kr",
  MYR: "RM",
  IDR: "Rp",
  BDT: "৳",
  PKR: "₨",
  LKR: "Rs",
  NPR: "Rs",
  PEN: "S/",
  EGP: "E£",
  GHS: "₵",
};

const PROFILES: ReadonlyArray<{ value: "personal" | "freelancer" | "business"; label: string }> = [
  { value: "personal", label: "Personal" },
  { value: "freelancer", label: "Freelancer" },
  { value: "business", label: "Business" },
];

function sanitizeCurrency(value: string | undefined, fallback: string): string {
  const cleaned = (value ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return cleaned.length >= 2 && cleaned.length <= 10 ? cleaned : fallback;
}

function sanitizeNetwork(value: string | undefined): string {
  const raw = (value ?? "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!raw) return "base";
  if (raw === "bnb-chain" || raw === "bsc" || raw === "bnbchain") return "bnb";
  if (raw === "eth") return "ethereum";
  if (raw === "matic") return "polygon";
  if (raw === "arb") return "arbitrum";
  if (raw === "op") return "optimism";
  if (raw === "avax") return "avalanche";
  if (raw === "sol") return "solana";
  if (raw === "trx") return "tron";
  return raw;
}

function networkLogoSlug(networkId: string): string {
  const normalized = sanitizeNetwork(networkId);
  return normalized === "bnb" ? "bnb-chain" : normalized;
}

function sanitizeAmount(amount: number): number {
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return DEFAULT_AMOUNT;
  }
  const rounded = Math.round(amount * 100) / 100;
  return rounded > 0 ? rounded : amount;
}

function parseAmountInput(raw: string): number {
  const normalized = raw.replace(/[,\s]/g, "").trim();
  if (!normalized) return DEFAULT_AMOUNT;
  const parsed = Number(normalized);
  return sanitizeAmount(parsed);
}

function formatQuickChip(amount: number, currencyCode: string): string {
  const sym = CURRENCY_SYMBOLS[currencyCode] ?? "$";
  const formatted = amount.toLocaleString("en-US");
  return sym.length <= 2 ? `${sym}${formatted}` : `${formatted}`;
}

export function buildConverterHref(input: ConverterHrefInput): string {
  const basePath = (input.converterPath?.trim() || "/app/prices").replace(/\?+$/, "");
  const safeAmount = sanitizeAmount(input.amount);
  const profile =
    input.profile === "freelancer" || input.profile === "business"
      ? input.profile
      : "personal";

  if (input.mode === "stablecoin") {
    const asset: "USDC" | "USDT" = input.asset === "USDT" ? "USDT" : "USDC";
    const network = sanitizeNetwork(input.network);
    const dest = sanitizeCurrency(input.dest ?? input.to, "USD");
    return (
      `${basePath}?mode=stablecoin` +
      `&asset=${encodeURIComponent(asset)}` +
      `&network=${encodeURIComponent(network)}` +
      `&dest=${encodeURIComponent(dest)}` +
      `&amount=${encodeURIComponent(String(safeAmount))}` +
      `&profile=${encodeURIComponent(profile)}`
    );
  }

  const from = sanitizeCurrency(input.from, "USD");
  const to = sanitizeCurrency(input.to, "INR");
  const direction = input.direction === "receive" ? "receive" : "send";
  const purpose = profile === "personal" ? "personal" : "services";
  const slug = input.providerSlug?.trim();

  return (
    `${basePath}?from=${encodeURIComponent(from)}` +
    `&to=${encodeURIComponent(to)}` +
    `&amount=${encodeURIComponent(String(safeAmount))}` +
    `&market=1` +
    `&profile=${encodeURIComponent(profile)}` +
    `&direction=${encodeURIComponent(direction)}` +
    `&purpose=${purpose}` +
    (slug ? `&provider=${encodeURIComponent(slug)}` : "")
  );
}

export function RailorSwapCard({
  variant,
  defaults,
  providerSlug,
  providerName,
  heading,
  subtitle,
  converterPath = "/app/prices",
}: RailorSwapCardProps): JSX.Element {
  const router = useRouter();
  const amountId = useId();

  const initialMode: "fiat" | "stablecoin" =
    defaults.mode === "stablecoin" ? "stablecoin" : "fiat";
  const initialFrom = sanitizeCurrency(defaults.from, "USD");
  const initialTo = sanitizeCurrency(defaults.to, "INR");
  const initialAmount = sanitizeAmount(defaults.amount);
  const initialProfile = defaults.profile ?? "personal";
  const initialDirection = defaults.direction === "receive" ? "receive" : "send";
  const initialAsset: "USDC" | "USDT" = defaults.asset === "USDT" ? "USDT" : "USDC";
  const initialNetwork = sanitizeNetwork(defaults.network);
  const initialDest = sanitizeCurrency(defaults.dest ?? defaults.to, "USD");

  const [mode, setMode] = useState<"fiat" | "stablecoin">(initialMode);
  const [from, setFrom] = useState<string>(initialFrom);
  const [to, setTo] = useState<string>(initialTo);
  const [amountText, setAmountText] = useState<string>(String(initialAmount));
  const [profile, setProfile] = useState<"personal" | "freelancer" | "business">(initialProfile);
  const [direction, setDirection] = useState<"send" | "receive">(initialDirection);
  const [asset, setAsset] = useState<"USDC" | "USDT">(initialAsset);
  const [network, setNetwork] = useState<string>(initialNetwork);
  const [dest, setDest] = useState<string>(initialDest);
  const [flipCount, setFlipCount] = useState<number>(0);

  useEffect(() => {
    setMode(initialMode);
    setFrom(initialFrom);
    setTo(initialTo);
    setAmountText(String(initialAmount));
    setProfile(initialProfile);
    setDirection(initialDirection);
    setAsset(initialAsset);
    setNetwork(initialNetwork);
    setDest(initialDest);
  }, [
    providerSlug,
    initialMode,
    initialFrom,
    initialTo,
    initialAmount,
    initialProfile,
    initialDirection,
    initialAsset,
    initialNetwork,
    initialDest,
  ]);

  const fiatOptions = useMemo(() => {
    const seen = new Set<string>(FIAT_CURRENCIES.map((c) => c.code));
    const extras: Array<{ code: string; name: string }> = [];
    const addExtra = (raw?: string) => {
      if (!raw) return;
      const code = sanitizeCurrency(raw, "");
      if (!code || seen.has(code) || code === "USDC" || code === "USDT") return;
      seen.add(code);
      extras.push({ code, name: CURRENCY_NAME_MAP[code] ?? code });
    };
    addExtra(defaults.from);
    addExtra(defaults.to);
    addExtra(from);
    addExtra(to);
    for (const c of defaults.quickCorridors) {
      if (c.mode !== "stablecoin") {
        addExtra(c.from);
        addExtra(c.to);
      }
    }
    return [...FIAT_CURRENCIES, ...extras];
  }, [defaults.from, defaults.to, defaults.quickCorridors, from, to]);

  const stableDestOptions = useMemo(() => {
    const seen = new Set<string>(STABLECOIN_DESTINATIONS);
    const list = [...STABLECOIN_DESTINATIONS];
    const addExtra = (raw?: string) => {
      if (!raw) return;
      const code = sanitizeCurrency(raw, "");
      if (!code || seen.has(code)) return;
      seen.add(code);
      list.push(code);
    };
    addExtra(defaults.dest);
    addExtra(dest);
    for (const c of defaults.quickCorridors) {
      if (c.mode === "stablecoin") addExtra(c.to);
    }
    return list;
  }, [defaults.dest, defaults.quickCorridors, dest]);

  const networkOptions = useMemo(() => {
    const seen = new Set<string>(STABLECOIN_NETWORKS.map((n) => n.id));
    const list = [...STABLECOIN_NETWORKS];
    const addNet = (raw?: string) => {
      if (!raw) return;
      const id = sanitizeNetwork(raw);
      if (!id || seen.has(id)) return;
      seen.add(id);
      list.push({ id, label: id.charAt(0).toUpperCase() + id.slice(1) });
    };
    addNet(defaults.network);
    addNet(network);
    for (const c of defaults.quickCorridors) {
      if (c.network) addNet(c.network);
    }
    return list;
  }, [defaults.network, defaults.quickCorridors, network]);

  const parsedAmount = parseAmountInput(amountText);
  const converterHref = buildConverterHref({
    mode,
    from,
    to,
    amount: parsedAmount,
    profile,
    direction,
    asset,
    network,
    dest,
    providerSlug,
    converterPath,
  });

  const activeInputCode = mode === "stablecoin" ? asset : from;
  const activeSymbol = CURRENCY_SYMBOLS[activeInputCode];
  const displayPrefix = activeSymbol && activeSymbol.length <= 2 ? activeSymbol : "";
  const activeNetworkLabel =
    networkOptions.find((n) => n.id === network)?.label ?? network;
  const topFiatCode = from;
  const bottomFiatCode = to;

  const quickCorridors = defaults.quickCorridors.slice(0, 4);

  const handleFlip = () => {
    setFrom(to);
    setTo(from);
    setFlipCount((count) => count + 1);
  };

  const applyCorridor = (corridor: DirectoryQuickCorridor) => {
    if (corridor.mode === "stablecoin") {
      setMode("stablecoin");
      if (corridor.asset === "USDC" || corridor.asset === "USDT") {
        setAsset(corridor.asset);
      } else if (corridor.from === "USDT" || corridor.from === "USDC") {
        setAsset(corridor.from);
      }
      if (corridor.network) {
        setNetwork(sanitizeNetwork(corridor.network));
      }
      setDest(sanitizeCurrency(corridor.to, dest));
    } else {
      setMode("fiat");
      setFrom(sanitizeCurrency(corridor.from, from));
      setTo(sanitizeCurrency(corridor.to, to));
    }
  };

  const isCorridorActive = (corridor: DirectoryQuickCorridor): boolean => {
    if (corridor.mode === "stablecoin") {
      if (mode !== "stablecoin") return false;
      const targetAsset = corridor.asset ?? (corridor.from === "USDT" ? "USDT" : "USDC");
      const matchesNet = corridor.network ? sanitizeNetwork(corridor.network) === network : true;
      return targetAsset === asset && sanitizeCurrency(corridor.to, "") === dest && matchesNet;
    }
    return (
      mode === "fiat" &&
      sanitizeCurrency(corridor.from, "") === from &&
      sanitizeCurrency(corridor.to, "") === to
    );
  };

  const handleAmountChange = (value: string) => {
    const cleaned = value.replace(/[^0-9.,]/g, "");
    setAmountText(cleaned);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(converterHref);
  };

  const resolvedHeading =
    heading ??
    (variant === "strip"
      ? "Railor Swap"
      : providerName
        ? `Compare ${providerName} live`
        : "Railor Swap");

  const resolvedSubtitle =
    subtitle ??
    (variant === "strip"
      ? "Set a corridor and jump straight into live multi-provider quotes."
      : providerName
        ? `Opens Railor's live converter with ${providerName} ready to compare.`
        : "Set a corridor and jump straight into live multi-provider quotes.");

  if (variant === "strip") {
    return (
      <section
        className={styles.card}
        data-variant="strip"
        aria-label={resolvedHeading}
      >
        <form className={styles.stripForm} onSubmit={handleSubmit}>
          <div className={styles.stripTop}>
            <div className={styles.stripBrandCluster}>
              <div className={styles.brandRow}>
                <span className={`${styles.brandMark} ${styles.stripBrandMark}`} aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element -- official bundled brand mark */}
                  <img src="/brand/railor-r.png" alt="" width={15} height={15} />
                </span>
                <span className={`${styles.heading} ${styles.stripHeading}`}>{resolvedHeading}</span>
              </div>
              <p className={styles.stripSubtitle}>{resolvedSubtitle}</p>
              {defaults.recordedFeeHint ? (
                <span className={styles.feeHint} title={defaults.recordedFeeHint}>
                  <FileText size={12} aria-hidden="true" />
                  <span>{defaults.recordedFeeHint}</span>
                </span>
              ) : null}
            </div>

            <div className={styles.modeSwitch} role="group" aria-label="Transfer rail">
              <button
                type="button"
                className={styles.modeButton}
                aria-pressed={mode === "fiat"}
                onClick={() => setMode("fiat")}
              >
                <Landmark size={13} aria-hidden="true" />
                Bank transfer
              </button>
              <button
                type="button"
                className={styles.modeButton}
                aria-pressed={mode === "stablecoin"}
                onClick={() => setMode("stablecoin")}
              >
                <Coins size={13} aria-hidden="true" />
                Stablecoin
              </button>
            </div>
          </div>

          <div className={styles.stripBar} data-mode={mode}>
            <div className={styles.stripAmountBox}>
              <label htmlFor={amountId} className="sr-only">
                Transfer amount
              </label>
              {displayPrefix ? (
                <span className={styles.stripAmountPrefix} aria-hidden="true">
                  {displayPrefix}
                </span>
              ) : null}
              <input
                id={amountId}
                className={styles.stripAmountInput}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="1000"
                value={amountText}
                onChange={(e) => handleAmountChange(e.target.value)}
                aria-label="Transfer amount"
              />
            </div>

            {mode === "fiat" ? (
              <>
                <div className={`${styles.selectPill} ${styles.stripSelect}`}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={from} size={22} />
                  </span>
                  <span className={styles.selectCode}>{from}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    aria-label="Source currency"
                  >
                    {fiatOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className={styles.flipButton}
                  onClick={handleFlip}
                  aria-label="Swap source and destination currencies"
                  title="Swap currencies"
                >
                  <span
                    className={styles.flipIcon}
                    style={{ transform: `rotate(${flipCount * 180}deg)` }}
                  >
                    <ArrowLeftRight size={15} aria-hidden="true" />
                  </span>
                </button>

                <div className={`${styles.selectPill} ${styles.stripSelect}`}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={to} size={22} />
                  </span>
                  <span className={styles.selectCode}>{to}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    aria-label="Destination currency"
                  >
                    {fiatOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <div className={`${styles.selectPill} ${styles.stripSelect}`}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={asset} size={22} />
                  </span>
                  <span className={styles.selectCode}>{asset}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={asset}
                    onChange={(e) => setAsset(e.target.value === "USDT" ? "USDT" : "USDC")}
                    aria-label="Stablecoin asset"
                  >
                    {STABLECOIN_ASSETS.map((symbol) => (
                      <option key={symbol} value={symbol}>
                        {symbol} — {CURRENCY_NAME_MAP[symbol] ?? symbol}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={`${styles.selectPill} ${styles.stripSelect}`}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <NetworkLogo slug={networkLogoSlug(network)} size={20} />
                  </span>
                  <span className={styles.selectCode}>{activeNetworkLabel}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={network}
                    onChange={(e) => setNetwork(e.target.value)}
                    aria-label="Blockchain network"
                  >
                    {networkOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <span className={styles.stripArrow} aria-hidden="true">
                  <ArrowRight size={15} />
                </span>

                <div className={`${styles.selectPill} ${styles.stripSelect} ${styles.stripDest}`}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={dest} size={22} />
                  </span>
                  <span className={styles.selectCode}>{dest}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={dest}
                    onChange={(e) => setDest(e.target.value)}
                    aria-label="Cash-out destination currency"
                  >
                    {stableDestOptions.map((code) => (
                      <option key={code} value={code}>
                        {code} — {CURRENCY_NAME_MAP[code] ?? code}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <Link href={converterHref} className={`${styles.cta} ${styles.stripCta}`}>
              <span>Compare the price yourself</span>
              <ArrowRight size={15} className={styles.ctaArrow} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.stripBottom}>
            <div className={styles.stripPresets}>
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={styles.chip}
                  aria-pressed={parsedAmount === preset && amountText.trim() !== ""}
                  onClick={() => setAmountText(String(preset))}
                >
                  {formatQuickChip(preset, activeInputCode)}
                </button>
              ))}
              {quickCorridors.length > 0 ? (
                <>
                  <span className={styles.stripDividerDot} aria-hidden="true" />
                  {quickCorridors.map((corridor) => (
                    <button
                      key={`${corridor.mode ?? "fiat"}-${corridor.from}-${corridor.to}-${corridor.network ?? ""}-${corridor.label}`}
                      type="button"
                      className={`${styles.chip} ${styles.corridorChip}`}
                      aria-pressed={isCorridorActive(corridor)}
                      onClick={() => applyCorridor(corridor)}
                    >
                      {corridor.label}
                    </button>
                  ))}
                </>
              ) : null}
            </div>

            <p className={styles.disclaimer}>
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Live rates &amp; exact fees load on Railor&apos;s converter — never mocked.</span>
            </p>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section
      className={styles.card}
      data-variant="detail"
      aria-label={resolvedHeading}
    >
      <form className={styles.detailForm} onSubmit={handleSubmit}>
        <div className={styles.detailHead}>
          <div className={styles.brandRow}>
            <span className={styles.brandMark} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element -- official bundled brand mark */}
              <img src="/brand/railor-r.png" alt="" width={18} height={18} />
            </span>
            <div className={styles.brandCopy}>
              <h3 className={styles.heading}>{resolvedHeading}</h3>
              <p className={styles.subtitle}>{resolvedSubtitle}</p>
            </div>
          </div>

          <div className={styles.modeSwitch} role="group" aria-label="Transfer rail">
            <button
              type="button"
              className={styles.modeButton}
              aria-pressed={mode === "fiat"}
              onClick={() => setMode("fiat")}
            >
              <Landmark size={13} aria-hidden="true" />
              Bank transfer
            </button>
            <button
              type="button"
              className={styles.modeButton}
              aria-pressed={mode === "stablecoin"}
              onClick={() => setMode("stablecoin")}
            >
              <Coins size={13} aria-hidden="true" />
              Stablecoin
            </button>
          </div>
        </div>

        <div className={styles.detailWells}>
          <div className={styles.well}>
            <div className={styles.wellLabelRow}>
              <label htmlFor={amountId} className={styles.wellLabel}>
                {mode === "stablecoin"
                  ? "Amount to convert"
                  : direction === "receive"
                    ? "Client pays / invoice"
                    : "You send"}
              </label>
              {mode === "fiat" ? (
                <div className={styles.directionToggle} role="group" aria-label="Amount direction">
                  <button
                    type="button"
                    aria-pressed={direction === "send"}
                    onClick={() => setDirection("send")}
                  >
                    Send
                  </button>
                  <button
                    type="button"
                    aria-pressed={direction === "receive"}
                    onClick={() => setDirection("receive")}
                  >
                    Receive
                  </button>
                </div>
              ) : (
                <span className={styles.wellLabel}>
                  {CURRENCY_NAME_MAP[asset] ?? asset}
                </span>
              )}
            </div>

            <div className={styles.amountRow}>
              <div className={styles.amountInputWrap}>
                {displayPrefix ? (
                  <span className={styles.amountPrefix} aria-hidden="true">
                    {displayPrefix}
                  </span>
                ) : null}
                <input
                  id={amountId}
                  className={styles.amountInput}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="1000"
                  value={amountText}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  aria-label="Transfer amount"
                />
              </div>

              {mode === "fiat" ? (
                <div className={styles.selectPill}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={topFiatCode} size={24} />
                  </span>
                  <span className={styles.selectCode}>{topFiatCode}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={topFiatCode}
                    onChange={(e) => setFrom(e.target.value)}
                    aria-label="Source currency"
                  >
                    {fiatOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className={styles.selectPill}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={asset} size={24} />
                  </span>
                  <span className={styles.selectCode}>{asset}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={asset}
                    onChange={(e) => setAsset(e.target.value === "USDT" ? "USDT" : "USDC")}
                    aria-label="Stablecoin asset"
                  >
                    {STABLECOIN_ASSETS.map((symbol) => (
                      <option key={symbol} value={symbol}>
                        {symbol} — {CURRENCY_NAME_MAP[symbol] ?? symbol}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className={styles.presetRow}>
              {QUICK_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={styles.chip}
                  aria-pressed={parsedAmount === preset && amountText.trim() !== ""}
                  onClick={() => setAmountText(String(preset))}
                >
                  {formatQuickChip(preset, activeInputCode)}
                </button>
              ))}
            </div>
          </div>

          {mode === "fiat" ? (
            <div className={styles.dividerRow}>
              <button
                type="button"
                className={`${styles.flipButton} ${styles.dividerFlip}`}
                onClick={handleFlip}
                aria-label="Swap source and destination currencies"
                title="Swap currencies"
              >
                <span
                  className={styles.flipIcon}
                  style={{ transform: `rotate(${flipCount * 180}deg)` }}
                >
                  <ArrowLeftRight size={16} aria-hidden="true" />
                </span>
              </button>
            </div>
          ) : (
            <div className={styles.networkBar}>
              <span className={styles.networkBarLabel}>
                <SlidersHorizontal size={13} aria-hidden="true" />
                Settlement network
              </span>
              <div className={`${styles.selectPill} ${styles.networkPill}`}>
                <span className={styles.selectIcon} aria-hidden="true">
                  <NetworkLogo slug={networkLogoSlug(network)} size={19} />
                </span>
                <span className={styles.selectCode}>{activeNetworkLabel}</span>
                <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                <select
                  className={styles.nativeSelect}
                  value={network}
                  onChange={(e) => setNetwork(e.target.value)}
                  aria-label="Blockchain network"
                >
                  {networkOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className={styles.well} data-output="true">
            <div className={styles.wellLabelRow}>
              <span className={styles.wellLabel}>
                {mode === "stablecoin"
                  ? "Cash-out currency"
                  : direction === "receive"
                    ? "You receive in"
                    : "Recipient receives"}
              </span>
              <span className={styles.liveBadge}>
                <span className={styles.liveDot} aria-hidden="true" />
                Real-time stream
              </span>
            </div>

            <div className={styles.amountRow}>
              <Link href={converterHref} className={styles.previewLink}>
                <span className={styles.previewTitle}>
                  Live quote on converter
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
                <span className={styles.previewSub}>
                  {mode === "stablecoin"
                    ? `${parsedAmount.toLocaleString("en-US")} ${asset} on ${activeNetworkLabel} to ${dest}`
                    : direction === "receive"
                      ? `Invoice ${parsedAmount.toLocaleString("en-US")} ${from} · settles in ${to}`
                      : `${parsedAmount.toLocaleString("en-US")} ${from} · ${from} to ${to}`}
                </span>
              </Link>

              {mode === "fiat" ? (
                <div className={styles.selectPill}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={bottomFiatCode} size={24} />
                  </span>
                  <span className={styles.selectCode}>{bottomFiatCode}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={bottomFiatCode}
                    onChange={(e) => setTo(e.target.value)}
                    aria-label="Destination currency"
                  >
                    {fiatOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className={styles.selectPill}>
                  <span className={styles.selectIcon} aria-hidden="true">
                    <CurrencyLogo symbol={dest} size={24} />
                  </span>
                  <span className={styles.selectCode}>{dest}</span>
                  <ChevronDown size={14} className={styles.selectChevron} aria-hidden="true" />
                  <select
                    className={styles.nativeSelect}
                    value={dest}
                    onChange={(e) => setDest(e.target.value)}
                    aria-label="Cash-out destination currency"
                  >
                    {stableDestOptions.map((code) => (
                      <option key={code} value={code}>
                        {code} — {CURRENCY_NAME_MAP[code] ?? code}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={styles.metaControls}>
          <div className={styles.profileRow}>
            <span className={styles.profileLabel}>Profile</span>
            <div className={styles.profileSwitch} role="group" aria-label="Account profile">
              {PROFILES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={styles.profileButton}
                  aria-pressed={profile === item.value}
                  onClick={() => setProfile(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {defaults.recordedFeeHint ? (
            <span className={styles.feeHint} title={defaults.recordedFeeHint}>
              <FileText size={12} aria-hidden="true" />
              <span>{defaults.recordedFeeHint}</span>
            </span>
          ) : null}
        </div>

        {quickCorridors.length > 0 ? (
          <div className={styles.corridorsBlock}>
            <span className={styles.corridorsLabel}>Recorded routes</span>
            <div className={styles.chipGroup}>
              {quickCorridors.map((corridor) => (
                <button
                  key={`${corridor.mode ?? "fiat"}-${corridor.from}-${corridor.to}-${corridor.network ?? ""}-${corridor.label}`}
                  type="button"
                  className={`${styles.chip} ${styles.corridorChip}`}
                  aria-pressed={isCorridorActive(corridor)}
                  onClick={() => applyCorridor(corridor)}
                >
                  {corridor.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <Link href={converterHref} className={`${styles.cta} ${styles.detailCta}`}>
          <span>Compare the price yourself</span>
          <ArrowRight size={17} className={styles.ctaArrow} aria-hidden="true" />
        </Link>

        <div className={styles.detailFooter}>
          <p className={styles.disclaimer}>
            <ShieldCheck size={13} aria-hidden="true" />
            <span>Live rates &amp; exact fees load on Railor&apos;s converter — never mocked.</span>
          </p>
          {providerSlug && mode === "fiat" ? (
            <span className={styles.providerContext}>
              Pre-selects {providerName ?? providerSlug} on supported corridors
            </span>
          ) : null}
        </div>
      </form>
    </section>
  );
}
