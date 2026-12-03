import type { MarketCoverageProvider, PriceRow } from "@railor/core";
import { formatProviderFee } from "./fee-level";
import { priceStatus, providerIdentity, type PriceStatusKind } from "./price-display";
import { isPartialPublishedReference } from "./price-sort";
import { providerFacts } from "./provider-facts";

export type ReceiveChannel = "bank" | "collection" | "wallet" | "upi_mobile" | "cash";

export interface ReceiveChannelMeta {
  id: ReceiveChannel;
  label: string;
  shortLabel: string;
  tagline: string;
  whereItLands: (to: string, rail: string) => string;
  accountRequirement: string;
  accountNeeded: boolean;
  detailsNeeded: (to: string) => string[];
}

export interface ReceiveStep {
  title: string;
  detail: string;
}

export interface ReceiveCorridorNote {
  label: string;
  detail: string;
  sourceUrl?: string;
  sourceLabel?: string;
}

export interface ProviderReceiveGuide {
  slug: string;
  provider: string;
  from: string;
  to: string;
  primaryChannel: ReceiveChannel;
  channels: ReceiveChannel[];
  channelLabels: string[];
  whereItLands: string;
  railSummary: string;
  accountNeeded: boolean;
  accountBadge: string;
  timing: string | null;
  paperwork: string | null;
  feeSummary: string | null;
  steps: ReceiveStep[];
  detailsNeeded: string[];
  corridorNote: ReceiveCorridorNote | null;
  sourceUrl: string | null;
  statusKind: PriceStatusKind;
  statusLabel: string;
  partial: boolean;
  isLivePriced: boolean;
  recipientAmount: number | null;
}

export interface ReceiveChannelOption {
  slug: string;
  provider: string;
  whereItLands: string;
  timing: string | null;
  accountNeeded: boolean;
  accountBadge: string;
  recipientAmount: number | null;
  partial: boolean;
  isCandidateOnly: boolean;
  sourceUrl: string | null;
}

export interface ReceiveChannelGroup {
  channel: ReceiveChannel;
  label: string;
  shortLabel: string;
  tagline: string;
  whereItLands: string;
  accountNeeded: boolean;
  accountRequirement: string;
  detailsNeeded: string[];
  corridorNote: ReceiveCorridorNote | null;
  providers: ReceiveChannelOption[];
}

const RBI_MTSS_URL = "https://rbi.org.in/SCRIPTs/BS_ViewMasDirections.aspx?id=10868";
const RBI_EFIRA_URL = "https://www.rbi.org.in/";

const COLLECTION_SLUGS = new Set([
  "dashx",
  "skydo",
  "xflow",
  "infinity",
  "zendt",
  "mulya",
  "payglocal",
  "razorpay",
  "razorpayx",
  "winvesta",
  "salt",
  "refrens",
  "karbon",
  "cashfree",
  "pingpong",
  "payzoll",
  "eximpe",
  "toucan-payments",
  "dodo-payments",
  "payoneer",
  "airwallex",
  "worldfirst",
]);

const WALLET_SLUGS = new Set([
  "wise",
  "revolut",
  "paypal",
  "payoneer",
  "airwallex",
  "worldfirst",
  "skrill",
  "paysera",
  "bunq",
]);

const CASH_SLUGS = new Set([
  "western-union",
  "moneygram",
  "ria",
  "remitly",
  "xoom",
  "worldremit",
]);

const UPI_INR_SLUGS = new Set([
  "wise",
  "remitly",
  "western-union",
  "moneygram",
  "ria",
  "xoom",
  "instarem",
  "revolut",
  "panda-remit",
]);

const MOBILE_WALLET_CURRENCIES = new Set(["INR", "PHP", "KES", "PKR", "BDT", "NPR", "NGN", "GHS"]);

