export interface CompareProviderOption {
  value: string;
  label: string;
  category: string;
  description?: string | null;
  products?: string[];
  countryCount?: number;
  currencyCount?: number;
}

/** Curated direct peer groups so picking Provider 1 floats the closest real competitors first. */
const PEER_CLUSTERS: readonly (readonly string[])[] = [
  ["airwallex", "wise", "payoneer", "revolut", "nium", "ofx", "mercury", "currencies-direct", "stripe", "rapyd"],
  ["skydo", "payzoll", "xflow", "infinity", "briskpe", "dashx", "razorpay", "wise", "payoneer", "mulya", "winvesta"],
  ["wise", "remitly", "revolut", "xoom", "western-union", "moneygram", "world-remit", "taptap-send", "atlantic-money", "xe"],
  ["coindcx", "wazirx", "zebpay", "coinswitch", "giottus", "flitpay", "mudrex", "suncrypto", "koinbx", "disburz", "ledgerpe"],
  ["kraken", "coinbase", "binance", "bitvavo", "gemini", "bybit", "bitso", "luno", "valr", "independent-reserve"],
  ["tether", "circle", "bridge", "1money", "sphere", "brale", "xerof", "dashx", "xflow", "transak", "moonpay"],
  ["hdfc-bank", "icici-bank", "sbi", "axis-bank", "kotak-mahindra-bank", "indusind-bank", "wise", "remitly"],
];

const POPULAR_PAIRS: ReadonlyArray<[string, string]> = [
  ["airwallex", "wise"],
  ["skydo", "payzoll"],
  ["wise", "remitly"],
  ["payoneer", "xflow"],
  ["coindcx", "wazirx"],
  ["kraken", "coinbase"],
];

function peerClusterBonus(left: string, right: string): number {
  let best = 0;
  for (const cluster of PEER_CLUSTERS) {
    const a = cluster.indexOf(left);
    const b = cluster.indexOf(right);
    if (a >= 0 && b >= 0) {
      // Earlier entries in a matching cluster are stronger direct competitors.
      best = Math.max(best, 80 - b * 4);
    }
  }
  return best;
}

function peerScore(first: CompareProviderOption, candidate: CompareProviderOption): number {
  let score = peerClusterBonus(first.value, candidate.value);
  if (candidate.category && candidate.category === first.category) score += 40;
  if (first.products?.length && candidate.products?.length) {
    const shared = candidate.products.filter(product => first.products!.includes(product)).length;
    score += shared * 12;
  }
  if ((candidate.countryCount ?? 0) > 0) score += 8;
  if ((candidate.currencyCount ?? 0) > 0) score += 5;
  return score;
}

/** Sorts Provider 2 options with the closest peers for Provider 1 floated to the top. */
export function rankSecondProviders(
  firstSlug: string,
  all: readonly CompareProviderOption[],
): CompareProviderOption[] {
  const others = all.filter(item => item.value !== firstSlug);
  const first = all.find(item => item.value === firstSlug);
  if (!first) return others;
  return [...others].sort((a, b) => peerScore(first, b) - peerScore(first, a) || a.label.localeCompare(b.label));
}

/** Returns top direct-competitor chips to suggest once Provider 1 is selected. */
export function suggestedPeersFor(
  firstSlug: string,
  all: readonly CompareProviderOption[],
  limit = 6,
): CompareProviderOption[] {
  if (!firstSlug) return [];
  return rankSecondProviders(firstSlug, all).slice(0, limit);
}

/** Curated one-click matchup pairs filtered to providers present in the catalog. */
export function popularMatchups(
  all: readonly CompareProviderOption[],
  limit = 4,
): Array<[CompareProviderOption, CompareProviderOption]> {
  const bySlug = new Map(all.map(item => [item.value, item]));
  const out: Array<[CompareProviderOption, CompareProviderOption]> = [];
  for (const [left, right] of POPULAR_PAIRS) {
    const a = bySlug.get(left);
    const b = bySlug.get(right);
    if (a && b) out.push([a, b]);
    if (out.length >= limit) break;
  }
  return out;
}
