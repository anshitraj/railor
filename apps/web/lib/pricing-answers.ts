import { OFFERS } from "@railor/database/catalog";
import { API_TIERS, PLAN_PRICES, monthlyLimits } from "./plans";
import { COUNTRY_PAGE_COUNT } from "./coverage-counts";

export const PRICING_SUMMARY = `Compare payouts across ${COUNTRY_PAGE_COUNT} countries for free. Basic Metabolic queries are free. Personal and Freelancer prices depend on your country. API calls are free within request limits.`;

export const PRICING_ANSWERS = [
  { q: "Can I check a transfer without a subscription?", a: "Yes. Compare exchange rates, fees and estimated bank credits without signing in. The provider you choose sets the final transfer price." },
  { q: "How much do the paid plans cost?", a: `In India, Personal costs ₹${OFFERS.INR.plus.amount / 100} and Freelancer costs ₹${OFFERS.INR.freelancer.amount / 100} per month. Elsewhere they cost $${PLAN_PRICES.plus.monthlyUsd} and $${PLAN_PRICES.freelancer.monthlyUsd}. Business costs $${PLAN_PRICES.business.monthlyUsd} per month worldwide. Paid plans start at checkout. Contact sales for Enterprise.` },
  { q: "What does an API comparison cost?", a: `Railor charges no per-request fee. An ordinary client without a key can make ${API_TIERS.anonymous.perDay} requests per day. A free key allows ${API_TIERS.free.perDay.toLocaleString("en-US")} and a Business key allows ${API_TIERS.business.perDay.toLocaleString("en-US")}. Monthly limits are ${monthlyLimits("free").api} requests for a free key and ${monthlyLimits("business").api?.toLocaleString("en-US")} for Business. Per-minute limits also apply.` },
  { q: "Does a Railor plan cover checkout processing?", a: "No. Railor compares providers. Railor Pay is a separate service for merchants who want to accept stablecoin payments." },
] as const;