export const RECEIVE_CHANNELS: ReceiveChannelMeta[] = [
  {
    id: "collection",
    label: "Export / freelancer account -> bank",
    shortLabel: "Collection account",
    tagline: "Receive a foreign local account number to collect client payments, then auto-settle to your home bank.",
    whereItLands: (to, rail) => `Collected abroad, then settled into your ${to} bank account (${rail})`,
    accountRequirement: "Receiver account & KYC required with the provider",
    accountNeeded: true,
    detailsNeeded: (to) =>
      to.toUpperCase() === "INR"
        ? [
            "Linked Indian bank account number & 11-character IFSC code",
            "PAN card and matching bank account holder name",
            "Export invoice / client contract & purpose code for AD-I settlement",
            "Cancelled cheque or bank statement if requested during onboarding",
          ]
        : [
            `Linked local ${to} bank account details`,
            "Verified identity / business KYC with the receiving provider",
            "Client invoice or service agreement for compliance checks",
          ],
  },
  {
    id: "bank",
    label: "Direct to bank",
    shortLabel: "Bank deposit",
    tagline: "Sender enters your bank details; converted funds land straight in your bank account.",
    whereItLands: (to, rail) => `Directly in your ${to} bank account via ${rail}`,
    accountRequirement: "No provider account needed by recipient",
    accountNeeded: false,
    detailsNeeded: (to) => bankDetailsForCurrency(to),
  },
  {
    id: "wallet",
    label: "Multi-currency wallet",
    shortLabel: "Provider wallet",
    tagline: "Funds arrive in an app balance in the target currency; hold, spend on card, or withdraw to your bank.",
    whereItLands: (to, rail) => `In your provider ${to} balance first, then withdraw via ${rail}`,
    accountRequirement: "Recipient must hold an account/wallet with this provider",
    accountNeeded: true,
    detailsNeeded: (to) => [
      "Verified account or email/tag registered with the provider",
      `Linked ${to} bank account if you later withdraw from the wallet`,
    ],
  },
  {
    id: "upi_mobile",
    label: "UPI / instant mobile wallet",
    shortLabel: "UPI / mobile wallet",
    tagline: "Instant payout into a linked phone-number rail or mobile wallet without entering full bank numbers.",
    whereItLands: (to) =>
      to.toUpperCase() === "INR"
        ? "Into the bank account linked to your UPI ID (name@bank)"
        : `Into your registered ${to} mobile wallet`,
    accountRequirement: "No provider account needed if receiving straight to UPI",
    accountNeeded: false,
    detailsNeeded: (to) =>
      to.toUpperCase() === "INR"
        ? [
            "Active UPI ID / VPA (e.g. name@okicici or mobile@ybl)",
            "Recipient full legal name matching the UPI-linked bank account",
          ]
        : [
            "Registered mobile wallet number & carrier/wallet provider name",
            "Recipient full legal name matching wallet KYC",
          ],
  },
  {
    id: "cash",
    label: "Cash pickup",
    shortLabel: "Cash pickup",
    tagline: "Collect physical cash at a local agent branch using photo ID and transfer reference number.",
    whereItLands: (to) => `Physical ${to} cash collected in person at a payout agent`,
    accountRequirement: "No bank or provider account needed",
    accountNeeded: false,
    detailsNeeded: () => [
      "Unexpired government-issued photo ID matching sender's recipient spelling",
      "Transfer control / MTCN / reference PIN from the sender",
    ],
  },
];

const CHANNEL_META_MAP = new Map<ReceiveChannel, ReceiveChannelMeta>(
  RECEIVE_CHANNELS.map((c) => [c.id, c]),
);

export function localReceiveRail(currency: string): string {
  switch (currency.toUpperCase()) {
    case "INR":
      return "IMPS, NEFT, or RTGS";
    case "EUR":
      return "SEPA or SEPA Instant";
    case "GBP":
      return "Faster Payments or CHAPS";
    case "USD":
      return "ACH or domestic wire";
    case "SGD":
      return "FAST or GIRO";
    case "AED":
      return "UAEFTS / AANI local transfer";
    case "AUD":
      return "NPP / PayID or BSB";
    case "CAD":
      return "EFT or Interac e-Transfer";
    case "PHP":
      return "InstaPay or PESONet";
    case "MXN":
      return "SPEI";
    case "BRL":
      return "PIX";
    case "JPY":
      return "Zengin local transfer";
    case "MYR":
      return "DuitNow / IBG";
    default:
      return "local bank transfer or SWIFT";
  }
}

