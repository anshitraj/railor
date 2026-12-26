import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { ONEPIP_BUSINESS, onepipBusinessRoute } from "./onepip.js";
import { airwallexSwiftTerms, airwallexFeeSchedule, airwallexBankDetails, computeAirwallexFees, hasAirwallexPublicReference } from "./airwallex.js";
import { indusIndServiceWire, maybankWireFee, vertoBankFee, veemWireFee,
  mercuryWireFee, telexooMargin, ibaniMargin, easnerFee, ruyaBankFee } from "./business-fees.js";

// Display only. A calculation never becomes a PriceRow, recorded quote, winner or alert.
export type Estimate = {
  slug: string; name: string; plan: string; value: number; rate: number;
  principal: number; charge: number; at: string; rateLabel: string;
  feesUrl: string; routeUrl?: string; note: string;
  /** Dated bank or supplier sheet. The publication date is local to its source. */
  sourceDate?: string; expiresAt?: string;
};
export type RateBasis = { rate: number; label: string; at: string };

function validAmount(n: number) {
  return Number.isFinite(n) && n > 0 && n < Number.MAX_SAFE_INTEGER / 100;
}

export function localEstimates(input: PriceCheckInput, row: PriceRow): Estimate[] {
  const { context, amount, sourceCurrency: from, destinationCurrency: to } = input;
  // MoneyMatch's business rates link for Malaysia opens the public calculator.
  // Its Transfer fee does not itemize service tax. Section 7.3 of the terms
  // excludes tax from fees, but the amount payable may already include it.
  // Show only the additional-tax case, outside rankings.
  if (row.providerSlug === "moneymatch") {
    const fee = row.feeAmount, rate = row.rate;
    if (context?.country !== "MY" || context.direction !== "send" || context.profile !== "business" ||
        context.purpose !== "services" || context.paymentMethod || from !== "MYR" || to !== "AED" ||
        input.destinationCountry !== "AE" || !(amount >= 100 && amount <= 5000) || !centAmount(amount) ||
        row.product?.id !== "moneymatch:my-business" || row.senderCountry !== "MY" || row.basis !== "live_public" ||
        row.source.url !== "https://transfer.moneymatch.co/" || !row.partial || row.side === "recipient" ||
        row.reportedDiscount || row.publicOffer || row.taxIncluded != null || row.feeItems?.length ||
        row.feeCurrency !== from || !row.paymentMethods?.includes("local_bank") ||
        !fee || !(fee > 0 && fee < amount) || !centAmount(fee) || !rate || !validAmount(rate) ||
        !row.recipientAmount || row.recipientAmount !== Math.round((amount - fee) * rate * 100) / 100) return [];
    const tax = Math.round(fee * 8) / 100;
    const charge = Math.round((fee + tax) * 100) / 100;
    const principal = Math.round((amount - charge) * 100) / 100;
    const value = Number((principal * rate).toFixed(2));
    if (tax <= 0 || principal <= 0 || !validAmount(value) || value >= row.recipientAmount) return [];
    return [{ slug: row.providerSlug, name: "MoneyMatch Business", plan: "If 8% tax is extra",
      principal, charge, value, rate, at: row.observedAt, rateLabel: "MoneyMatch calculator",
      feesUrl: "https://transfer.moneymatch.co/terms-and-conditions",
      routeUrl: "https://www.rhbgroup.com/-/media/pdf/FAQ-Service-Tax-for-International-Outward-Remittance.pdf#page=1",
      note: "Adds 8% Malaysian service tax to the transfer fee alone. MoneyMatch does not itemize tax in its public calculator. Check whether the fee already includes tax and confirm any bank charges." }];
  }
  if (row.providerSlug === "onepip") {
    const route = onepipBusinessRoute(input);
    const fee = row.feeAmount;
    const scope = row.optionScope;
    if (!route || row.product?.id !== route.id || row.source.url !== ONEPIP_BUSINESS ||
        row.basis !== "live_public" || row.side !== "payer" || !row.partial || row.costComplete !== false ||
        scope?.from !== from || scope.to !== to || scope.profile !== "business" || scope.amount !== amount ||
        row.senderCountry !== "SG" || row.feeCurrency !== "SGD" || fee == null || fee < 0 || fee >= amount ||
        !centAmount(fee) || row.feeItems?.length !== 2 ||
        row.feeItems.some(f => f.includedInRate || f.amount < 0 || !centAmount(f.amount)) ||
        Math.abs(row.feeItems.reduce((sum, f) => sum + f.amount, 0) - fee) > 1e-7 ||
        !row.rate || !validAmount(row.rate) || !row.recipientAmount || !validAmount(row.recipientAmount) ||
        row.publicOffer || row.reportedDiscount) return [];
    const principal = Math.round((amount - fee) * 100) / 100;
    if (Math.abs(principal * row.rate - row.recipientAmount) > 0.005) return [];
    return [{ slug: "onepip", name: "ONEPIP", plan: "Business transfer", value: row.recipientAmount,
      principal, charge: fee, rate: row.rate, at: row.observedAt, rateLabel: "ONEPIP calculator",
      feesUrl: ONEPIP_BUSINESS, routeUrl: "https://opx.onepip.net/TransferCharges",
      note: "Incoming and estimated outgoing fees are reserved before conversion. Final charges may vary." }];
  }
  if (context?.profile !== "business" || context.direction !== "send" || context.purpose !== "services" ||
      !validAmount(amount) || !hasAirwallexPublicReference(input) ||
      row.providerSlug !== "airwallex" || row.basis !== "live_public" || row.side !== "payer" ||
      row.product?.id !== "airwallex:" + context.country.toLowerCase() + "-public-fx" ||
      row.senderCountry !== context.country || !row.paymentMethods?.includes("local_bank") ||
      !row.rate || !validAmount(row.rate) || !row.recipientAmount || !validAmount(row.recipientAmount) ||
      row.feeCurrency !== from || !row.partial || row.costComplete !== false) return [];
  const fees = computeAirwallexFees(context.country, from, to, amount);
  if (!fees || !fees.schedule.localFeePublished || fees.unconvertedLocalFee ||
      fees.schedule.localFee.kind !== "flat" || row.feeAmount !== fees.feeAmount ||
      fees.schedule.region === "GLOBAL" || row.feeItems?.length !== 2 ||
      !row.feeItems.some(f => f.includedInRate && f.amount === fees.fxFeeAmount) ||
      !row.feeItems.some(f => !f.includedInRate && f.amount === fees.localFeeInSource)) return [];
  // The live client rate already contains the spread. Only the local fee
  // reduces the amount converted. Do not subtract the FX cost a second time.
  const base = Math.round(fees.convertPrincipal * row.rate * 100) / 100;
  // Some calculators round the delivered amount to whole yen or dong.
  const wholeUnits = (to === "JPY" || to === "VND") && Number.isInteger(row.recipientAmount);
  if (Math.abs(row.recipientAmount - base) > (wholeUnits ? 0.5 : 0.011)) return [];
  const calculate = (charge: number, plan: string): Estimate[] => {
    const principal = Math.round((amount - charge) * 100) / 100;
    const scale = to === "JPY" || to === "VND" ? 1 : 100;
    const value = Math.round(principal * row.rate! * scale) / scale;
    const route = airwallexBankDetails(input, value, principal);
    if (!validAmount(value) || !route || route.individualOnly || route.unavailable) return [];
    return [{ slug: row.providerSlug, name: row.providerName, plan, value, principal, charge,
      rate: row.rate!, rateLabel: "Airwallex calculator", at: row.observedAt,
      feesUrl: fees.schedule.scheduleUrl, routeUrl: route.guideUrl,
      note: [fees.schedule.fxMarginPct + "% FX margin already included. Assumes a funded account and local bank deposit.",
        ...(row.taxNote ? [row.taxNote] : []), ...route.conditions].join(" ") }];
  };
  const waived = fees.schedule.localFee.waivedOnGrowPlus && fees.localFeeInSource > 0;
  return [...calculate(fees.localFeeInSource, waived ? "Explore" : "Local bank"),
    ...(waived ? calculate(0, "Grow / Accelerate") : [])];
}

