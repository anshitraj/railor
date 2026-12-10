import type { PriceRow } from "@railor/core";
import { localReceiveRail, receiveChannelsFor } from "./how-to-receive";
import { providerIdentity } from "./price-display";
import { providerFacts } from "./provider-facts";

export type OverviewJourneyKind = "crypto" | "collection" | "wallet" | "bank";
export type OverviewStepIcon = "send" | "wallet" | "provider" | "bank" | "phone" | "cash";

export interface OverviewJourneyStep {
  title: string;
  detail: string;
  icon: OverviewStepIcon;
  highlightProvider?: boolean;
}

export interface OverviewJourney {
  kind: OverviewJourneyKind;
  heading: string;
  requirementLabel: string;
  whereBadge: string;
  steps: [OverviewJourneyStep, OverviewJourneyStep, OverviewJourneyStep];
}

const CRYPTO_SLUGS = new Set([
  "sling",
  "sling-money",
  "copperx",
  "transak",
  "moonpay",
  "ramp-network",
  "banxa",
  "coinbase",
  "kraken",
  "binance",
  "okx",
  "bybit",
  "bitstamp",
  "coindcx",
  "coinswitch",
  "zebpay",
  "mudrex",
  "onramp-money",
  "alchemy-pay",
  "mercuryo",
  "sardine",
  "sphere",
  "bridge",
  "circle",
  "bitso",
  "ripio",
  "luno",
  "valr",
  "yellow-card",
  "chipper-cash",
  "phantom",
  "metamask",
  "bitvavo",
  "gemini",
  "buda",
  "indodax",
  "bitkub",
  "independent-reserve",
  "btc-markets",
  "coinjar",
  "upbit",
  "bithumb",
  "coinone",
  "bitoasis",
  "max-maicoin",
  "quidax",
  "foxbit",
  "ndax",
  "wazirx",
  "giottus",
  "flitpay",
  "suncrypto",
  "koinbx",
]);

const CRYPTO_TEXT_RE = /\b(usdc|usdt|stablecoin|crypto|on-chain|web3|blockchain|self-custody|solana|polygon|ethereum|arbitrum|base chain)\b/i;

export function isCryptoProvider(row: PriceRow, fundingMethod?: string | null): boolean {
  const slug = providerIdentity(row.providerSlug);
  if (CRYPTO_SLUGS.has(slug)) return true;
  const corpus = [
    row.providerName,
    row.product?.label,
    fundingMethod,
    ...(row.notes ?? []),
    ...(row.profileAssessment?.settlement ?? []),
  ]
    .filter(Boolean)
    .join(" ");
  return CRYPTO_TEXT_RE.test(corpus);
}

/**
 * Builds the 3-step send/receive journey shown in a provider's Overview tab.
 * Adapts to crypto/wallet rails, receiving/export collection accounts, provider wallets,
 * and direct bank/UPI/cash transfers using only documented provider facts.
 */