function bankDetailsForCurrency(currency: string): string[] {
  switch (currency.toUpperCase()) {
    case "INR":
      return [
        "Bank account number & 11-character IFSC code",
        "Account holder full name (must match bank passbook)",
        "Bank & branch name (and NRE/NRO/Resident account type if asked)",
      ];
    case "EUR":
      return [
        "IBAN (International Bank Account Number)",
        "BIC / SWIFT code if requested",
        "Account holder full name",
      ];
    case "GBP":
      return [
        "6-digit UK sort code & 8-digit account number",
        "Account holder full name",
      ];
    case "USD":
      return [
        "9-digit ABA routing number & US bank account number",
        "Account type (Checking or Savings) & holder name",
      ];
    case "AED":
      return [
        "23-character UAE IBAN",
        "BIC / SWIFT code & recipient full name",
      ];
    case "AUD":
      return [
        "6-digit BSB code & account number (or PayID)",
        "Account holder full name",
      ];
    case "CAD":
      return [
        "Institution number, 5-digit transit number, and account number",
        "Account holder full name",
      ];
    case "SGD":
      return [
        "Bank code & Singapore account number (or PayNow ID)",
        "Account holder full name",
      ];
    default:
      return [
        `${currency.toUpperCase()} bank account number / IBAN`,
        "Local bank routing code or BIC / SWIFT",
        "Account holder full name",
      ];
  }
}

function normalizeSlug(slug: string): string {
  return providerIdentity(slug);
}

export function receiveChannelsFor(
  slug: string,
  _name: string,
  to: string,
  row?: Pick<PriceRow, "side" | "profileAssessment">,
): ReceiveChannel[] {
  const id = normalizeSlug(slug);
  const upperTo = to.toUpperCase();
  const isRecipientSide = row?.side === "recipient" || COLLECTION_SLUGS.has(id);
  const channels: ReceiveChannel[] = [];

  if (isRecipientSide) {
    channels.push("collection");
  }

  channels.push("bank");

  if (WALLET_SLUGS.has(id)) {
    channels.push("wallet");
  }

  if (
    (upperTo === "INR" && UPI_INR_SLUGS.has(id)) ||
    (upperTo !== "INR" && MOBILE_WALLET_CURRENCIES.has(upperTo) && CASH_SLUGS.has(id))
  ) {
    channels.push("upi_mobile");
  }

  if (CASH_SLUGS.has(id)) {
    channels.push("cash");
  }

  return Array.from(new Set(channels));
}

function corridorNoteFor(channel: ReceiveChannel, to: string): ReceiveCorridorNote | null {
  const upperTo = to.toUpperCase();
  if (upperTo === "INR") {
    if (channel === "cash") {
      return {
        label: "RBI ₹50,000 cash limit",
        detail:
          "Under RBI MTSS guidelines, cash payouts in India are capped at ₹50,000 per remittance; higher amounts must go to a bank account.",
        sourceUrl: RBI_MTSS_URL,
        sourceLabel: "RBI MTSS Master Direction",
      };
    }
    if (channel === "collection") {
      return {
        label: "AD-I bank & e-FIRA proof",
        detail:
          "Indian export/freelance collections settle via an RBI-authorised AD-I bank or PA-CB partner and typically issue an e-FIRA / FIRC for tax & GST filing.",
        sourceUrl: RBI_EFIRA_URL,
        sourceLabel: "RBI",
      };
    }
  }
  return null;
}

function buildProviderSteps(
  slug: string,
  name: string,
  from: string,
  to: string,
  primary: ReceiveChannel,
  rail: string,
): ReceiveStep[] {
  const upperFrom = from.toUpperCase();
  const upperTo = to.toUpperCase();

  if (primary === "collection") {
    return [
      {
        title: `Open and verify your ${name} account`,
        detail: `Complete KYC on ${name} and link the local ${upperTo} bank account where payouts should land.`,
      },
      {
        title: `Share local ${upperFrom} receiving details with your payer`,
        detail: `Give your client or marketplace the local ${upperFrom} collection details from ${name} so they pay like a domestic transfer.`,
      },
      {
        title: `Receive ${upperTo} in your linked bank account`,
        detail: `${name} converts the incoming ${upperFrom} and settles ${upperTo} directly into your bank via ${rail}.`,
      },
    ];
  }

  if (primary === "wallet") {
    return [
      {
        title: `Receive into your ${name} ${upperTo} balance`,
        detail: `The sender pays into your ${name} account, or converts directly inside ${name}.`,
      },
      {
        title: `Hold, spend, or initiate a withdrawal`,
        detail: `Keep ${upperTo} in your ${name} balance or withdraw it to your local bank.`,
      },
      {
        title: `Land ${upperTo} in your bank via ${rail}`,
        detail: `Withdrawals settle into your linked ${upperTo} bank account.`,
      },
    ];
  }

  return [
    {
      title: `Share your ${upperTo} receiving details with the sender`,
      detail:
        upperTo === "INR"
          ? `Provide your bank account number, 11-character IFSC code${UPI_INR_SLUGS.has(normalizeSlug(slug)) ? " (or UPI ID)" : ""}, and legal name.`
          : `Provide the ${upperTo} bank details required for ${rail}.`,
    },
    {
      title: `Sender pays in ${upperFrom} on ${name}`,
      detail: `Only the sender needs a ${name} login; you do not need to create a ${name} account to receive a bank payout.`,
    },
    {
      title: `${upperTo} lands in your bank account`,
      detail: `Your bank receives the payout in ${upperTo} over ${rail}.`,
    },
  ];
}