// Regional fee schedules separate SWIFT from the local networks. The public
// calculator already includes the FX margin. Reuse that rate on the net
// principal, without treating the original gross amount as the payout.
export function swiftEstimates(input: PriceCheckInput, row: PriceRow): Estimate[] {
  const { context, amount, sourceCurrency: from, destinationCurrency: to } = input;
  const terms = airwallexSwiftTerms(input);
  if (!terms || !context ||
      !validAmount(amount) || !centAmount(amount) || row.providerSlug !== "airwallex" ||
      row.basis !== "live_public" || row.side !== "payer" || row.senderCountry !== context.country ||
      row.product?.id !== "airwallex:" + context.country.toLowerCase() + "-swift-fx" ||
      !row.paymentMethods?.includes("wire") || row.paymentMethods.includes("local_bank") ||
      !row.partial || row.costComplete !== false || row.feeAmount !== null || row.feeCurrency !== null ||
      !row.rate || !validAmount(row.rate) || !row.recipientAmount || !validAmount(row.recipientAmount) ||
      Math.abs(row.recipientAmount - amount * row.rate) > 1.1 / terms.scale) return [];
  const schedule = airwallexFeeSchedule(context.country, from, to);
  const { routeUrl, scale } = terms;
  if (row.source.url !== routeUrl || row.rateSource?.url !== schedule.scheduleUrl) return [];
  return [terms.shared, terms.sender].flatMap((charge, index) => {
    const principal = Math.round((amount - charge) * 100) / 100;
    const value = Math.round(principal * row.rate! * scale) / scale;
    if (!validAmount(principal) || !validAmount(value)) return [];
    return [{ slug: row.providerSlug, name: row.providerName, plan: index ? "SWIFT · Sender pays" : "SWIFT · Shared",
      value, principal, charge, rate: row.rate!, at: row.observedAt, rateLabel: "Airwallex calculator",
      feesUrl: schedule.scheduleUrl, routeUrl,
      note: "Applies the original calculator rate, including FX margin, after reserving the wire fee. " +
        (index ? "The sender covers intermediary charges (OUR)." : "Intermediary charges can reduce this amount (SHA).") +
        (terms.taxId ? " A beneficiary tax ID is required." : "") +
        (terms.review ? " Additional compliance review may apply." : "") +
        " Any applicable tax is extra." }];
  });
}

