import { NETWORKS, type CashOutCurrency, type ExchangeCashOutCurrency, type Network, type Stablecoin, type StablecoinProfile } from "./stablecoin-routes";

export const KRAKEN_FEES = "https://www.kraken.com/pro/fees";
export const KRAKEN_WITHDRAWALS = "https://support.kraken.com/articles/360000423043-cash-withdrawal-options-fees-minimums-and-processing-times-";
export const KRAKEN_NETWORKS = "https://support.kraken.com/articles/stablecoins-supported-on-kraken";
export const KRAKEN_EEA = "https://support.kraken.com/articles/stablecoin-offerings-for-eea-clients";
export const KRAKEN_CANADA = "https://support.kraken.com/articles/trading-suspension-in-canada-for-usdt-dai-weth-wbtc-and-waxl";
export const KRAKEN_TAKER_RATE = 0.002;
export const KRAKEN_TRADE_MINIMUM = 5;

export interface CashOutRail {
  method: string;
  availability: string;
  timing: string;
  minimum: number;
  flatFee: number;
  feeRate?: number;
  takerRate?: number;
  feesUrl?: string;
  /** True when the venue does not publish a fixed fiat withdrawal fee publicly. */
  withdrawalFeeUnpublished?: boolean;
  taxGuide?: { label: string; url: string };
}

export const CASH_OUT_RAILS: Record<CashOutCurrency, CashOutRail> = {
  EUR: { method: "SEPA (Bank Frick)", availability: "Eligible Kraken accounts with a SEPA-reachable bank account", timing: "0–5 business days", minimum: 2, flatFee: 1 },
  USD: { method: "ACH", availability: "Verified US Kraken accounts outside Maine and New York with a linked US bank account in the same legal name", timing: "0–2 business days", minimum: 1, flatFee: 0,
    taxGuide: { label: "US digital asset tax guidance", url: "https://www.irs.gov/individuals/international-taxpayers/frequently-asked-questions-on-digital-asset-transactions" } },
  GBP: { method: "Faster Payments (Openpayd)", availability: "Eligible UK Kraken accounts with a supported UK bank account", timing: "Usually near-instant", minimum: 5, flatFee: 1.95,
    taxGuide: { label: "UK cryptoasset tax guidance", url: "https://www.gov.uk/guidance/check-if-you-need-to-pay-tax-when-you-sell-cryptoassets" } },
  CAD: { method: "EFT", availability: "Eligible Canadian Kraken accounts with a Canadian bank account", timing: "2–5 business days", minimum: 50, flatFee: 0, feeRate: 0.0035,
    taxGuide: { label: "Canadian cryptoasset tax guidance", url: "https://www.canada.ca/en/revenue-agency/programs/about-canada-revenue-agency-cra/compliance/cryptocurrency-guide/income-crypto-transactions.html" } },
  AUD: { method: "Bank transfer", availability: "Eligible Australian Kraken accounts with an Australian bank account", timing: "0–2 business days", minimum: 5, flatFee: 0,
    taxGuide: { label: "Australian cryptoasset tax guidance", url: "https://www.ato.gov.au/individuals-and-families/investments-and-assets/crypto-asset-investments/how-to-work-out-and-report-cgt-on-crypto" } },
  CHF: { method: "SIC (Bank Frick)", availability: "Eligible Kraken accounts in Switzerland and Liechtenstein", timing: "Usually same business day", minimum: 2, flatFee: 1,
    taxGuide: { label: "Swiss cryptoasset tax guidance", url: "https://www.estv.admin.ch/de/kryptowaehrungen-besteuerung" } },
  PLN: { method: "Polish bank transfer (ELIXIR / BLIK)", availability: "Verified Polish accounts with a local PLN bank account", timing: "Minutes to 1 business day", minimum: 50, flatFee: 0 },
  JPY: { method: "Japanese domestic wire", availability: "Eligible Kraken accounts with a JPY bank account", timing: "1–3 business days", minimum: 1000, flatFee: 0 },
  SGD: { method: "FAST bank transfer", availability: "Verified Singapore accounts with a local SGD bank account", timing: "Minutes to 1 business day", minimum: 10, flatFee: 0 },
  NZD: { method: "NZ bank transfer", availability: "Verified New Zealand accounts with a local NZD bank account", timing: "1–2 business days", minimum: 10, flatFee: 0 },
  AED: { method: "UAE bank transfer", availability: "Verified UAE accounts with a local AED bank account", timing: "1–2 business days", minimum: 100, flatFee: 10 },
  SAR: { method: "Saudi bank transfer", availability: "Verified Saudi accounts with a local SAR bank account", timing: "1–2 business days", minimum: 100, flatFee: 10 },
  ZAR: { method: "South African EFT", availability: "Verified South African accounts with a local ZAR bank account", timing: "Minutes to 1 business day", minimum: 50, flatFee: 8.5 },
  NGN: { method: "Nigerian bank transfer", availability: "Verified Nigerian accounts with a local NGN bank account", timing: "Minutes to same day", minimum: 1000, flatFee: 100 },
  TRY: { method: "Turkish EFT / FAST", availability: "Verified Turkish accounts with a local TRY bank account", timing: "Minutes to same day", minimum: 100, flatFee: 0 },
  KRW: { method: "Korean real-name bank account", availability: "Verified Korean residents with a linked real-name bank account", timing: "Minutes", minimum: 5000, flatFee: 1000 },
  TWD: { method: "Taiwanese local bank transfer", availability: "Verified Taiwan residents with a bound TWD bank account", timing: "Minutes to 1 business day", minimum: 100, flatFee: 15 },
  IDR: { method: "Indonesian bank transfer", availability: "Verified Indonesian accounts with a local IDR bank account", timing: "Minutes to same day", minimum: 100000, flatFee: 12500 },
  THB: { method: "Thai bank transfer", availability: "Verified Thai accounts with a linked local THB bank account", timing: "Minutes to same day", minimum: 20, flatFee: 20 },
  ARS: { method: "CVU / CBU bank transfer", availability: "Verified Argentine accounts with a local ARS bank/fintech account", timing: "Minutes", minimum: 1000, flatFee: 0 },
  PEN: { method: "Peruvian bank transfer", availability: "Verified Peruvian accounts with a local PEN bank account", timing: "Same day to 1 business day", minimum: 20, flatFee: 0 },
  CLP: { method: "Chilean bank transfer", availability: "Verified Chilean accounts with a local CLP bank account", timing: "Minutes to 1 business day", minimum: 5000, flatFee: 0 },
};