function firstMeaningfulSettlement(lines: string[] | undefined): string | null {
  if (!lines?.length) return null;
  const line = lines.find((entry) => entry.trim() && !/not verified/i.test(entry));
  return line ?? null;
}

function firstMeaningfulPaperwork(
  receipt: string | null | undefined,
  documents: string[] | undefined,
  factLines: string[] | undefined,
): string | null {
  if (receipt && receipt.trim()) return receipt.trim();
  if (documents?.length) {
    const clean = documents.filter((d) => d.trim() && !/provider confirmation required/i.test(d));
    if (clean.length) return clean.join(" · ");
  }
  if (factLines?.length) return factLines[0] ?? null;
  return null;
}

export function receiveGuideForProvider(
  row: PriceRow,
  from: string,
  to: string,
): ProviderReceiveGuide {
  const upperFrom = from.toUpperCase();
  const upperTo = to.toUpperCase();
  const rail = localReceiveRail(upperTo);
  const channels = receiveChannelsFor(row.providerSlug, row.providerName, upperTo, row);
  const primary = channels[0] ?? "bank";
  const primaryMeta = CHANNEL_META_MAP.get(primary)!;
  const facts = providerFacts(row.providerSlug, { from: upperFrom, to: upperTo });
  const assessment = row.profileAssessment;
  const status = priceStatus(row);
  const partial = isPartialPublishedReference(row);

  const accountNeeded = primaryMeta.accountNeeded;
  const accountBadge = accountNeeded
    ? `Account with ${row.providerName} needed`
    : `No ${row.providerName} account needed`;

  const settlementLine = firstMeaningfulSettlement(assessment?.settlement);
  const whereItLands =
    settlementLine ??
    (primary === "collection"
      ? `Your linked ${upperTo} bank account via ${rail} (after ${row.providerName} collects ${upperFrom})`
      : primaryMeta.whereItLands(upperTo, rail));

  const timing = row.delivery ?? facts?.delivery?.label ?? null;
  const paperwork = firstMeaningfulPaperwork(
    row.receipt,
    assessment?.documents,
    facts?.paperwork?.lines,
  );
  const feeSummary = formatProviderFee(row, upperFrom);

  const steps = buildProviderSteps(
    row.providerSlug,
    row.providerName,
    upperFrom,
    upperTo,
    primary,
    rail,
  );
  const detailsNeeded = primaryMeta.detailsNeeded(upperTo);
  const corridorNote = corridorNoteFor(primary, upperTo);
  const sourceUrl =
    row.source?.url ??
    assessment?.sources?.[0]?.url ??
    facts?.delivery?.sources?.[0]?.url ??
    facts?.paperwork?.sources?.[0]?.url ??
    facts?.fees?.sources?.[0]?.url ??
    null;

  return {
    slug: row.providerSlug,
    provider: row.providerName,
    from: upperFrom,
    to: upperTo,
    primaryChannel: primary,
    channels,
    channelLabels: channels.map((ch) => CHANNEL_META_MAP.get(ch)!.shortLabel),
    whereItLands,
    railSummary: rail,
    accountNeeded,
    accountBadge,
    timing,
    paperwork,
    feeSummary,
    steps,
    detailsNeeded,
    corridorNote,
    sourceUrl,
    statusKind: status.kind,
    statusLabel: status.label,
    partial,
    isLivePriced: row.recipientAmount != null && !partial,
    recipientAmount: row.recipientAmount ?? null,
  };
}

