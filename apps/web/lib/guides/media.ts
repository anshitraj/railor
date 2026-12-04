import type { Block, GuideSource } from "./content";

/**
 * Reusable Remotion walkthrough clips, product screenshots, and KYC document
 * specimens stored under `apps/web/public/`. Every path here is verified on
 * disk by `guides.test.ts`.
 */
export const GUIDE_VIDEOS = {
  stepAmount: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/how-it-works/step-1-amount.mp4",
    poster: "/video/how-it-works/step-1-amount.jpg",
    badge: "Remotion walkthrough · Step 1",
    ...opts,
  }),
  stepCompare: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/how-it-works/step-2-compare.mp4",
    poster: "/video/how-it-works/step-2-compare.jpg",
    badge: "Remotion walkthrough · Live ranking",
    ...opts,
  }),
  stepDetails: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/how-it-works/step-3-details.mp4",
    poster: "/video/how-it-works/step-3-details.jpg",
    badge: "Remotion walkthrough · Fees & KYC",
    ...opts,
  }),
  whyCost: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/why-railor/why-cost.mp4",
    poster: "/video/why-railor/why-cost.jpg",
    badge: "Remotion explainer · Real FX cost",
    ...opts,
  }),
  whyEligibility: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/why-railor/why-eligibility.mp4",
    poster: "/video/why-railor/why-eligibility.jpg",
    badge: "Remotion explainer · Eligibility",
    ...opts,
  }),
  whyMatch: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/why-railor/why-match.mp4",
    poster: "/video/why-railor/why-match.jpg",
    badge: "Remotion explainer · Payout rails",
    ...opts,
  }),
  heroFilm: (opts: { title: string; caption: string; cta?: { label: string; href: string } }): Block => ({
    type: "video",
    src: "/video/hero-film.mp4",
    poster: "/video/hero-film.jpg",
    badge: "Remotion overview · Railor",
    ...opts,
  }),
} as const;

export const GUIDE_FIGURES = {
  railorComparison: (title: string, caption: string): Block => ({
    type: "figure",
    src: "/images/railor-hero-editorial-v2.png",
    alt: "Railor side-by-side live payout comparison showing recipient amount, FX spread, and source badge",
    badge: "Product screenshot",
    title,
    caption,
    aspect: "wide",
  }),
  railorRoute: (title: string, caption: string): Block => ({
    type: "figure",
    src: "/images/railor-hero-route.png",
    alt: "Railor route breakdown comparing corridor transfer fees, live exchange rate, and delivery speed",
    badge: "Route preview",
    title,
    caption,
    aspect: "wide",
  }),
  railorAlerts: (title: string, caption: string): Block => ({
    type: "figure",
    src: "/images/railor-monitoring-grid.png",
    alt: "Railor rate monitoring and corridor alerts dashboard",
    badge: "Rate alerts preview",
    title,
    caption,
    aspect: "wide",
  }),
  kycDoc: (file: string, alt: string, badge: string, title: string, caption: string): Block => ({
    type: "figure",
    src: `/images/kyc-docs/${file}`,
    alt,
    badge,
    title,
    caption,
    aspect: "document",
  }),
} as const;

/** Shared verified first-party and official reference links (checked December 2026). */
export const SOURCES = {
  wisePricingUs: { label: "Wise US Pricing", url: "https://wise.com/us/pricing/" },
  wiseIndiaReceive: { label: "Wise Business India Receive Pricing", url: "https://wise.com/in/pricing/business/receive" },
  paypalFeesUs: { label: "PayPal US Consumer Fees", url: "https://www.paypal.com/us/digital-wallet/paypal-consumer-fees" },
  xoomIndia: { label: "Xoom (PayPal) Send Money to India", url: "https://www.xoom.com/india/send-money" },
  remitlyIndia: { label: "Remitly Send Money to India", url: "https://www.remitly.com/us/en/india" },
  westernUnion: { label: "Western Union International Transfers", url: "https://www.westernunion.com/us/en/send-money-online.html" },
  moneyGram: { label: "MoneyGram Send Money Online", url: "https://www.moneygram.com/us/en" },
  revolutFees: { label: "Revolut Standard Plan Fees", url: "https://www.revolut.com/legal/standard-fees/" },
  instarem: { label: "Instarem International Transfer Pricing", url: "https://www.instarem.com/" },
  atlanticMoney: { label: "Atlantic Money Flat-Fee Pricing", url: "https://atlantic.money/" },
  moneyTransfersBest: { label: "MoneyTransfers.com Best Ways to Send Money Abroad", url: "https://moneytransfers.com/sending-money/best-way-to-send-money-abroad" },
  moneyTransfersIndia: { label: "MoneyTransfers.com Send Money to India", url: "https://moneytransfers.com/send-money-to-india" },
  rbiLrsFaq: { label: "RBI Liberalised Remittance Scheme (LRS) FAQs", url: "https://www.rbi.org.in/commonman/English/Scripts/FAQs.aspx?Id=1834" },
  rbiFemaAuth: { label: "RBI FEMA List of Authorised Dealers & FFMCs", url: "https://www.rbi.org.in/Scripts/Fema.aspx" },
  rbiNriFaq: { label: "RBI FAQs on NRE, NRO & FCNR(B) Accounts", url: "https://www.rbi.org.in/commonperson/English/Scripts/FAQs.aspx?Id=3" },
  incomeTaxTcs: { label: "Income Tax Department India — Section 206C(1G) TCS", url: "https://www.incometax.gov.in/" },
  hdfcRemit: { label: "HDFC Bank Outward Remittance Schedule", url: "https://www.hdfcbank.com/personal/pay/money-transfer/remitnow-foreign-outward-remittance" },
  iciciM2w: { label: "ICICI Bank Money2World Outward Remittance", url: "https://www.icicibank.com/personal-banking/online-services/money2world" },
  sbiForex: { label: "SBI Foreign Outward Remittance & Card Rates", url: "https://sbi.co.in/web/nri/remittances" },
  dashx: { label: "DashX India Export Collection Pricing", url: "https://dashx.xyz/pricing" },
  infinity: { label: "Infinity India Bank-Transfer Pricing", url: "https://www.infinityapp.in/faqs/articles/what-infinity-charges-for-bank-transfer-payments" },
  zendt: { label: "Zendt Global Account Pricing", url: "https://www.zendtpayments.com/pricing" },
  skydo: { label: "Skydo Receive Money in India Pricing", url: "https://www.skydo.com/send-money-to-india" },
  payglocal: { label: "PayGlocal Bank Collections Pricing", url: "https://payglocal.in/compare/payglocal-vs-skydo" },
  xflow: { label: "Xflow Receiving Account Pricing", url: "https://www.xflowpay.com/pricing" },
  flywire: { label: "Flywire International Education Payments", url: "https://www.flywire.com/" },
  convera: { label: "Convera GlobalPay for Students", url: "https://students.convera.com/" },
} as const satisfies Record<string, GuideSource>;