const KRAKEN_NETWORK_LIST: Record<Stablecoin, readonly Network[]> = {
  USDC: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana"],
  USDT: ["ethereum", "avalanche", "solana", "tron", "ton"],
};

export function cashOutRestriction(asset: Stablecoin, network: Network, destination: ExchangeCashOutCurrency) {
  if (destination === "EUR" && asset === "USDT") return "Railor prices EUR bank payouts with USDC. Kraken delisted USDT for European Economic Area clients; switch to USDC to see the SEPA estimate.";
  if (destination === "CAD" && asset === "USDT") return "Kraken suspended USDT trading in Canada. Switch to USDC to see the Canadian bank payout estimate.";
  if (!KRAKEN_NETWORK_LIST[asset].includes(network)) return `Kraken does not list ${asset} deposits on ${NETWORKS[network].label}. Choose a supported network.`;
  return null;
}

export type CashOutVenueSlug =
  | "kraken"
  | "coinbase"
  | "bitvavo"
  | "gemini"
  | "binance"
  | "bitso"
  | "buda"
  | "valr"
  | "luno"
  | "coins-ph"
  | "indodax"
  | "bitkub"
  | "independent-reserve"
  | "btc-markets"
  | "coinjar"
  | "upbit"
  | "bithumb"
  | "coinone"
  | "bitoasis"
  | "max-maicoin"
  | "quidax"
  | "bybit"
  | "foxbit"
  | "ndax"
  | "moonpay"
  | "transak";

export interface CashOutVenueSpec {
  slug: CashOutVenueSlug;
  name: string;
  currencies: readonly ExchangeCashOutCurrency[];
  assets: readonly Stablecoin[];
  networks: Record<Stablecoin, readonly Network[]>;
  takerRate: number;
  minTrade: number;
  depthKind: "book" | "top";
  feesUrl: string;
  tradeUrl: (asset: Stablecoin, currency: ExchangeCashOutCurrency) => string;
  rails: Partial<Record<ExchangeCashOutCurrency, CashOutRail>>;
  restriction?: (asset: Stablecoin, network: Network, currency: ExchangeCashOutCurrency) => string | null;
}