function compareOptionOrder(a: ReceiveChannelOption, b: ReceiveChannelOption): number {
  const rank = (o: ReceiveChannelOption) => {
    if (!o.isCandidateOnly && !o.partial && o.recipientAmount != null) return 0;
    if (!o.isCandidateOnly && o.recipientAmount != null) return 1;
    if (!o.isCandidateOnly) return 2;
    return 3;
  };
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (a.recipientAmount != null && b.recipientAmount != null && a.recipientAmount !== b.recipientAmount) {
    return b.recipientAmount - a.recipientAmount;
  }
  return a.provider.localeCompare(b.provider);
}

export function howToReceive(input: {
  rows: PriceRow[];
  candidates?: MarketCoverageProvider[];
  from: string;
  to: string;
  receiving?: boolean;
}): ReceiveChannelGroup[] {
  const upperFrom = input.from.toUpperCase();
  const upperTo = input.to.toUpperCase();
  const rail = localReceiveRail(upperTo);
  const bucket = new Map<ReceiveChannel, Map<string, ReceiveChannelOption>>();

  for (const meta of RECEIVE_CHANNELS) {
    bucket.set(meta.id, new Map());
  }

  for (const row of input.rows) {
    const partial = isPartialPublishedReference(row);
    const channels = receiveChannelsFor(row.providerSlug, row.providerName, upperTo, row);
    const guide = receiveGuideForProvider(row, upperFrom, upperTo);

    for (const ch of channels) {
      const meta = CHANNEL_META_MAP.get(ch)!;
      const map = bucket.get(ch)!;
      if (!map.has(row.providerSlug)) {
        map.set(row.providerSlug, {
          slug: row.providerSlug,
          provider: row.providerName,
          whereItLands:
            ch === guide.primaryChannel ? guide.whereItLands : meta.whereItLands(upperTo, rail),
          timing: guide.timing,
          accountNeeded: meta.accountNeeded,
          accountBadge: meta.accountNeeded
            ? `Account with ${row.providerName} needed`
            : `No ${row.providerName} account needed`,
          recipientAmount: row.recipientAmount ?? null,
          partial,
          isCandidateOnly: false,
          sourceUrl: guide.sourceUrl,
        });
      }
    }
  }

  for (const cand of input.candidates ?? []) {
    const channels = receiveChannelsFor(cand.providerSlug, cand.providerName, upperTo);
    const facts = providerFacts(cand.providerSlug, { from: upperFrom, to: upperTo });
    const candSourceUrl =
      cand.websiteUrl ??
      cand.profileAssessment?.sources?.[0]?.url ??
      facts?.delivery?.sources?.[0]?.url ??
      null;
    for (const ch of channels) {
      const meta = CHANNEL_META_MAP.get(ch)!;
      const map = bucket.get(ch)!;
      if (!map.has(cand.providerSlug)) {
        map.set(cand.providerSlug, {
          slug: cand.providerSlug,
          provider: cand.providerName,
          whereItLands: meta.whereItLands(upperTo, rail),
          timing: facts?.delivery?.label ?? null,
          accountNeeded: meta.accountNeeded,
          accountBadge: meta.accountNeeded
            ? `Account with ${cand.providerName} needed`
            : `No ${cand.providerName} account needed`,
          recipientAmount: null,
          partial: false,
          isCandidateOnly: true,
          sourceUrl: candSourceUrl,
        });
      }
    }
  }

  const suppressCollection = input.receiving === false;

  return RECEIVE_CHANNELS.filter((meta) => {
    if (suppressCollection && meta.id === "collection") return false;
    return (bucket.get(meta.id)?.size ?? 0) > 0;
  }).map((meta) => ({
    channel: meta.id,
    label: meta.label,
    shortLabel: meta.shortLabel,
    tagline: meta.tagline,
    whereItLands: meta.whereItLands(upperTo, rail),
    accountNeeded: meta.accountNeeded,
    accountRequirement: meta.accountRequirement,
    detailsNeeded: meta.detailsNeeded(upperTo),
    corridorNote: corridorNoteFor(meta.id, upperTo),
    providers: Array.from(bucket.get(meta.id)!.values()).sort(compareOptionOrder),
  }));
}
