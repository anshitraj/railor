/**
 * What kind of question a fintech is asking Sunday. The answer's shape, the
 * research plan and the checks all follow from it, so a question about building
 * a neobank is not answered with a price table.
 *
 * Plain patterns, no model call: it has to give the same route every time.
 */
import { isContactQuestion, isGatewayQuestion, isPartnerQuestion } from "./partners";

export type SundayAsk =
  /** Where do we stand against rivals on price, news and complaints. */
  | "price"
  /** Who can collect, pay out or ramp in a market. */
  | "partner"
  /** Who can take payments from our customers, and what they charge. */
  | "gateway"
  /** How do we reach a company. */
  | "contact"
  /** Who could become our customer. */
  | "clients"
  /** What do we need to launch or add a product, and who supplies it. */
  | "build"
  /** A direct question: a licence, a rule, how to join something, who a company is. */
  | "research";

const COMPLAINTS = /\bcomplain\w*|\breviews?\b/i;

const CLIENTS = [
  /\b(find|get|win|identify|source|looking for|searching for|need|want)\b(?:\s+(?!(?:our|my|their|its|for|from|of|what|how|why|where|which|who|do|does|did|if)\b)[\w'-]+){0,4}\s+(clients?|customers?|leads?|prospects?|buyers?)\b/i,
  /\blist of (?:[\w'-]+\s+){0,3}(clients|customers|leads|prospects|buyers)\b/i,
  /\b(potential|prospective)\s+(?:[\w'-]+\s+){0,2}(clients?|customers?|buyers?)\b/i,
  /\bleads? for (our|my|us)\b|\bbest leads\b|\b(clients|customers|buyers) for (our|my)\b/i,
  /\bwho (would|could|might|will|should) (buy|use|need|pay for)\b[^?.]*\b(our|us)\b/i,
  /\b(would|could|might) (buy|use|need) (our|from us)\b/i,
  /\bwho (should|can|could|do) we (sell|pitch|market)\b|\b(who|which [\w\s]{0,30}) should we (target|sell|pitch)\b/i,
  /\b(sell|pitch|market)(ing)?\b[^?.]{0,60}\bto (neo[\s-]?banks|fintechs|banks|remittance|exchanges|merchants|psps)\b/i,
];

// Asking about competitors, their moves, or our own standing.
const COMPETITIVE = [
  /\b(competitors?|competiti(on|ve)|rivals?|price leader|undercut\w*|threats?)\b/i,
  /\bbeat(s|ing|en)?\b[^?.]{0,20}\b(us|them|we)\b|\bwe beat\b|\bcheaper than (us|we)\b/i,
  /\bwhere (do|are) we (lose|losing|stand|rank|behind|ahead|weak)|\bhow (do|are) we (compare|stack|doing|rank)|\bour (rank|position|standing)\b/i,
  /\bcompare\b[^?.]*\b(price|prices|pricing|fees?|fx|rates?|margins?|bps)\b/i,
  /\bwho (launched|raised|exited|cut|changed|dropped|increased)\b|\b(did|has|have) [\w.& ]{2,40}?\b(launch(ed)?|added|raised|exited|changed|cut)\b/i,
];

const PRICE_WORDS = /\b(price[sd]?|pricing|fees?|fx|margins?|bps|cheap(er|est)?|expensive|rates?|corridors?|funding|news|changed|launch(ed|es)?)\b/i;
const CODES = "usd|eur|gbp|inr|aed|sar|qar|sgd|myr|idr|thb|vnd|php|pkr|bdt|lkr|npr|cny|hkd|jpy|krw|aud|nzd|cad|chf|sek|nok|dkk|pln|try|ils|egp|mad|ngn|kes|ghs|zar|tzs|ugx|rwf|xof|xaf|cdf|etb|brl|mxn|cop|ars|clp|pen|usdc|usdt";
const PAIR = new RegExp(`\\b(${CODES})\\b\\s*(to|→|->|/)\\s*\\b(${CODES})\\b`, "i");

const LICENCE_NEEDED =
  /\b(what|which) (?:[\w'-]+\s+){0,2}(licen[cs]es?|authori[sz]ations?|registrations?|permits?)\b[^?.]*\b(we|i)\b|\bdo (we|i) need (a|an) [\w\s'-]{0,30}(licen[cs]e|registration|authori[sz]ation)\b|\bhow (do|can) (we|i) (get|apply for|obtain) [\w\s'-]{0,30}(licen[cs]e|registration|authori[sz]ation)\b/i;
const REGULATORY =
  /\b(licen[cs]\w*|regulat\w+|travel rule|mica|fema|lrs|legal(ly)?|allowed|banned|sanctions?)\b|\bis [\w.& ]{2,40} (legit|safe|authori[sz]ed)\b|\bhow (do|can) (we|i) (join|apply|get (listed|approved|onboarded))\b/i;
const HUNTING = /\bwho (can|does|offers?|provides?|supports?|handles?|issues?|powers?)\b|\b(providers?|vendors?|partners?|suppliers?)\b/i;

const BUILDING_BLOCK =
  /\b(neo[\s-]?bank(s|ing)?|digital bank|banking[\s-]as[\s-]a[\s-]service|baas|sponsor banks?|bin sponsor(s|ship)?|card[\s-]?issu(ing|er|ers|ance)|issu(e|ing) [\w\s]{0,20}?cards?|virtual ([a-z]{3} )?(accounts?|cards?|ibans?)|named accounts?|v?ibans?|kyc|kyb|aml|custody|custodians?|wallet[\s-]?(as[\s-]a[\s-]service|infrastructure|providers?)|core[\s-]banking|yield|stablecoin (accounts?|wallets?|cards?)|usd[ct] (accounts?|wallets?|cards?)|local payouts?)\b/i;
const WANTS = /\b(who|which|providers?|vendors?|partners?|launch(ing)?|build(ing)?|add(ing)?|need|offer(ing)?|how (do|can|should) (we|i)|best|use|choose|set(ting)? up|start(ing)?)\b/i;

// A request to explain something; anything else with no clearer signal is the competitive read.
const EXPLAIN = /^\s*(what|who) (is|are)\b|\bhow (do|can|should) (we|i)\b|\bhow does\b|\bexplain\b|\btell me about\b/i;

const PARTNER_HUNT =
  /\bcompare\b[^?.]*\b(pay[\s-]?outs?|pay[\s-]?ins?|collections?|ramps?|ramping)\b|\bwho (can|does|offers|provides|supports|handles)\b|\bwhich (companies|company|firms?|providers?|vendors?)\b[^?.]*\b(can|do|does|offers?|supports?|provides?|handles?|cover)\b/i;

// "Who can do this, and how do we reach them?" is a search for companies that also wants contacts.
const ALSO_HUNTING = /\b(who (can|does|offers|provides|supports|handles)|which (companies|company|firms|providers|vendors)|(on|off)[\s/-]?ramps?|pay[\s-]?outs?|pay[\s-]?ins?)\b/i;

function classify(question: string): SundayAsk {
  if (!COMPLAINTS.test(question) && CLIENTS.some((pattern) => pattern.test(question))) return "clients";
  if (LICENCE_NEEDED.test(question)) return "research";
  if (isGatewayQuestion(question)) return "gateway";
  if (isContactQuestion(question) && !ALSO_HUNTING.test(question)) return "contact";
  if (COMPETITIVE.some((pattern) => pattern.test(question)) || COMPLAINTS.test(question)) return "price";
  if (PAIR.test(question) && PRICE_WORDS.test(question)) return "price";
  if (REGULATORY.test(question) && !HUNTING.test(question)) return "research";
  if (BUILDING_BLOCK.test(question) && WANTS.test(question)) return "build";
  if (isPartnerQuestion(question) || PARTNER_HUNT.test(question)) return "partner";
  if (PRICE_WORDS.test(question) || PAIR.test(question)) return "price";
  return EXPLAIN.test(question) ? "research" : "price";
}

// "What about Kenya?" asks the last question again somewhere else.
const FOLLOW_UP = /^\s*(ok(ay)?[,.]?\s+)?(and|also|what about|how about|same|now)\b/i;

export function sundayAsk(question: string, history: Array<{ question: string }> = []): SundayAsk {
  const own = classify(question);
  if (own !== "research" && own !== "price") return own;
  if (!FOLLOW_UP.test(question) || PRICE_WORDS.test(question) || COMPETITIVE.some((pattern) => pattern.test(question))) return own;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const earlier = classify(history[index]!.question);
    if (earlier !== "research") return earlier;
  }
  return own;
}