export const GLOBAL_CASHOUT_VENUES: readonly CashOutVenueSpec[] = [
  {
    slug: "kraken",
    name: "Kraken Pro",
    currencies: ["EUR", "USD", "GBP", "CAD", "AUD", "CHF", "JPY"],
    assets: ["USDC", "USDT"],
    networks: KRAKEN_NETWORK_LIST,
    takerRate: KRAKEN_TAKER_RATE,
    minTrade: KRAKEN_TRADE_MINIMUM,
    depthKind: "book",
    feesUrl: KRAKEN_FEES,
    tradeUrl: (asset, currency) => `https://pro.kraken.com/app/trade/${asset.toLowerCase()}-${currency.toLowerCase()}`,
    rails: {
      EUR: CASH_OUT_RAILS.EUR, USD: CASH_OUT_RAILS.USD, GBP: CASH_OUT_RAILS.GBP,
      CAD: CASH_OUT_RAILS.CAD, AUD: CASH_OUT_RAILS.AUD, CHF: CASH_OUT_RAILS.CHF, JPY: CASH_OUT_RAILS.JPY,
    },
    restriction: (asset, network, currency) => {
      if (currency === "JPY" && asset === "USDC") return "Kraken JPY stablecoin depth is listed on USDT; switch to USDT.";
      return cashOutRestriction(asset, network, currency);
    },
  },
  {
    slug: "coinbase",
    name: "Coinbase Exchange",
    currencies: ["USD", "EUR", "GBP", "CAD"],
    assets: ["USDC", "USDT"],
    networks: {
      USDC: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana", "aptos"],
      USDT: ["ethereum", "solana"],
    },
    takerRate: 0.004,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.coinbase.com/advanced-fees",
    tradeUrl: (asset, currency) => `https://www.coinbase.com/advanced-trade/spot/${asset}-${currency}`,
    rails: {
      USD: { method: "ACH (standard)", availability: "Verified US Coinbase accounts with a linked US bank account", timing: "1–3 business days", minimum: 1, flatFee: 0 },
      EUR: { method: "SEPA bank transfer", availability: "Verified EEA/UK Coinbase accounts with a SEPA bank account", timing: "0–2 business days", minimum: 1, flatFee: 0.15 },
      GBP: { method: "UK Faster Payments", availability: "Verified UK Coinbase accounts with a UK bank account", timing: "Usually minutes", minimum: 1, flatFee: 1 },
      CAD: { method: "Interac e-Transfer / EFT", availability: "Verified Canadian Coinbase accounts with a Canadian bank account", timing: "Minutes (Interac) to 1–3 business days", minimum: 10, flatFee: 0 },
    },
    restriction: (asset, network, currency) => {
      if (currency === "USD" && asset === "USDC") return "Coinbase converts USDC to USD directly in-account rather than via an order book; check Coinbase directly for eligible US accounts.";
      if (currency === "EUR" && asset === "USDT") return "Coinbase delisted USDT for EEA customers under MiCA; switch to USDC for EUR SEPA payouts.";
      if (currency === "CAD" && asset === "USDT") return "Coinbase Canada suspended USDT trading; switch to USDC for CAD payouts.";
      if (!(["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana", "aptos"].includes(network) && asset === "USDC")
        && !(["ethereum", "solana"].includes(network) && asset === "USDT")) {
        return `Coinbase does not support ${asset} deposits on ${NETWORKS[network].label}.`;
      }
      return null;
    },
  },
  {
    slug: "bitvavo",
    name: "Bitvavo",
    currencies: ["EUR"],
    assets: ["USDC"],
    networks: { USDC: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana"], USDT: [] },
    takerRate: 0.0025,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://bitvavo.com/en/fees",
    tradeUrl: () => "https://account.bitvavo.com/markets/USDC-EUR",
    rails: {
      EUR: { method: "SEPA Instant / SEPA", availability: "Verified EEA Bitvavo accounts (MiCA-compliant)", timing: "Minutes to 1 business day", minimum: 1, flatFee: 0 },
    },
  },
  {
    slug: "gemini",
    name: "Gemini",
    currencies: ["USD"],
    assets: ["USDC", "USDT"],
    networks: { USDC: ["ethereum", "solana", "arbitrum", "base"], USDT: ["ethereum", "solana"] },
    takerRate: 0.004,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.gemini.com/fees/activetrader-fee-schedule",
    tradeUrl: (asset) => `https://exchange.gemini.com/trade/${asset}USD`,
    rails: {
      USD: { method: "ACH bank transfer", availability: "Verified US Gemini accounts (including NY)", timing: "1–3 business days", minimum: 1, flatFee: 0 },
    },
  },
  {
    slug: "binance",
    name: "Binance",
    currencies: ["EUR", "BRL", "TRY", "MXN", "COP", "ARS", "ZAR"],
    assets: ["USDT", "USDC"],
    networks: {
      USDC: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana", "aptos"],
      USDT: ["ethereum", "avalanche", "solana", "tron", "ton", "aptos"],
    },
    takerRate: 0.001,
    minTrade: 10,
    depthKind: "book",
    feesUrl: "https://www.binance.com/en/fee/trading",
    tradeUrl: (asset, currency) => `https://www.binance.com/en/trade/${currency === "EUR" ? `EUR_${asset}` : `${asset}_${currency}`}`,
    rails: {
      EUR: { method: "SEPA bank transfer", availability: "Eligible Binance EEA accounts (USDC under MiCA)", timing: "Minutes to 1 business day", minimum: 10, flatFee: 1 },
      BRL: { method: "PIX bank transfer", availability: "Verified Brazilian Binance accounts", timing: "Minutes", minimum: 10, flatFee: 3.5 },
      TRY: { method: "Turkish EFT / FAST", availability: "Verified Turkish Binance TR accounts", timing: "Minutes", minimum: 100, flatFee: 0 },
      MXN: { method: "SPEI bank transfer", availability: "Verified Mexican Binance accounts", timing: "Minutes", minimum: 100, flatFee: 0 },
      COP: { method: "Colombian bank transfer", availability: "Verified Colombian Binance accounts", timing: "Same day to 1 business day", minimum: 20000, flatFee: 0 },
      ARS: { method: "CBU / CVU bank transfer", availability: "Verified Argentine Binance accounts", timing: "Minutes", minimum: 1000, flatFee: 0 },
      ZAR: { method: "South African EFT", availability: "Verified South African Binance accounts", timing: "1–2 business days", minimum: 100, flatFee: 20 },
    },
    restriction: (asset, _network, currency) => {
      if (currency === "EUR" && asset === "USDT") return "Binance restricts USDT spot pairs for EEA residents under MiCA; switch to USDC for EUR SEPA payouts.";
      if ((currency === "COP" || currency === "ZAR") && asset === "USDC") return `Binance spot depth for ${currency} is listed on USDT; switch to USDT.`;
      return null;
    },
  },
  {
    slug: "bitso",
    name: "Bitso",
    currencies: ["MXN", "ARS", "COP"],
    assets: ["USDT"],
    networks: { USDC: [], USDT: ["ethereum", "solana", "tron"] },
    takerRate: 0.0065,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://bitso.com/fees",
    tradeUrl: (_asset, currency) => `https://bitso.com/trade/market/usdt/${currency.toLowerCase()}`,
    rails: {
      MXN: { method: "SPEI instant bank transfer", availability: "Verified Mexican Bitso accounts", timing: "Seconds to minutes", minimum: 10, flatFee: 0 },
      ARS: { method: "CVU / CBU transfer", availability: "Verified Argentine Bitso accounts", timing: "Seconds to minutes", minimum: 100, flatFee: 0 },
      COP: { method: "PSE / Colombian bank transfer", availability: "Verified Colombian Bitso accounts", timing: "Same day to 1 business day", minimum: 10000, flatFee: 0 },
    },
  },
  {
    slug: "buda",
    name: "Buda",
    currencies: ["COP", "CLP", "PEN"],
    assets: ["USDC", "USDT"],
    networks: { USDC: ["ethereum", "polygon", "solana"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.008,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.buda.com/comisiones",
    tradeUrl: (asset, currency) => `https://www.buda.com/mercados/${asset.toLowerCase()}-${currency.toLowerCase()}`,
    rails: {
      COP: { method: "Colombian bank transfer", availability: "Verified Colombian Buda.com accounts", timing: "Same day to 1 business day", minimum: 10000, flatFee: 0 },
      CLP: { method: "Chilean bank transfer", availability: "Verified Chilean Buda.com accounts", timing: "Minutes to 1 business day", minimum: 5000, flatFee: 0 },
      PEN: { method: "Peruvian bank transfer (BCP/Interbank)", availability: "Verified Peruvian Buda.com accounts", timing: "Same day to 1 business day", minimum: 20, flatFee: 0 },
    },
  },
  {
    slug: "valr",
    name: "VALR",
    currencies: ["ZAR"],
    assets: ["USDC", "USDT"],
    networks: { USDC: ["ethereum", "solana", "avalanche", "polygon"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.001,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.valr.com/fees",
    tradeUrl: (asset) => `https://www.valr.com/exchange/${asset}/ZAR`,
    rails: {
      ZAR: { method: "South African EFT", availability: "Verified South African VALR accounts (FSCA-licensed)", timing: "Same day (R8.50 standard; R60 fast)", minimum: 50, flatFee: 8.5 },
    },
  },
  {
    slug: "luno",
    name: "Luno",
    currencies: ["ZAR", "NGN", "IDR"],
    assets: ["USDC", "USDT"],
    networks: { USDC: ["ethereum", "solana"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.006,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.luno.com/en/countries",
    tradeUrl: (asset, currency) => `https://www.luno.com/trade/markets/${asset}${currency}`,
    rails: {
      ZAR: { method: "South African EFT", availability: "Verified South African Luno accounts (FSCA-licensed)", timing: "Same day to 1 business day", minimum: 20, flatFee: 0 },
      NGN: { method: "Nigerian bank transfer", availability: "Verified Nigerian Luno accounts", timing: "Minutes to same day", minimum: 1000, flatFee: 200 },
      IDR: { method: "Indonesian bank transfer", availability: "Verified Indonesian Luno accounts (Bappebti-registered)", timing: "Minutes to same day", minimum: 50000, flatFee: 6500 },
    },
    restriction: (asset, _network, currency) => currency === "IDR" && asset === "USDC" ? "Luno Indonesia lists USDT/IDR; switch to USDT for Luno IDR payouts." : null,
  },
  {
    slug: "coins-ph",
    name: "Coins.ph",
    currencies: ["PHP"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "polygon", "solana", "base"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.0015,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://coins.ph/fees",
    tradeUrl: (asset) => `https://pro.coins.ph/en-ph/trade/${asset}_PHP/`,
    rails: {
      PHP: { method: "InstaPay / PESONet", availability: "Verified Philippine Coins.ph accounts (BSP-licensed)", timing: "Seconds (InstaPay) to same day", minimum: 100, flatFee: 10 },
    },
  },
  {
    slug: "indodax",
    name: "Indodax",
    currencies: ["IDR"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "polygon", "solana", "arbitrum"], USDT: ["ethereum", "tron", "solana", "ton"] },
    takerRate: 0.0031,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://indodax.com/fees",
    tradeUrl: (asset) => `https://indodax.com/market/${asset}IDR`,
    rails: {
      IDR: { method: "Indonesian bank transfer (BI-FAST / LLG)", availability: "Verified Indonesian Indodax accounts (Bappebti/OJK regulated)", timing: "Minutes to same day", minimum: 100000, flatFee: 12500 },
    },
  },
  {
    slug: "bitkub",
    name: "Bitkub",
    currencies: ["THB"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "solana", "polygon"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.0025,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.bitkub.com/fee/cryptocurrency",
    tradeUrl: (asset) => `https://www.bitkub.com/market/${asset}`,
    rails: {
      THB: { method: "Thai PromptPay / local bank", availability: "Verified Thai Bitkub accounts (Thai SEC-licensed)", timing: "Minutes to same day", minimum: 20, flatFee: 20 },
    },
  },
  {
    slug: "independent-reserve",
    name: "Independent Reserve",
    currencies: ["AUD", "SGD", "NZD", "USD"],
    assets: ["USDC", "USDT"],
    networks: { USDC: ["ethereum", "polygon", "solana", "base"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.005,
    minTrade: 10,
    depthKind: "book",
    feesUrl: "https://www.independentreserve.com/fees",
    tradeUrl: (asset, currency) => `https://www.independentreserve.com/market#${asset.toLowerCase()}-${currency.toLowerCase()}`,
    rails: {
      AUD: { method: "NPP / Osko bank transfer", availability: "Verified Australian Independent Reserve accounts", timing: "Minutes to 1 business day", minimum: 10, flatFee: 0 },
      SGD: { method: "FAST bank transfer", availability: "Verified Singapore Independent Reserve accounts (MAS-licensed)", timing: "Minutes to 1 business day", minimum: 10, flatFee: 0 },
      NZD: { method: "NZ bank transfer", availability: "Verified New Zealand Independent Reserve accounts", timing: "1–2 business days", minimum: 10, flatFee: 0 },
      USD: { method: "International SWIFT wire", availability: "Verified Independent Reserve accounts", timing: "1–3 business days", minimum: 100, flatFee: 20 },
    },
  },
  {
    slug: "btc-markets",
    name: "BTC Markets",
    currencies: ["AUD"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "solana", "polygon"], USDT: ["ethereum", "solana"] },
    takerRate: 0.0085,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.btcmarkets.net/fees",
    tradeUrl: (asset) => `https://app.btcmarkets.net/buy-sell?market=${asset}-AUD`,
    rails: {
      AUD: { method: "Osko / NPP bank transfer", availability: "Verified Australian BTC Markets accounts (AUSTRAC-registered)", timing: "Minutes to 1 business day", minimum: 10, flatFee: 0 },
    },
  },
  {
    slug: "coinjar",
    name: "CoinJar Exchange",
    currencies: ["AUD", "GBP", "USD"],
    assets: ["USDC", "USDT"],
    networks: { USDC: ["ethereum", "solana", "polygon", "arbitrum", "base"], USDT: ["ethereum", "solana"] },
    takerRate: 0.001,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://support.coinjar.com/hc/en-us/articles/202964015-CoinJar-Exchange-Fees",
    tradeUrl: (asset, currency) => `https://exchange.coinjar.com/trade/${asset}${currency}`,
    rails: {
      AUD: { method: "NPP / Osko bank transfer", availability: "Verified Australian CoinJar accounts", timing: "Minutes to 1 business day", minimum: 10, flatFee: 0 },
      GBP: { method: "UK Faster Payments", availability: "Verified UK CoinJar accounts (FCA-registered)", timing: "Minutes", minimum: 10, flatFee: 0 },
      USD: { method: "US ACH / wire", availability: "Eligible US CoinJar accounts", timing: "1–3 business days", minimum: 10, flatFee: 0 },
    },
    restriction: (asset, _network, currency) => currency === "USD" && asset === "USDT" ? "CoinJar USD order book is listed for USDC; switch to USDC." : null,
  },
  {
    slug: "upbit",
    name: "Upbit",
    currencies: ["KRW", "SGD", "IDR", "THB"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "solana", "polygon", "arbitrum"], USDT: ["ethereum", "tron", "solana", "aptos"] },
    takerRate: 0.0005,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://upbit.com/service_center/guide",
    tradeUrl: (asset, currency) => {
      const host = currency === "SGD"
        ? "https://sg.upbit.com"
        : currency === "IDR"
          ? "https://id.upbit.com"
          : currency === "THB"
            ? "https://th.upbit.com"
            : "https://upbit.com";
      return `${host}/exchange?code=CRIX.UPBIT.${currency}-${asset}`;
    },
    rails: {
      KRW: { method: "Kbank real-name KRW withdrawal", availability: "Verified Korean residents with linked Kbank account", timing: "Minutes", minimum: 5000, flatFee: 1000, takerRate: 0.0005, feesUrl: "https://upbit.com/service_center/guide" },
      SGD: { method: "FAST bank transfer", availability: "Verified Upbit Singapore accounts (MAS-licensed)", timing: "Minutes to 1 business day", minimum: 10, flatFee: 0, takerRate: 0.0025, feesUrl: "https://sg.upbit.com/service_center/guide", withdrawalFeeUnpublished: true },
      IDR: { method: "Indonesian local bank transfer", availability: "Verified Upbit Indonesia accounts (Bappebti/OJK registered)", timing: "Minutes to same day", minimum: 100000, flatFee: 25000, takerRate: 0.0025, feesUrl: "https://id.upbit.com/service_center/guide" },
      THB: { method: "Thai PromptPay / local bank", availability: "Verified Upbit Thailand accounts (Thai SEC-licensed)", timing: "Minutes to same day", minimum: 20, flatFee: 20, takerRate: 0.0025, feesUrl: "https://th.upbit.com/service_center/guide" },
    },
    restriction: (asset, _network, currency) => {
      if (currency !== "KRW" && asset === "USDC") {
        return `Upbit ${currency} order book is listed on USDT only; switch to USDT.`;
      }
      return null;
    },
  },
  {
    slug: "bithumb",
    name: "Bithumb",
    currencies: ["KRW"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "solana", "arbitrum", "base"], USDT: ["ethereum", "tron", "solana", "ton", "aptos"] },
    takerRate: 0.0004,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.bithumb.com/react/info/fee-info",
    tradeUrl: (asset) => `https://www.bithumb.com/react/trade/order/${asset}-KRW`,
    rails: {
      KRW: { method: "KB Kookmin real-name KRW withdrawal", availability: "Verified Korean residents with linked real-name bank account", timing: "Minutes", minimum: 5000, flatFee: 1000 },
    },
  },
  {
    slug: "coinone",
    name: "Coinone",
    currencies: ["KRW"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "solana", "base"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.002,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://coinone.co.kr/info/fee",
    tradeUrl: (asset) => `https://coinone.co.kr/exchange/trade/${asset.toLowerCase()}/krw`,
    rails: {
      KRW: { method: "KakaoBank real-name KRW withdrawal", availability: "Verified Korean residents with linked KakaoBank account", timing: "Minutes", minimum: 5000, flatFee: 1000 },
    },
  },
  {
    slug: "bitoasis",
    name: "BitOasis",
    currencies: ["AED", "SAR"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "polygon", "solana"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.005,
    minTrade: 10,
    depthKind: "book",
    feesUrl: "https://bitoasis.net/en/fees",
    tradeUrl: (asset, currency) => `https://bitoasis.net/en/trade/${asset}-${currency}`,
    rails: {
      AED: { method: "UAE local bank transfer", availability: "Verified UAE BitOasis accounts (VARA-licensed)", timing: "1–2 business days", minimum: 100, flatFee: 0 },
      SAR: { method: "Saudi bank transfer", availability: "Verified Saudi BitOasis accounts", timing: "1–2 business days", minimum: 100, flatFee: 0 },
    },
  },
  {
    slug: "max-maicoin",
    name: "MAX Exchange",
    currencies: ["TWD"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "polygon", "arbitrum", "solana", "base"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.0015,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://max.maicoin.com/docs/fees",
    tradeUrl: (asset) => `https://max.maicoin.com/markets/${asset.toLowerCase()}twd`,
    rails: {
      TWD: { method: "Taiwanese bank transfer (trust account)", availability: "Verified Taiwan residents with a bound TWD bank account (FSC AML-registered)", timing: "Minutes to 1 business day", minimum: 100, flatFee: 15 },
    },
  },
  {
    slug: "quidax",
    name: "Quidax",
    currencies: ["NGN"],
    assets: ["USDT"],
    networks: { USDC: [], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.001,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://support.quidax.com/hc/en-us/articles/360004386614-Quidax-Fees",
    tradeUrl: () => "https://www.quidax.com/c/markets/usdtngn",
    rails: {
      NGN: { method: "Nigerian bank transfer", availability: "Verified Nigerian Quidax accounts (SEC Nigeria provisionally licensed)", timing: "Minutes to same day", minimum: 1000, flatFee: 100 },
    },
  },
  {
    slug: "bybit",
    name: "Bybit",
    currencies: ["EUR", "BRL", "PLN"],
    assets: ["USDT", "USDC"],
    networks: {
      USDC: ["ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "solana", "aptos"],
      USDT: ["ethereum", "avalanche", "solana", "tron", "ton", "aptos"],
    },
    takerRate: 0.001,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://www.bybit.com/en/help-center/article/Trading-Fee-Structure",
    tradeUrl: (asset, currency) => `https://www.bybit.com/en/trade/spot/${asset}/${currency}`,
    rails: {
      EUR: { method: "SEPA bank transfer", availability: "Verified eligible Bybit accounts with a SEPA bank account", timing: "Minutes to 1 business day", minimum: 10, flatFee: 1 },
      BRL: { method: "PIX instant bank transfer", availability: "Verified Brazilian Bybit accounts", timing: "Minutes", minimum: 10, flatFee: 0 },
      PLN: { method: "Polish bank transfer (ZEN / ELIXIR)", availability: "Verified Polish Bybit accounts", timing: "Minutes to 1 business day", minimum: 50, flatFee: 0 },
    },
    restriction: (asset, _network, currency) => {
      if (currency === "EUR" && asset === "USDT") return "Bybit EEA clients use USDC for EUR SEPA cash-out under MiCA; switch to USDC.";
      if ((currency === "BRL" || currency === "PLN") && asset === "USDC") return `Bybit spot depth for ${currency} is listed on USDT; switch to USDT.`;
      return null;
    },
  },
  {
    slug: "foxbit",
    name: "Foxbit",
    currencies: ["BRL"],
    assets: ["USDT", "USDC"],
    networks: { USDC: ["ethereum", "polygon", "solana", "base"], USDT: ["ethereum", "tron", "solana"] },
    takerRate: 0.005,
    minTrade: 5,
    depthKind: "book",
    feesUrl: "https://foxbit.com.br/taxas/",
    tradeUrl: (asset) => `https://app.foxbit.com.br/exchange/${asset}-BRL`,
    rails: {
      BRL: { method: "PIX instant bank transfer", availability: "Verified Brazilian Foxbit accounts (Central Bank of Brazil regulated)", timing: "Seconds to minutes", minimum: 10, flatFee: 0 },
    },
  },
  {
    slug: "ndax",
    name: "NDAX",
    currencies: ["CAD"],
    assets: ["USDC"],
    networks: { USDC: ["ethereum", "polygon", "solana", "base", "arbitrum"], USDT: [] },
    takerRate: 0.002,
    minTrade: 10,
    depthKind: "book",
    feesUrl: "https://ndax.io/en/fees",
    tradeUrl: () => "https://ndax.io/markets/usdc-cad",
    rails: {
      CAD: { method: "Interac e-Transfer / EFT", availability: "Verified Canadian NDAX accounts (FINTRAC & CSA registered)", timing: "Minutes (Interac) to 1–2 business days (EFT)", minimum: 20, flatFee: 1.5 },
    },
  },
];

/** Korean real-name retail KRW accounts are restricted to individual Korean residents. */
const PERSONAL_ONLY_VENUES = new Set<CashOutVenueSlug>(["upbit", "bithumb", "coinone"]);

export function venueSupportsProfile(
  slug: CashOutVenueSlug,
  profile: StablecoinProfile,
  currency?: ExchangeCashOutCurrency,
): boolean {
  if (profile === "business" && PERSONAL_ONLY_VENUES.has(slug)) {
    // Upbit's regional entities (SGD/IDR/THB) operate separately from Korean real-name KRW accounts.
    if (slug === "upbit" && currency && currency !== "KRW") return true;
    return false;
  }
  return true;
}

export function cashOutVenuesFor(currency: ExchangeCashOutCurrency, profile?: StablecoinProfile): CashOutVenueSpec[] {
  return GLOBAL_CASHOUT_VENUES.filter((v) => v.currencies.includes(currency) && (!profile || venueSupportsProfile(v.slug, profile, currency)));
}

export function venueDepositRestriction(venue: CashOutVenueSpec, asset: Stablecoin, network: Network, currency: ExchangeCashOutCurrency): string | null {
  if (!venue.assets.includes(asset)) return `${venue.name} lists ${venue.assets.join("/")} for ${currency}, not ${asset}.`;
  const custom = venue.restriction?.(asset, network, currency);
  if (custom) return custom;
  if (!venue.networks[asset].includes(network)) return `${venue.name} does not list ${asset} deposits on ${NETWORKS[network].label}. Choose a supported network.`;
  return null;
}

export type CashOutSide = "sell" | "buy";

export interface CashOutQuote {
  gross: number;
  tradingFee: number;
  withdrawalFee: number;
  payout: number;
  averagePrice: number;
  observedAt: string;
}

export interface CashOutVenueQuote {
  slug: CashOutVenueSlug;
  name: string;
  method: string;
  availability: string;
  timing: string;
  minimum: number;
  takerRate: number;
  depthKind: "book" | "top";
  feesUrl: string;
  tradeUrl: string;
  withdrawalFeeUnpublished?: boolean;
  quote: CashOutQuote | null;
  reason?: string;
}

export type CashOutResponse =
  | { locked: true }
  | { locked: false; side?: CashOutSide; quote: CashOutQuote | null; reason?: string; venues?: CashOutVenueQuote[] };

export const fiat = (value: number, currency: ExchangeCashOutCurrency) =>
  new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "code" }).format(value);