function centAmount(n: number) {
  return Math.abs(Math.round(n * 100) - n * 100) < 1e-7;
}

// Fee-based scenarios use the current comparison benchmark as an explicit
// assumption. A provider rate board is required for ruya, whose spread varies.
export function feeEstimate(input: PriceCheckInput, row: PriceRow, basis: RateBasis, bank = false): Estimate | null {
  const { amount, context, sourceCurrency: from, destinationCurrency: to } = input;
  if (!validAmount(amount) || !validAmount(basis.rate) || context?.profile !== "business" ||
      context.purpose !== "services" || context.direction !== "send" || row.basis !== "published" ||
      !row.publishedFeeOnly || row.side !== "payer" || row.feeCurrency !== from || !row.feeAmount ||
      row.feeAmount >= amount || row.feeAmount < 0 || row.rate != null || row.recipientAmount != null) return null;
  const slug = row.providerSlug;
  if ((slug === "ruya") !== bank) return null;
  const terms = slug === "mercury" ? mercuryWireFee(input)
    : slug === "telexoo" ? telexooMargin(input)
    : slug === "ibani" ? ibaniMargin(input)
    : slug === "ruya" && to === "INR" ? ruyaBankFee(input)
    : slug === "easner" && ["INR", "MXN", "PHP", "NGN", "COP", "GHS"].includes(to) ? easnerFee(input) : null;
  if (!terms || terms.amount !== row.feeAmount || terms.plan.id !== row.product?.id ||
      terms.sourceUrl !== row.source?.url || terms.currency !== from) return null;
  let charge = terms.amount;
  let plan = "Wire";
  let note = "Assumes a 1% conversion cost at the market rate. Mercury may use the previous business day’s rate on holidays and weekends.";
  let routeUrl: string | undefined;
  if (slug === "easner") {
    // The published percentage is charged on the instructed amount, on top.
    // Only use a cent amount whose recomputed debit matches the user's budget.
    const cents = Math.round(amount * 100);
    const send = Math.round(cents / 1.01);
    const fee = Math.round(send / 100);
    if (!fee || send + fee !== cents) return null;
    charge = fee / 100;
    plan = "Ease";
    const payout = to === "COP" ? "a Bre-B payment" : "a bank deposit";
    note = "Assumes an existing USD balance, " + payout + " and no FX markup. The 1% fee is added to the amount sent. Funding costs are separate.";
    routeUrl = "https://www.easner.com/business/pay-overseas-suppliers";
  } else if (slug === "ruya") {
    plan = "Business";
    note = "Uses the indicative selling rate shown by ruya and the app transfer fee including VAT. The app rate can differ.";
  } else if (slug !== "mercury") {
    plan = slug === "telexoo" ? "Shared charges" : "Bank transfer";
    note = "The amount reserved for the published FX margin is included once. The execution rate and bank deductions may differ.";
  }
  const principal = Math.round((amount - charge) * 100) / 100;
  const value = Math.round(principal * basis.rate * 100) / 100;
  if (!validAmount(value)) return null;
  return { slug, name: row.providerName, plan, value, principal, charge, rate: basis.rate,
    rateLabel: basis.label, at: basis.at, feesUrl: terms.sourceUrl, routeUrl, note };
}