export function buildOverviewJourney({
  row,
  from,
  to,
  fundingMethod,
  receiving = false,
}: {
  row: PriceRow;
  from: string;
  to: string;
  fundingMethod?: string | null;
  receiving?: boolean;
}): OverviewJourney {
  const upperFrom = from.trim().toUpperCase();
  const upperTo = to.trim().toUpperCase();
  const name = row.providerName.split(" · ")[0]?.trim() || row.providerName;
  const rail = localReceiveRail(upperTo);
  const channels = receiveChannelsFor(row.providerSlug, name, upperTo, row);
  const primary = channels[0] ?? "bank";
  const facts = row.providerSlug ? providerFacts(row.providerSlug, { from: upperFrom, to: upperTo }) : null;
  const receiptText = row.profileAssessment?.payment?.receipt?.label ?? row.receipt ?? null;
  const supportsUpi = channels.includes("upi_mobile") && upperTo === "INR";
  const supportsCash = channels.includes("cash");
  const rawFunding = fundingMethod?.trim() || "";
  const isGenericAppFunding = /^transfer\s+app$/i.test(rawFunding);
  const cleanFunding = !rawFunding || isGenericAppFunding ? "bank transfer" : rawFunding;

  if (isCryptoProvider(row, fundingMethod)) {
    return {
      kind: "crypto",
      heading: `How you transfer with ${name}`,
      requirementLabel: "Crypto wallet or exchange account needed",
      whereBadge: `Wallet / ${upperTo} bank`,
      steps: [
        {
          title: `Fund with ${upperFrom} or a crypto wallet`,
          detail: `Connect your self-custody wallet or exchange account, or pay via ${cleanFunding} on ${name}.`,
          icon: "wallet",
        },
        {
          title: `${name} converts on-chain & routes`,
          detail: `${name} settles across its stablecoin/crypto rail and converts into ${upperTo}.`,
          icon: "provider",
          highlightProvider: true,
        },
        {
          title: `Receive ${upperTo} in your bank or wallet`,
          detail: `Withdraw ${upperTo} to your linked local bank (${rail})${supportsUpi ? " or UPI" : ""}, or hold in a wallet.`,
          icon: "bank",
        },
      ],
    };
  }

  if (primary === "collection" || row.side === "recipient") {
    return {
      kind: "collection",
      heading: `How you get paid with ${name}`,
      requirementLabel: `${name} receiving account + ${upperTo} bank`,
      whereBadge: `Lands in your ${upperTo} bank`,
      steps: [
        {
          title: `Share local ${upperFrom} details`,
          detail: `Open your ${name} account, link your ${upperTo} bank, and give your client or marketplace ${name}’s local ${upperFrom} receiving details.`,
          icon: "send",
        },
        {
          title: `${name} collects & converts ${upperFrom}`,
          detail: `Your payer sends ${upperFrom} like a domestic transfer; ${name} converts it to ${upperTo}${facts?.delivery?.label ? ` (${facts.delivery.label})` : ""}.`,
          icon: "provider",
          highlightProvider: true,
        },
        {
          title: `Receive ${upperTo} in your bank`,
          detail: `Funds settle into your linked ${upperTo} bank account via ${rail}${receiptText ? ` · ${receiptText}` : ""}.`,
          icon: "bank",
        },
      ],
    };
  }

  if (primary === "wallet") {
    return {
      kind: "wallet",
      heading: receiving ? `How you receive with ${name}` : `How you send with ${name}`,
      requirementLabel: `${name} balance or direct ${upperTo} bank`,
      whereBadge: `${name} wallet / ${upperTo} bank`,
      steps: [
        {
          title: receiving ? `Receive ${upperFrom} via ${name}` : `Fund ${upperFrom} on ${name}`,
          detail: receiving
            ? `Payer sends ${upperFrom} into your ${name} account or directly to your ${upperTo} bank details.`
            : `Pay in ${upperFrom} using ${cleanFunding} from your ${name} account.`,
          icon: "wallet",
        },
        {
          title: `${name} converts ${upperFrom} → ${upperTo}`,
          detail: `${name} locks the exchange rate and routes the converted ${upperTo} payout.`,
          icon: "provider",
          highlightProvider: true,
        },
        {
          title: `Land ${upperTo} in bank or wallet`,
          detail: `Keep ${upperTo} in your ${name} balance or settle into a local bank via ${rail}${supportsUpi ? " / UPI" : ""}.`,
          icon: "bank",
        },
      ],
    };
  }

  const isSwiftWire = Boolean(
    (row.paymentMethods?.includes("wire") && !row.paymentMethods?.includes("transfer_service"))
    || /\b(?:wire|swift)\b/i.test(fundingMethod ?? ""),
  );

  return {
    kind: "bank",
    heading: receiving ? `How you receive via ${name}` : `How you send via ${name}`,
    requirementLabel: `No ${name} account needed to receive`,
    whereBadge: supportsUpi ? `${upperTo} bank or UPI` : `${upperTo} bank account`,
    steps: [
      {
        title: receiving
          ? `Share your ${upperTo} bank details`
          : isGenericAppFunding
            ? `Pay ${upperFrom} in ${name}`
            : `Pay ${upperFrom} via ${cleanFunding}`,
        detail: receiving
          ? `Give the sender your ${upperTo} bank details${supportsUpi ? " or UPI ID" : ""}; only the sender needs a ${name} login.`
          : isGenericAppFunding
            ? `Start the transfer in the ${name} app and fund ${upperFrom} with your linked debit card or bank account.`
            : `Start the transfer on ${name} and fund ${upperFrom} with ${cleanFunding}.`,
        icon: "send",
      },
      {
        title: `${name} converts & transmits`,
        detail: isSwiftWire
          ? `${name} converts ${upperFrom} and wires funds via SWIFT / partner bank rails.`
          : `${name} converts ${upperFrom} into ${upperTo} and dispatches over its local payout rail.`,
        icon: "provider",
        highlightProvider: true,
      },
      {
        title: `Delivered to ${upperTo} bank${supportsUpi ? " or UPI" : ""}`,
        detail: `Recipient receives ${upperTo} straight in their bank via ${rail}${supportsUpi ? " or instant UPI" : ""}${supportsCash ? " (cash pickup also available)" : ""}.`,
        icon: supportsUpi ? "phone" : supportsCash ? "cash" : "bank",
      },
    ],
  };
}