// A fee and a market rate cannot establish a provider's private spread.
// Keep what-if calculations outside both the quotes and the estimate list.
export type FxScenario = Estimate & { benchmark: number; markup: number };

export function fxScenario(input: PriceCheckInput, row: PriceRow, basis: RateBasis, markup: number): FxScenario | null {
  const { sourceCurrency: from, destinationCurrency: to, destinationCountry, amount, context } = input;
  if (!validAmount(amount) || !centAmount(amount) || !validAmount(basis.rate) ||
      !Number.isFinite(markup) || markup < 0 || markup > 5 || context?.profile !== "business" ||
      context.purpose !== "services" || context.direction !== "send" || context.paymentMethod ||
      row.basis !== "published" || row.side !== "payer" || !row.publishedFeeOnly ||
      !row.partial || row.costComplete !== false || row.rate != null || row.recipientAmount != null ||
      row.feeCurrency !== from || row.feeAmount == null || row.feeAmount < 0 || row.feeAmount >= amount) return null;

  const slug = row.providerSlug;
  const uk = from === "GBP" && context.country === "GB" && to === "BDT" && destinationCountry === "BD";
  const sa = from === "SAR" && context.country === "SA" &&
    ((to === "PKR" && destinationCountry === "PK") || (to === "PHP" && destinationCountry === "PH"));
  const terms = slug === "indusind-bank" ? indusIndServiceWire(input)
    : slug === "maybank" && to === "AED" ? maybankWireFee(input)
    : slug === "veem" && ["PKR", "BDT", "NPR", "COP"].includes(to) ? veemWireFee(input)
    : slug === "verto" && (uk || sa) ? vertoBankFee(input) : null;
  if (!terms || row.product?.id !== terms.plan.id || row.source.url !== terms.sourceUrl ||
      terms.amount !== row.feeAmount || terms.currency !== from) return null;
  const principal = Math.round((amount - terms.amount) * 100) / 100;
  const rate = basis.rate * (1 - markup / 100);
  const value = Math.round(principal * rate * 100) / 100;
  if (!validAmount(rate) || !validAmount(value)) return null;
  let plan = "Form A2 wire";
  let note = "Assumes a non-trade service payment. Includes the remittance and SWIFT charges before taxes. Goods and advances have different terms.";
  let routeUrl: string | undefined;
  if (slug === "maybank") {
    plan = "Maybank2u Biz";
    note = "Includes the online service fee and 8% SST. Assumes the recipient pays agent charges, which can reduce the deposit.";
  } else if (slug === "veem") {
    plan = "Bank wire";
    note = "Assumes a US bank account funding a local-currency wire. Veem sets its own exchange rate. Receiving bank charges may apply.";
    routeUrl = "https://help.veem.com/hc/en-us/articles/4417628700179-Country-ISO-code-and-bank-requirements-";
  } else if (slug === "verto") {
    // Default limits on each leg. https://docs.verto.co/docs/fx-limits
    if (amount < (sa ? 100 : 1) || amount > (sa ? 1_000_000 : 5_000_000) ||
        principal * basis.rate * .95 < (to === "PHP" ? 100 : 10) ||
        principal * basis.rate > (to === "PKR" ? 2_000_000 : 1_000_000)) return null;
    plan = "If local payout is available";
    note = "Assumes an eligible, funded " + from + " wallet and free local delivery. Confirm recipient eligibility and payment method. SWIFT has a separate fee.";
    routeUrl = "https://support.verto.co/en/articles/16480868-what-currencies-does-verto-support-for-exchange";
  }
  return { slug, name: row.providerName, plan, value, principal, charge: terms.amount, rate,
    benchmark: basis.rate, markup, at: basis.at, rateLabel: basis.label, feesUrl: terms.sourceUrl, routeUrl, note };
}
