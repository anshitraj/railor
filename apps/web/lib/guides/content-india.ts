/**
 * Core India outward, inward (freelancer/business), compliance, NRE/NRO, and
 * SWIFT guides. Merges with `content-india-corridors.ts` so every India slug
 * lives under one clean `INDIA_CONTENT` export.
 *
 * Every fee schedule and RBI / Union Budget 2026 TCS rule cited here comes from
 * verified first-party pages (checked December 2026) and is clearly separated
 * from live real-time quotes.
 */

import type { Block, GuideContent } from "./content";
import { INDIA_CORRIDOR_CONTENT, INDIA_OUTWARD_CHANNELS_TABLE, INDIA_TCS_TABLE } from "./content-india-corridors";
import { GUIDE_FIGURES, GUIDE_VIDEOS, SOURCES } from "./media";

const p = (text: string): Block => ({ type: "p", text });
const list = (items: string[], ordered = false): Block => ({ type: "list", items, ordered });
const tip = (title: string, text: string): Block => ({ type: "callout", tone: "tip", title, text });
const warn = (title: string, text: string): Block => ({ type: "callout", tone: "warning", title, text });
const note = (title: string, text: string): Block => ({ type: "callout", tone: "note", title, text });

export const INDIA_CONTENT: Record<string, GuideContent> = {
  ...INDIA_CORRIDOR_CONTENT,

  "best-money-transfer-app-in-india": {
    intro:
      "Ask five Indians which international money-transfer app is \"best\" and you'll get five completely different answers—because **sending money out of India** under LRS, **receiving USD client invoices** as a freelancer, and **sending rupees into India** from abroad run on three totally different sets of RBI licences and apps. Picking an app from the wrong category wastes half an hour of KYC or quietly drains 3% to 5% in hidden spreads. Here is the honest, plain-English breakdown of every category in India right now.",
    takeaways: [
      "First, separate your **direction**: **Sending out of India** (HDFC RemitNow, ICICI Money2World, SBI, RBI-authorised AD-II/forex apps) vs. **Receiving export income in India** (DashX, Infinity, Zendt, Skydo, PayGlocal, Wise Business) vs. **Sending into India** from abroad (Wise, Remitly, Instarem, Xoom).",
      "For **outward LRS transfers**, big Indian bank apps charge ₹500–₹1,000 upfront *plus* **~2.5%–3.5% FX markup** unless you negotiate—authorised forex platforms often trim the spread significantly.",
      "For **Indian freelancers & remote startups getting paid from abroad**, dedicated receiving accounts (**0.35% to 1.0% all-in + free `e-FIRA`**) crush **PayPal India (~4.4% + FX spread)** and retail SWIFT bank wires.",
      "Never judge an app without confirming its **RBI authorisation** (AD Category-I bank, AD Category-II, FFMC, or PA-CB partner) and testing your *exact amount* live on Railor.",
    ],
    sections: [
      {
        id: "kinds",
        heading: "Stop comparing the wrong apps: India's 3 distinct transfer worlds",
        lead: "An app that is brilliant for receiving $5,000 from a US SaaS client cannot send ₹5 lakh to your sister in London—and vice versa.",
        blocks: [
          {
            type: "table",
            caption: "India's cross-border transfer ecosystem mapped by direction and real-world providers (checked December 2026).",
            head: ["What you are doing", "Real apps & platforms in this lane", "Typical all-in cost", "Key Indian compliance requirement"],
            rows: [
              ["**Sending money OUT of India** *(tuition, family, gifts)*", "**HDFC RemitNow**, **ICICI Money2World**, **SBI Foreign Remittance**, **BookMyForex**, **Instarem** / AD-II forex partners", "Banks: **~2.5%–3.5%** + ₹500–₹1,000; forex specialists: **~0.5%–1.5%**", "RBI **LRS** ($250k/FY), mandatory `PAN`, `Form A2`, Budget 2026 **TCS**"],
              ["**Receiving client payments IN India** *(freelancers, agencies, SaaS)*", "**DashX** (0.35%), **Infinity** (0.5%), **Zendt** (0.5% including GST), **Skydo** ($19/$29/0.3% + GST), **PayGlocal**, **Mulya**, **Wise Business**", "**0.35% to 1.8%** all-in *(vs PayPal India ~4.4% + 3%–4% FX spread)*", "Automatic **`e-FIRA` / `e-FIRC`**, purpose code (`P0802`), GST `LUT`"],
              ["**Sending money INTO India** *(NRIs & family abroad)*", "**Wise**, **Remitly**, **Instarem**, **Xoom**, **Western Union**, **MoneyGram**", "**~0.35% to 1.2%** on online specialists; **2%–4%+** on cash networks", "RBI MTSS (cash cap $2,500/txn) or AD-I bank rails (high limits, NRE/NRO)"],
            ],
          },
          GUIDE_VIDEOS.whyEligibility({
            title: "Watch Railor automatically filter apps by direction and Indian eligibility",
            caption: "Toggle Sending abroad vs. Getting paid and Personal vs. Freelancer so Railor shows only regulated services that actually handle your transfer.",
            cta: { label: "Compare India apps live", href: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
          }),
        ],
      },
      {
        id: "criteria",
        heading: "Eight real-world checks before trusting any transfer app in India",
        lead: "Marketing banners all look identical—these eight questions separate trustworthy, low-cost apps from expensive traps.",
        blocks: [
          list([
            "**1. RBI Authorisation (Non-Negotiable):** Can the app clearly name its **RBI AD Category-I partner bank**, **AD Category-II licence**, or **PA-CB** status? Never transfer rupees to an unnamed personal account. Read [how to verify a service is safe in India](/guides/is-this-money-transfer-service-safe-in-india).",
            "**2. Net foreign currency delivered (or net INR received):** Ignore \"₹0 transfer fee\" badges. Compare the exact foreign currency arriving after fee, FX markup, and **GST on currency conversion**.",
            "**3. `SWIFT OUR` vs. `SHA` transparency:** If sending out of India for tuition or rent, does the app guarantee **full-value delivery** or expose you to surprise $15–$30 intermediary deductions?",
            "**4. Honest KYC speed & document preview:** How fast does video KYC clear, and what exact documents (`PAN`, `Aadhaar`, Passport, `Form A2`, invoice/offer letter) do they require before releasing your transfer?",
            "**5. Per-transaction & monthly caps:** Some outward apps cap first-time users, and Wise Business India caps individual inward receipts at **₹25 lakh per transaction**—check limits *before* initiating a big transfer.",
            "**6. Funding method support:** Outward Indian transfers run via `NEFT` / `RTGS` / `IMPS` from *your own* bank account (never a third-party account!). Remember that domestic `UPI` does not fund large international LRS wires directly, except small-cap official corridors like **UPI–PayNow** to Singapore.",
            "**7. Paperwork & tax certificates:** For outward LRS, do they promptly issue your **SWIFT MT103** and **Form 27D TCS certificate**? For inward freelance income, is **`e-FIRA` / `e-FIRC`** automatic and free?",
            "**8. Live corridor status:** Global apps occasionally pause personal outward India remittances while updating RBI PA-CB / AD-II structures—always check live availability on Railor before opening an account.",
          ], true),
        ],
      },
      {
        id: "outward-vs-inward",
        heading: "Quick verdict: which Indian apps actually stand out in 2026?",
        lead: "A straight-talking shortlist based on Railor's live-verified fee schedules.",
        blocks: [
          list([
            "**Sending out of India (everyday convenience):** **ICICI Money2World** (flat ₹1,000 guaranteed full-value on major corridors US/UK/EUR/AUD/CAD) and **HDFC RemitNow** (₹500/₹1,000 fee) are seamless if you already bank there—*but* always check their daily `TT Selling Rate` markup (~2.5%–3.5%) and negotiate on sums above ₹10 lakh.",
            "**Sending out of India (tighter exchange rates):** **RBI-authorised forex dealers & AD-II fintech partners** (such as BookMyForex or Instarem's Indian outward flows) frequently cut bank FX spreads in half—just verify the AD-I bank partner and `SWIFT OUR` full-value fee upfront.",
            "**Receiving international payments in India (freelancers & businesses):** **DashX** (0.35% flat, free eFIRA), **Infinity** (0.5% incl. GST, free FIRA), **Zendt** (0.5% including GST for local and SWIFT deposits), **Skydo** ($19/$29/0.3% + GST, instant FIRA), and **PayGlocal** ($10/$18/0.25% + GST) deliver vastly more rupees than **PayPal India** or traditional bank wires.",
          ]),
          GUIDE_FIGURES.railorComparison(
            "Compare Indian outward & inward apps side by side on Railor",
            "Every provider row surfaces its FEMA/RBI rail badge, exact fee + FX spread in `BPS`, KYC documents, and FIRA/receipt support on one screen.",
          ),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to pick the right India app in 60 seconds",
        lead: "Stop guessing across WhatsApp forums—test your exact corridor and amount live.",
        blocks: [
          {
            type: "steps",
            title: "Pick the winning Indian transfer app with Railor",
            items: [
              {
                title: "Choose your direction: Sending abroad vs. Getting paid",
                text: "On [Railor's price comparator](/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1), switch between **Personal** (sending out of India under LRS) and **Freelancer / Business · Getting paid** (receiving USD/GBP/EUR in India).",
                action: { label: "Compare INR → USD apps", href: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
              },
              {
                title: "Type your real transfer amount",
                text: "Flat-fee platforms like **Skydo** ($29 up to $10k) beat percentage platforms on $6,000 invoices, while **DashX** (0.35%) or **Infinity** (0.5%) win on $1,000 invoices—and the same flat-vs-percentage math flips outward Indian bank wires too.",
              },
              {
                title: "Click the KYC & Delivery tabs before downloading any app",
                text: "Check exact photo specimens of required documents (`PAN`, `Aadhaar`, `IEC`, `GST`, Passport), KYC approval times, and whether `e-FIRA` is free or billed separately.",
              },
              {
                title: "Double-check freelancer receiving apps in our dedicated comparison",
                text: "Getting paid by US/UK/EU clients? Jump straight to our [complete India freelancer & export receiving guide](/guides/receive-money-from-abroad-in-india).",
                action: { label: "Read India receiving guide", href: "/guides/receive-money-from-abroad-in-india" },
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "Which is the single best money transfer app in India?", a: "It depends strictly on whether you are **sending out** or **receiving in**. For sending out of India under LRS, compare authorised forex dealers against negotiated HDFC/ICICI/SBI rates on your exact amount. For **receiving foreign income** as a freelancer or agency, flat/low-percentage export accounts (**DashX, Infinity, Zendt, Skydo, PayGlocal**) routinely beat PayPal and traditional bank wires by 3%–6%." },
      { q: "Can I send money abroad from India using Google Pay, PhonePe, or UPI?", a: "Domestic UPI apps do **not** support general LRS transfers worldwide. The main exception is the official **RBI–MAS UPI–PayNow** linkage to Singapore (and select small-value UPI International merchant QR payments while travelling abroad). Full international remittances require an RBI-authorised bank or forex partner via NEFT/RTGS." },
      { q: "Why can't I use Wise personal to send rupees out of India sometimes?", a: "Cross-border apps serving India operate under evolving RBI **PA-CB** and **AD-II** rules, and Wise has periodically paused or limited personal outward INR remittances while expanding **Wise Business India receiving** (up to ₹25 lakh per receipt). Always check live availability on Railor before starting." },
      { q: "Are Indian money-transfer apps safe for sending ₹10 lakh+?", a: "Yes—**provided** the app holds an active RBI **AD Category-I, AD Category-II, or PA-CB** authorisation (or routes funds directly through a named scheduled Indian bank), verifies your `PAN` and `Form A2`, and collects NEFT/RTGS into its official corporate/nodal account—never a personal account." },
      { q: "Does every Indian app charge TCS on foreign remittances?", a: "Yes—**TCS** is a statutory Income Tax Act rule under Section 206C(1G), not a provider choice. Any legitimate Indian bank or authorised dealer must apply the exact same FY 2026–27 TCS slabs above ₹10 lakh per PAN." },
    ],
    sources: [
      SOURCES.rbiLrsFaq,
      SOURCES.rbiFemaAuth,
      SOURCES.hdfcRemit,
      SOURCES.iciciM2w,
      SOURCES.sbiForex,
      SOURCES.dashx,
      SOURCES.infinity,
      SOURCES.skydo,
    ],
  },

  "cheapest-way-to-send-money-abroad-from-india": {
    intro:
      "If you only look at the ₹500 or ₹1,000 transfer fee on your Indian banking portal, sending money abroad looks remarkably cheap. **Then you check how many dollars or pounds actually landed—and realize ₹25,000 vanished along the way.** When remitting from India, the real bill is split across **four distinct layers**: the wire fee, the silent `TT Selling Rate` FX markup, GST (on both the fee *and* currency conversion), and SWIFT correspondent deductions. Master those four numbers and you can reliably save **1.5% to 3%** on every single outward transfer.",
    takeaways: [
      "The **exchange-rate markup (`2.5%–3.5%` on standard HDFC, ICICI & SBI retail card rates)** is almost always **5× to 30× bigger** than the ₹500–₹1,000 headline wire fee.",
      "**GST applies twice** on Indian outward wires: **18% GST on the service fee**, *plus* a statutory **forex conversion GST slab** (capped at ₹10,800 for very large conversions).",
      "On transfers above **₹5 lakh–₹10 lakh**, *never* accept the default net-banking card rate blindly—compare **RBI-authorised forex dealers** and ask your bank branch for a **negotiated treasury rate**.",
      "Avoid **SWIFT `SHA` leaks** ($15–$30 lost mid-route) by checking all-in `OUR` / Guaranteed Full Value pricing—and don't confuse refundable **TCS** (advance tax) with a permanent provider fee.",
    ],
    sections: [
      {
        id: "parts",
        heading: "The four real costs hidden inside an Indian outward transfer",
        lead: "Here is where every single rupee goes between leaving your Indian savings account and arriving abroad.",
        blocks: [
          list([
            "**1. Wire / service commission (+ 18% GST):** Usually ₹500 to ₹1,500 on Indian banks (e.g., HDFC ₹500 up to $500 / ₹1,000 above $500; ICICI Money2World ₹750–₹1,000; SBI ~$8–$10 online or 0.125% + ₹500 SWIFT at branch). Small on large transfers—painful on a ₹25,000 transfer.",
            "**2. Exchange-rate markup (`TT Selling Rate` vs. mid-market):** The heavyweight cost. Retail Indian bank portals routinely add **2.5% to 3.5%** over the live interbank rate. On ₹10 lakh, a 3% spread quietly costs **₹30,000**.",
            "**3. Statutory GST on currency conversion (Rule 32(2)(b)):** Even at a \"zero-fee\" dealer, Indian law levies a small slab-based GST on the INR value converted: `0.18%` up to ₹1 lakh (min ₹45), `₹180 + 0.09%` on ₹1L–₹10L, and `₹990 + 0.018%` above ₹10L (capped at `₹10,800`).",
            "**4. Intermediary SWIFT bank deductions ($15–$30):** If sent on `SWIFT SHA`, foreign correspondent banks in New York or London can clip **$15–$30 (₹1,300–₹2,700)** straight off the principal mid-flight. Selecting guaranteed full-value (`OUR`) prevents short-payment.",
          ]),
          note("What about TCS? Keep cash flow separate from real cost", "Tax Collected at Source (**TCS**—2% above ₹10L for self-funded education/medical, 20% above ₹10L for gifts/maintenance/investments effective April 1, 2026) temporarily ties up your cash until you file your ITR, **but it is not a fee kept by the bank**. Never skip a cheaper 0.7%-spread provider just because both providers legally collect the exact same statutory TCS."),
        ],
      },
      {
        id: "channel-comparison",
        heading: "HDFC vs. ICICI vs. SBI vs. Authorised Forex Dealers vs. Flywire",
        lead: "Side-by-side fee structures across India's most-used outward remittance options.",
        blocks: [
          INDIA_OUTWARD_CHANNELS_TABLE,
          GUIDE_VIDEOS.whyCost({
            title: "See why the lowest wire fee rarely delivers the most dollars or pounds",
            caption: "Watch how Railor combines fixed commission, GST, and FX spread into one total cost so you spot the true cheapest option in seconds.",
            cta: { label: "Compare INR → GBP / USD live", href: "/prices?from=INR&to=GBP&amount=100000&destinationCountry=GB&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
          }),
        ],
      },
      {
        id: "tactics",
        heading: "Five human tactics that consistently cut 1% to 2.5% off your cost",
        lead: "Used every semester by experienced Indian parents and NRIs moving money abroad.",
        blocks: [
          list([
            "**1. Batch smaller recurring transfers when possible.** Sending ₹40,000 every two weeks pays ₹1,000+ wire fees and intermediary charges *twice a month* (~5%+ drag!). Sending ₹1.2 lakh once every six weeks slashes fixed-fee drag by two-thirds.",
            "**2. Negotiate your bank's treasury rate above ₹5 lakh–₹10 lakh.** Never click *Submit* on HDFC, ICICI, Axis, or SBI's automated retail screen for a ₹15 lakh tuition wire without calling your relationship manager first. Show them a live **Railor** or forex-dealer quote—branches routinely have authority to cut 100–200 paise off the card rate.",
            "**3. Send Monday–Thursday morning IST (10:00 AM–2:30 PM).** That window catches peak Indian interbank forex liquidity when spreads are tightest. Avoid Friday evenings and weekends, when banks widen defensive FX cushions.",
            "**4. Compare `OUR` full-value wires instead of risking a short-paid `SHA` wire.** Having to send a *second* ₹5,000 wire just to top up a $25 shortfall on a university invoice triggers a whole second set of wire fees and bank delays.",
            "**5. Use separate family PANs legally when self-funding above ₹10 lakh** so you keep working capital free rather than locking 2% or 20% up in TCS until next July's ITR refund.",
          ]),
        ],
      },
      {
        id: "tcs",
        heading: "FY 2026–27 TCS reference (effective April 1, 2026)",
        lead: "Quick summary of the statutory advance tax rules so you budget the right total rupee balance.",
        blocks: [
          INDIA_TCS_TABLE,
          p("Read the full deep dive in [LRS limit and TCS on foreign remittances explained](/guides/lrs-limit-and-tcs-explained)."),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to find the cheapest India outward route today",
        lead: "Rates shift with every RBI and Fed headline—run this 60-second check right before you fund.",
        blocks: [
          {
            type: "steps",
            title: "Your 4-step cheapest-transfer routine on Railor",
            items: [
              {
                title: "Open Railor for your exact destination currency and rupee amount",
                text: "Start on [INR → GBP](/prices?from=INR&to=GBP&amount=100000&destinationCountry=GB&direction=send&profile=personal&country=IN&purpose=personal&market=1) (or switch to `USD`, `CAD`, `AUD`, `EUR`, `AED`, `SGD`) and enter your *real* rupee figure—say `₹2,50,000` or `₹12,00,000`.",
                action: { label: "Compare INR → GBP live", href: "/prices?from=INR&to=GBP&amount=100000&destinationCountry=GB&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
              },
              {
                title: "Sort by \"Cheapest\" and note the mid-market benchmark",
                text: "Railor prints the pure mid-market payout right below your rupee amount. Measure every bank or portal quote (including Flywire or your home bank's net-banking screen) against that exact benchmark.",
              },
              {
                title: "Inspect delivery proof and full-value terms before funding",
                text: "Click the top row to verify KYC requirements, delivery time, and whether intermediary SWIFT deductions are covered.",
              },
              {
                title: "Set a threshold email alert if your deadline is weeks away",
                text: "Pin your route in Railor and enable a **threshold rate alert** so you convert when the rupee dips in your favor instead of rushing on the last day.",
              },
            ],
          },
          GUIDE_FIGURES.railorRoute(
            "Benchmark your bank's TT Selling Rate against Railor before hitting Send",
            "Comparing your bank's retail quote against Railor's live mid-market line and specialist quotes immediately exposes whether you are losing ₹5,000 or ₹35,000 in hidden FX spread.",
          ),
        ],
      },
    ],
    faq: [
      { q: "What is genuinely the cheapest way to send money abroad from India?", a: "For amounts under ₹1 lakh, low-commission online bank portals or authorised forex apps keep fixed fees down. For **₹3 lakh to ₹25 lakh+**, **RBI-authorised forex dealers** or a **negotiated treasury rate at your AD-I bank** almost always beat default retail net-banking card rates by 1% to 2.5%." },
      { q: "Why is SBI sometimes cheaper on wire fees yet still expensive overall?", a: "SBI charges relatively modest fixed fees (around $8–$10 online or 0.125% + ₹500 SWIFT at branch), *but* its retail `TT Selling Rate` still typically carries a **2.5%–3.25% FX markup**—so always compare the *final foreign currency delivered*, not the wire fee alone." },
      { q: "Do I pay GST even if a forex provider advertises zero transfer fee?", a: "Yes. Under Indian GST Rule 32(2)(b), statutory GST applies on the **rupee value of currency converted** on a tiered slab (starting at ₹45 minimum up to a maximum cap of ₹10,800 on very large conversions), regardless of whether the provider charges a ₹0 service fee." },
      { q: "Is an international forex card cheaper than wiring money abroad?", a: "Forex cards are great for personal travel spending abroad, *not* for paying university tuition, rent, or family bank accounts—and loading a forex card also counts toward your LRS USD 250,000 cap and ₹10 lakh TCS threshold." },
      { q: "Can I use cryptocurrency to send money cheaper out of India?", a: "No—routing personal outward remittances through offshore crypto exchanges violates RBI LRS rules (overseas forex/crypto margin trading is prohibited) and creates severe FEMA and 30% Indian VDA tax risks. Always use RBI-authorised AD-I / AD-II channels." },
    ],
    sources: [
      SOURCES.hdfcRemit,
      SOURCES.iciciM2w,
      SOURCES.sbiForex,
      SOURCES.rbiLrsFaq,
      SOURCES.incomeTaxTcs,
    ],
  },

  "lrs-limit-and-tcs-explained": {
    intro:
      "Every time a resident Indian sends money abroad—whether ₹2 lakh for a child's rent in London, ₹18 lakh for a Master's semester in Toronto, or $5,000 into US index ETFs—two rules govern the transfer: the **RBI's Liberalised Remittance Scheme (LRS)** cap of **USD 250,000 per financial year**, and **Section 206C(1G) Tax Collected at Source (TCS)** under the Income-tax Act. Because **Union Budget 2026 revised the education and medical TCS rate effective April 1, 2026**, lots of older blogs still quote outdated ₹7 lakh or 5% numbers. Here is the clean, verified FY 2026–27 guide.",
    takeaways: [
      "**Annual LRS Limit:** Every resident individual in India (including minors via a guardian) may remit up to **USD 250,000 per financial year** (April 1–March 31) across *all* banks, forex dealers, and apps combined.",
      "**FY 2026–27 TCS Threshold (effective April 1, 2026):** **₹10 lakh per PAN per financial year** across LRS purposes (excluding overseas tour packages, which carry a **2% flat** rate from ₹1).",
      "**Updated TCS Rates above ₹10 lakh:** **0%** for **Section 80E education loans**; **2%** *(cut from 5% in Union Budget 2026)* for **self-funded education & medical treatment**; **20%** for **gifts, family maintenance, overseas equity/property investments & other LRS purposes**.",
      "**TCS is NOT an extra tax:** It is advance tax deposited against your `PAN` in **Form 26AS / AIS**—you offset it against your income tax liability or claim a full refund when filing your ITR.",
    ],
    sections: [
      {
        id: "what",
        heading: "What the RBI Liberalised Remittance Scheme (LRS) actually covers",
        lead: "One USD 250,000 annual bucket per resident individual—strictly for personal current and capital-account purposes.",
        blocks: [
          p("Introduced by the Reserve Bank of India in 2004 and progressively raised to **USD 250,000 per financial year** (April 1 to March 31), **LRS** lets any *resident individual* in India freely convert rupees into any freely convertible foreign currency (USD, GBP, EUR, CAD, AUD, AED, SGD, etc.) without asking the RBI for special case-by-case permission."),
          list([
            "**Who CAN use LRS:** Resident Indian individuals—including **minors** (where a parent or natural guardian countersigns `Form A2`). A **sole proprietor** remitting overseas also counts against their own individual USD 250,000 ceiling.",
            "**Who CANNOT use LRS:** Private/public limited companies, partnership firms, LLPs, Hindu Undivided Families (**HUFs**), trusts, and Non-Resident Indians (**NRIs**—NRIs instead remit from NRE/NRO accounts under separate FEMA rules). See our [NRE & NRO accounts guide](/guides/send-money-to-india-nre-nro-accounts).",
            "**Cumulative tracking across all channels:** Sending $20,000 through HDFC, $15,000 through ICICI, and $5,000 through an authorised forex card equals **$40,000** used out of your $250,000 annual ceiling. There is no cap on *how many* transfers you make inside that total.",
            "**Mandatory `PAN` + `Form A2`:** You cannot bypass `PAN` on any LRS amount, even $100. And under FEMA, **legal responsibility for declaring the true purpose and staying inside USD 250,000 stays with you**, not just the bank.",
          ]),
          GUIDE_FIGURES.kycDoc(
            "pan.webp",
            "Sample Indian PAN card—the universal tracking key for RBI LRS limits and Section 206C(1G) TCS credits",
            "Mandatory LRS document",
            "Your PAN ties together your USD 250,000 LRS limit, ₹10 lakh TCS threshold, and ITR refund",
            "Every Authorised Dealer bank reports your LRS transfers and TCS collections against your 10-character **`PAN`**, ensuring your TCS credit automatically appears inside **Form 26AS** and **AIS** on the Income Tax portal.",
          ),
        ],
      },
      {
        id: "tcs-slabs",
        heading: "Updated Section 206C(1G) TCS slabs effective April 1, 2026 (FY 2026–27)",
        lead: "Outdated articles still quote ₹7 lakh or 5%—here are the exact FY 2026–27 thresholds and rates after Union Budget 2026.",
        blocks: [
          INDIA_TCS_TABLE,
          p("Notice the crucial detail in how TCS is calculated: **it applies only to the incremental amount exceeding ₹10 lakh** (except overseas tour packages, which attract 2% flat from the first rupee). For example, if you send **₹14 lakh** in self-funded education remittances in FY 2026–27, 0% applies on the first ₹10 lakh and **2% applies only on the extra ₹4 lakh = ₹8,000 TCS**—*not* on the full ₹14 lakh."),
          tip("Watch what happens if an outward transfer is cancelled or bounced!", "Indian banks generally **cannot refund TCS in cash** once it has been deposited with the government—even if the overseas bank rejects and returns your wire due to a mistyped account number. You still get the money back, *but* only when you file your annual ITR. Triple-check every `IBAN`, `ABA`, `Sort Code`, and `BSB` before wiring!"),
        ],
      },
      {
        id: "purposes",
        heading: "Permitted vs. strictly prohibited LRS purposes",
        lead: "Picking the right RBI purpose code isn't red tape—it sets your TCS rate and keeps you squarely inside FEMA.",
        blocks: [
          {
            type: "table",
            caption: "Common RBI LRS purpose categories and prohibited activities under FEMA.",
            head: ["Category", "Examples", "LRS status"],
            rows: [
              ["**Studies abroad (`S0305`)**", "University tuition, hostel, GIC, student living expenses", "**Permitted** (0% loan / 2% self-funded > ₹10L)"],
              ["**Medical treatment (`S0304`)**", "Overseas hospital bills, specialist consultations", "**Permitted** (0% up to ₹10L / 2% > ₹10L)"],
              ["**Family maintenance & gifts (`S1301` / `S1302`)**", "Supporting close relatives abroad, personal gifts, donations", "**Permitted** (0% up to ₹10L / 20% > ₹10L)"],
              ["**Overseas investments & property**", "Foreign stocks/ETFs, overseas immovable property, foreign bank accounts", "**Permitted** (capital account; 20% TCS > ₹10L; strict FEMA reporting)"],
              ["**Prohibited remittances**", "Lotteries, sweepstakes, banned magazines, **margin trading / overseas forex trading**, remittances to FATF non-cooperative jurisdictions", "**Strictly Prohibited under LRS**"],
            ],
          },
          warn("Family pooling rules differ for current vs. capital account", "Resident family members (such as father and mother) can each use their own USD 250,000 LRS limit and ₹10 lakh zero-TCS threshold for current-account purposes like a child's overseas education. For **capital-account** transfers (like buying overseas property or funding a foreign brokerage account), family members can only club funds if they are **legal co-owners / joint holders**—never route someone else's money through your PAN to dodge TCS."),
        ],
      },
      {
        id: "claim-tcs",
        heading: "How to get your TCS money back (without waiting a day longer than needed)",
        lead: "TCS is advance tax—here is how salaried employees and self-employed taxpayers claim every rupee.",
        blocks: [
          list([
            "**Step 1 — Collect Form 27D & verify AIS:** Every quarter, your bank files a TCS return and issues **Form 27D**. Log in to `incometax.gov.in` and verify the exact TCS credit inside your **Annual Information Statement (AIS)** and **Form 26AS**.",
            "**Step 2 — Salaried employees can adjust TCS via payroll TDS!** Under Section 192(2B) rules, salaried taxpayers can submit TCS details to their employer so monthly salary **TDS** is reduced during the *same* financial year—meaning you don't have to wait until next July for an ITR refund!",
            "**Step 3 — Claim credit or refund in ITR:** When filing your annual ITR (ITR-1/2/3), confirm the auto-populated credit in **Schedule TCS**. Any excess over your total tax payable is refunded straight to your bank account with statutory interest where applicable.",
          ]),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor alongside your LRS & TCS planning",
        lead: "TCS comes back in your tax return—your bank's 3% FX markup NEVER comes back. Use Railor to eliminate the permanent loss.",
        blocks: [
          GUIDE_VIDEOS.stepAmount({
            title: "Model your exact LRS transfer amount and corridor on Railor",
            caption: "Separate refundable TCS from permanent FX spread + wire fees by checking live net payouts before funding your bank or forex dealer.",
            cta: { label: "Compare India outward routes", href: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
          }),
          {
            type: "steps",
            title: "Combine LRS compliance with Railor price checks",
            items: [
              {
                title: "Calculate your TCS buffer separately from the transfer amount",
                text: "Check your cumulative LRS spending since April 1 across all Indian banks. Set aside any required 2% or 20% TCS in your savings account so the bank doesn't reject your wire for insufficient balance.",
              },
              {
                title: "Benchmark the actual FX cost on Railor before paying",
                text: "Open [Railor's INR → USD comparator](/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1) (or GBP/CAD/AUD/EUR/AED/SGD) to compare net foreign currency delivered—this is the *permanent* cost you can shrink immediately.",
                action: { label: "Compare INR → USD live", href: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
              },
              {
                title: "Verify your transfer partner is RBI-authorised",
                text: "Before wiring a large LRS transfer to a new dealer, follow our [India safety & RBI verification checklist](/guides/is-this-money-transfer-service-safe-in-india).",
                action: { label: "Check RBI safety guide", href: "/guides/is-this-money-transfer-service-safe-in-india" },
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "What is the RBI LRS limit for an individual in India?", a: "**USD 250,000 per financial year** (April 1 to March 31) per resident individual, cumulative across all banks, forex dealers, and permitted foreign-currency remittances. Amounts above USD 250,000 require prior RBI approval." },
      { q: "Did the LRS TCS threshold change from ₹7 lakh to ₹10 lakh?", a: "Yes—the zero-TCS threshold for LRS remittances was raised to **₹10 lakh per PAN per financial year**, and **Union Budget 2026** further reduced the TCS rate on **self-funded education and medical remittances** above ₹10 lakh from 5% down to **2% effective April 1, 2026**." },
      { q: "Is there any TCS on education financed by an Indian bank loan?", a: "No—**0% TCS (Nil)** with no upper cap when the remittance is directly funded by a qualifying education loan from a specified financial institution under **Section 80E** of the Income-tax Act." },
      { q: "Does TCS apply to NRIs sending money from an NRE or NRO account?", a: "No. **LRS and LRS TCS apply only to resident individuals.** NRIs repatriating funds from NRE or NRO accounts follow separate FEMA rules (unlimited repatriation on NRE; up to USD 1M/FY with Form 15CA/15CB on NRO)." },
      { q: "Is TCS a permanent extra fee?", a: "No. Every rupee collected as TCS is advance income tax credited to your `PAN` in **Form 26AS / AIS**. You adjust it against your income tax liability (or salaried payroll TDS) or claim it as a direct refund when filing your ITR." },
    ],
    sources: [
      SOURCES.rbiLrsFaq,
      SOURCES.incomeTaxTcs,
      SOURCES.hdfcRemit,
      SOURCES.iciciM2w,
    ],
  },

  "receive-money-from-abroad-in-india": {
    intro:
      "If you are an **Indian freelancer, software developer, designer, SaaS founder, or remote export agency** billing clients in the US, UK, or Europe, how you get paid can quietly determine whether you lose **₹40,000 a year or ₹4,00,000 a year**. For years, Indians got stuck choosing between **PayPal India** (which swallows **4.4% + a steep 3%–4% FX spread**—nearly 8% gone!) and **traditional bank SWIFT wires** (slow, opaque TT buying rates, $20–$35 correspondent deductions, and chasing branch managers for a `FIRC`). Today, **local virtual receiving accounts** let your US client pay via free domestic `ACH`, convert at mid-market, and email your `e-FIRA` automatically for **0.35% to 1.0%**.",
    takeaways: [
      "**Virtual receiving accounts beat PayPal & bank SWIFT wires by 3% to 7%:** Your overseas client pays into local USD/GBP/EUR bank details (zero wire fees for them!), and INR settles into your Indian bank within 24–48 hours.",
      "**Live-checked fee structures (December 2026):** **DashX** (0.35% flat, free eFIRA), **Infinity** (0.5% GST incl., free FIRA), **Zendt** (0.5% including GST for local and SWIFT deposits), **Mulya** (1% all-incl.), **PayGlocal** ($10/$18/0.25% + GST), **Skydo** ($19/$29/0.3% + GST, instant FIRA), and **Wise Business** (1.6% + $1.46 + 18% GST on USD ACH).",
      "**Never use personal remittance apps** (like Xoom, Remitly Personal, or Western Union) for business invoices—they violate export rules and **do not issue `e-FIRA` / `e-FIRC`**, putting your **0% GST export status** at risk.",
      "Always pair every foreign invoice with the right **RBI Purpose Code** (e.g., `P0802` software consultancy, `P0807` off-site software exports, `P1007` advertising/design), a GST **`LUT`** (if GST-registered), and archived **`e-FIRA`** certificates.",
    ],
    sections: [
      {
        id: "compare-platforms",
        heading: "Indian freelancer & exporter receiving platforms compared side by side",
        lead: "Every number below comes directly from first-party pricing pages checked on Railor (December 2026)—no sponsored placements.",
        blocks: [
          p("Look closely at how **percentage-based platforms** (DashX, Infinity, Zendt, Mulya, Wise Business) compete against **flat-fee slab platforms** (Skydo, PayGlocal, Xflow, Razorpay MoneySaver). On a **$1,000** invoice, `0.35%` ($3.50) crushes a `$19 + GST` ($22.42) flat fee. On an **$8,000** agency retainer, however, a `$29 + GST` ($34.22 = **0.43%**) or `$18 + GST` flat slab can rival or beat percentage fees!"),
          {
            type: "table",
            caption: "Published fee schedules for receiving USD client payments into India (checked December 2026; verify live payouts & GST treatment on Railor).",
            head: ["Platform", "Published fee (USD bank receipt)", "FX markup policy", "FIRA / e-FIRC & notes"],
            rows: [
              ["**DashX**", "**0.35% flat** *(no GST added on fee)*", "0% advertised (mid-market)", "**Free `eFIRA`** for fiat receipts; fast local ACH settlement"],
              ["**Infinity**", "**0.50% flat** up to $50k *(GST included)*", "0% advertised (mid-market)", "**Free automatic `FIRA`**; custom pricing above $50k"],
              ["**Zendt**", "**0.50% including GST** on bank deposits", "0% advertised (live rate)", "**Free `FIRA`** every payment; local USD/GBP/EUR/CAD/AUD + 33+ SWIFT"],
              ["**Mulya**", "**1.0% all-inclusive** *(no extra GST)*", "0% advertised", "**Free remittance documents**; simple flat %"],
              ["**PayGlocal** *(Bank Collections)*", "**$10** (≤$2k) / **$18** (≤$7.5k) / **0.25%** (>$7.5k) + 18% GST", "0% advertised", "Very strong on $3k–$7.5k invoices; bank collection product (not cards)"],
              ["**Skydo**", "**$19** (≤$2k) / **$29** ($2k–$10k) / **0.3%** (>$10k) + 18% GST", "0% advertised", "**Instant `FIRA`** every payment; shines on **$5k–$10k+** invoices"],
              ["**Xflow**", "Starter: **$12** (≤$2k) / 0.6%; Growth: **$20** (≤$5k) / 0.4%", "Live withdrawal rate *(confirm at payout)*", "Bank confirmation letter; reverse-charge GST may apply (US entity)"],
              ["**Wise Business India**", "**1.6% + $1.46** + 18% GST *(USD ACH)*", "True **mid-market rate**", "Automatic **`e-FIRC`** (confirm free vs $2 fee); **₹25 lakh max/txn**"],
              ["**Razorpay MoneySaver**", "**₹1,000** (<₹1L) / **1%** (≥₹1L) + 18% GST", "0% advertised", "Local bank-transfer product (separate from Razorpay 2%+ card links)"],
              ["**PayPal India** *(Commercial)*", "~**4.4%** + fixed fee *(varies by volume)*", "**~3%–4% FX spread** on auto-INR sweep", "**~7%–8% effective total loss**; convenient for small card buyers, costly for retainers"],
              ["**Traditional Indian Bank SWIFT**", "₹500–₹1,500 + $15–$35 correspondent fees", "**1.5%–3.5%** retail `TT Buying Rate`", "Manual branch follow-up & ₹200–₹500+ fee often needed for `FIRC`"],
            ],
          },
          GUIDE_VIDEOS.stepCompare({
            title: "Watch Railor rank Indian freelancer receiving accounts by net INR received",
            caption: "Switch to Freelancer → Getting paid on Railor to compare DashX, Infinity, Zendt, Skydo, PayGlocal, Wise Business, and Razorpay at your exact invoice amount.",
            cta: { label: "Compare freelancer payouts live", href: "/freelancer-payments-india" },
          }),
        ],
      },
      {
        id: "how-local-accounts-work",
        heading: "Why local virtual receiving accounts feel magical to overseas clients",
        lead: "Your US or UK client stops complaining about $40 international wire fees—and pays you like a local vendor.",
        blocks: [
          p("When you ask a US startup founder to send an international SWIFT wire to your HDFC or SBI branch in Bengaluru, they groan: their US bank charges them $35–$45, asks for Indian SWIFT & intermediary codes, and takes four days. When you instead give them a **virtual USD receiving account** from DashX, Infinity, Zendt, Skydo, or Wise Business, they receive a standard **US 9-digit `ABA routing number` + US account number**."),
          p("Your client sends a **free domestic US `ACH` transfer** from Mercury, Brex, Chase, or Bill.com. The receiving platform catches the USD domestically, converts it cleanly to INR at (or near) the mid-market rate, deposits rupees straight into your Indian bank account via NEFT/IMPS the next business day, and drops an official **`e-FIRA`** PDF straight into your dashboard."),
          GUIDE_FIGURES.kycDoc(
            "gst.webp",
            "Sample Indian GST registration / export compliance document alongside PAN and IEC references",
            "Freelancer & exporter KYC",
            "Documents to prepare once for instant Indian export-receiving approval",
            "Individual freelancers typically onboard with **`PAN`**, **`Aadhaar` / Passport**, a short **video KYC / liveness selfie**, and Indian bank details. Registered exporters & agencies also keep **GST Certificate**, **Letter of Undertaking (`LUT`)**, and **Importer-Exporter Code (`IEC`)** handy (required for goods exports and DGFT `e-BRC`).",
          ),
        ],
      },
      {
        id: "compliance",
        heading: "FIRA, e-FIRC, GST LUT, and RBI Purpose Codes—without the CA jargon",
        lead: "Keep these four pieces tidy from Invoice #1 so tax season and GST notices never stress you out.",
        blocks: [
          list([
            "**`e-FIRA` / `e-FIRC` (Foreign Inward Remittance Advice / Certificate):** Proof issued by an AD Category-I partner bank showing foreign currency landed in India against your export invoice. Essential to prove **zero-rated export of services (0% GST)** and reconcile foreign income in your ITR.",
            "**GST & Letter of Undertaking (`LUT`):** Under Indian GST law, export of services is *zero-rated*—you don't charge 18% GST to a US or UK client. Once your aggregate turnover crosses the statutory threshold (₹20 lakh for services; ₹10 lakh in special-category states), register for GST and file a free annual **`LUT` (Form GST RFD-11)** on the GST portal *before* billing zero-rated export invoices.",
            "**RBI Purpose Codes:** Always ensure the right export code is tagged on your inward settlement—common codes include **`P0802`** (Software consultancy & implementation), **`P0807`** (Off-site software exports), **`P0803`** (Data processing / ITES), **`P1006`** (Business & management consultancy), and **`P1007`** (Advertising / market research / creative design).",
            "**Income Tax Section 44ADA (Presumptive Taxation):** Eligible Indian resident freelancers (software, engineering, design, technical consultancy) with gross receipts up to statutory limits (₹75 lakh where ≥95% receipts are digital) can often declare **50% of gross receipts as net taxable profit** under Section 44ADA—always confirm eligibility and advance tax deadlines with a Chartered Accountant.",
          ]),
          warn("Never accept foreign client pay into a personal remittance app", "Apps like **Xoom**, **Remitly Personal**, and **Western Union** are licensed strictly for *personal family support*, NOT commercial export of services. They tag transfers with personal purpose codes (`P1301`) and cannot issue export `e-FIRA`—leaving you exposed if GST or Income Tax authorities audit your foreign credits."),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor before sending every international client invoice",
        lead: "Because flat-fee vs. percentage winners flip around $3,000–$5,000, a 20-second Railor check puts thousands of extra rupees into your Indian bank.",
        blocks: [
          {
            type: "steps",
            title: "Your 4-step Indian freelancer payout workflow on Railor",
            items: [
              {
                title: "Open Railor's Freelancer / Getting paid comparator",
                text: "Select **Freelancer** (or **Business**) → **Getting paid**, pick your client's currency (`USD`, `GBP`, `EUR`, `CAD`, `AUD`), and type your exact invoice size (`$1,000`, `$4,500`, or `$12,000`).",
                action: { label: "Compare Indian freelancer payouts", href: "/freelancer-payments-india" },
              },
              {
                title: "Check both the net INR received AND the FIRA / GST badges",
                text: "Railor automatically calculates **18% GST on provider fees** where applicable (so you compare *true* all-in rupees, not pre-GST marketing headlines) and displays whether **`e-FIRA` is free and automatic**.",
              },
              {
                title: "Open the \"KYC\" tab to verify approval time and KYC partners",
                text: "See exact document photo specimens (`PAN`, `Aadhaar`, Video KYC, `GST`, `IEC`) and verified approval windows before signing up for a receiving account.",
              },
              {
                title: "Watch out for \"Published estimate · partial\" flags",
                text: "Railor explicitly highlights when a provider does not publish its executable FX rate or charges reverse-charge GST—and never lets incomplete pricing outrank complete models.",
              },
            ],
          },
          GUIDE_VIDEOS.stepDetails({
            title: "Inspect exact KYC documents, FIRA inclusion, and GST math inside Railor",
            caption: "Tap any freelancer receiving platform in Railor to inspect its KYC documents, approval times, and GST-inclusive fee math.",
            cta: { label: "Open freelancer price check", href: "/freelancer-payments-india" },
          }),
        ],
      },
    ],
    faq: [
      { q: "What is the cheapest way for an Indian freelancer to receive USD from a US client?", a: "For invoices under ~$3,000, low-percentage local receiving accounts like **DashX** (0.35% flat), **Infinity** (0.5% incl. GST), and **Zendt** (0.5% including GST) typically leave the most rupees in your bank. For **$5,000–$10,000** invoices, flat-slab options like **PayGlocal** ($18 + GST up to $7.5k) and **Skydo** ($29 + GST up to $10k) become razor-sharp. Compare your exact invoice live on Railor." },
      { q: "Why does PayPal take so much money when receiving USD in India?", a: "PayPal India combines a commercial cross-border fee (~**4.4%**) with an automatic mandatory INR sweep at a **~3%–4% exchange-rate spread**, costing Indian freelancers roughly **7% to 8%** of every invoice." },
      { q: "What is the difference between FIRA, e-FIRA, and FIRC?", a: "Historically banks issued paper **FIRC** (Foreign Inward Remittance Certificate) for all inflows; today, under RBI guidelines, export of services and goods receipts receive an electronic **FIRA / e-FIRA** (Foreign Inward Remittance Advice) issued by the AD-I partner bank, which satisfies GST export audits and income tax records. (Paper/special e-FIRC is now mainly specific to FDI/equity inflows.)" },
      { q: "How long does it take to get rupees via DashX, Infinity, Skydo, or Wise Business?", a: "Once your client's domestic US ACH or UK Faster Payments hits your virtual account, INR conversion and local NEFT/IMPS deposit into your Indian bank typically settle within **24 hours (1 business day)**." },
      { q: "Can I hold USD in a receiving account forever instead of converting to INR?", a: "Under RBI FEMA rules, Indian export proceeds must generally be repatriated to India within the statutory realization period (typically 9 months unless holding an authorized **EEFC** account with an Indian AD-I bank). Most Indian fintech receiving platforms auto-convert and sweep INR to your Indian bank immediately." },
    ],
    sources: [
      SOURCES.dashx,
      SOURCES.infinity,
      SOURCES.zendt,
      SOURCES.skydo,
      SOURCES.payglocal,
      SOURCES.xflow,
      SOURCES.wiseIndiaReceive,
      SOURCES.paypalFeesUs,
    ],
  },

  "swift-charges-our-sha-ben-explained": {
    intro:
      "You wire **$5,000.00** to a university bursar in Boston or a supplier in Munich. Three days later you get an awkward email: *\"Thanks, we received $4,975.00—your invoice is still $25 short and your registration is on hold.\"* Nobody stole your $25. You just ran head-first into a three-letter code buried on every SWIFT wire form: **`OUR`, `SHA`, or `BEN`**. Understanding those three codes takes two minutes and saves you from short-paid invoices, repair fees, and awkward second wires for life.",
    takeaways: [
      "**`OUR` (Sender pays all):** You pay your bank's fee *plus* estimated intermediary/correspondent charges upfront so the recipient receives the **full invoice amount**—mandatory for university tuition, visa fees, GICs, and strict B2B invoices.",
      "**`SHA` (Shared — the bank default):** You pay your bank's outgoing fee, while correspondent banks in the middle (**typically $15–$30**) and the receiving bank deduct their charges straight from the transfer principal.",
      "**`BEN` (Beneficiary pays all):** *Every* fee—sending, intermediary, and receiving—is stripped out of the recipient's payout. Almost never recommended unless explicitly agreed.",
      "**Best way to skip SWIFT charges altogether:** Use a modern local-rail provider (**Wise, Atlantic Money, Instarem, DashX, Skydo**) whenever available—zero correspondent banks, exact locked payout.",
    ],
    sections: [
      {
        id: "options",
        heading: "OUR, SHA, and BEN compared side by side",
        lead: "Every SWIFT MT103 wire carries Field 71A—a tiny three-letter instruction telling banks along the route whose pocket to dip into.",
        blocks: [
          {
            type: "table",
            caption: "SWIFT charge instruction codes (Field 71A) compared (checked December 2026).",
            head: ["SWIFT code", "Who pays sending bank?", "Who pays intermediary & receiving banks?", "What arrives at recipient?", "When to choose it"],
            rows: [
              ["**`OUR`** *(Remitter bears all)*", "**Sender** (upfront + extra OUR fee)", "**Sender** (billed upfront or occasionally settled later)", "**Full exact amount** *(intended)*", "**University tuition, Canada GIC, visa fees, strict B2B invoices**"],
              ["**`SHA`** *(Shared — default)*", "**Sender**", "**Deducted from principal** mid-route ($15–$30 typical) + receiving bank fee", "**Less than you sent** (unpredictable shortfall)", "Everyday personal wires where a $20 variance won't break anything"],
              ["**`BEN`** *(Beneficiary pays all)*", "**Deducted from principal**", "**Deducted from principal**", "**Heavily trimmed payout**", "Rare; only when the payee explicitly agreed to absorb every bank fee"],
            ],
          },
          p("Look at why `SHA` surprises so many people: international SWIFT wires don't fly nonstop from HDFC Mumbai to a small university credit union in Ohio. Instead, the wire hops through one or two giant **correspondent clearing banks** (like JPMorgan Chase, Citibank, Barclays, or Deutsche Bank) that maintain mutual `nostro / vostro` accounts. Each hop can levy a **$15 to $30 \"lifting fee\"**—and under `SHA`, they clip it straight out of your money before forwarding the rest."),
        ],
      },
      {
        id: "real-world-indian-banks",
        heading: "How Indian & global banks price `OUR` (Guaranteed Full Value)",
        lead: "Paying ₹300–₹1,000 extra upfront for guaranteed full value is vastly cheaper than sending a second emergency wire.",
        blocks: [
          list([
            "**ICICI Bank Money2World:** Explicitly markets a **₹1,000 flat Guaranteed Full Value** option on major home corridors (USA, UK, Eurozone, Australia, Canada), versus ₹750 for standard non-guaranteed routes—making `OUR` an easy no-brainer for tuition or rent.",
            "**HDFC Bank & SBI:** Offer *Remitter Bears All (`OUR`)* / *Full Value* checkboxes during net-banking or branch LRS wires, typically adding a fixed foreign-bank charge upfront (often $15–$25 equivalent in INR + GST) so correspondent deductions don't touch the invoice.",
            "**Watch out for \"retroactive `OUR` billing\" and PSD2 rules:** Under EU/EEA **PSD2** law, transfers entirely inside the European Economic Area in EEA currencies must generally use **`SHA`**. And on exotic non-major SWIFT routes, even an `OUR` instruction can occasionally lead to a follow-up debit from your sending bank if a third-tier foreign bank billed more than estimated—always ask your bank for the **`SWIFT MT103` copy** once dispatched.",
          ]),
          tip("Why the `SWIFT MT103` copy is your golden receipt", "Whenever a university or foreign vendor says *\"We received $25 less\"* or *\"We haven't seen the funds,\"* ask your bank for the **SWIFT `MT103` confirmation slip**. It proves the exact value date, Field `71A` (`OUR` vs `SHA`), intermediary bank BIC, and any fee taken in transit."),
          GUIDE_VIDEOS.whyCost({
            title: "Compare SWIFT wire deductions vs. locked local-rail payouts",
            caption: "Railor shows both the upfront fee and hidden FX spread—and flags providers that settle via local rails with zero correspondent bank deductions.",
            cta: { label: "Compare exact payouts live", href: "/prices" },
          }),
        ],
      },
      {
        id: "skip-swift",
        heading: "Even better than `SWIFT OUR`: skipping SWIFT altogether",
        lead: "Modern fintech rails deliver exact amounts without ever touching a correspondent bank.",
        blocks: [
          p("If your corridor is served by a specialist using **local domestic clearing networks**—like **Wise**, **Instarem**, **Atlantic Money**, **Remitly**, or Indian export-receiving accounts like **DashX**, **Infinity**, **Zendt**, and **Skydo**—your transfer never boards the SWIFT chain at all. You pay locally on your side, the provider pays locally on the recipient's side (via US ACH, UK Faster Payments, SEPA, or Indian NEFT/IMPS), and **the exact penny shown on screen arrives intact**, with zero `$25` correspondent leaks."),
          p("Use SWIFT `OUR` strictly when you *must* wire through a traditional bank—such as an Indian LRS outward university tuition wire or a large corporate payment into an exotic currency."),
          GUIDE_FIGURES.railorRoute(
            "Spot local-rail payouts vs. international SWIFT wires at a glance in Railor",
            "Railor labels local bank deposits, receiving accounts, and international SWIFT wires clearly—so you know immediately when a transfer avoids correspondent bank deductions.",
          ),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to avoid surprise SWIFT deductions",
        lead: "See upfront whether a provider settles locally or over SWIFT before you send a single rupee or dollar.",
        blocks: [
          {
            type: "steps",
            title: "Check exact arrival guarantees on Railor",
            items: [
              {
                title: "Search your exact corridor and amount on Railor",
                text: "Open [Convert currencies](/prices) for your pair. Railor ranks providers by **exact recipient amount delivered** so you immediately spot local-rail specialists that outperform SWIFT bank wires.",
                action: { label: "Compare your route live", href: "/prices" },
              },
              {
                title: "Check the payout rail pill on every card",
                text: "Look for **Local bank deposit** / **Receiving account** pills versus **International wire (SWIFT)** labels—and read Railor's transparent notes flagging whenever sender-bank or intermediary charges sit outside a quote.",
              },
              {
                title: "Double-check recipient routing codes before wiring",
                text: "A mistyped `SWIFT/BIC`, `IBAN`, or `ABA` routing number triggers an expensive **$25–$50 SWIFT repair charge** on top of `OUR` fees. Verify every code using [IBAN, SWIFT, routing number, sort code and IFSC explained](/guides/iban-swift-bic-explained).",
                action: { label: "Check country bank codes", href: "/guides/iban-swift-bic-explained" },
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "What do OUR, SHA, and BEN stand for on a SWIFT wire?", a: "**`OUR`** = *Our (sender's) charges* — sender pays all sending, intermediary, and receiving fees. **`SHA`** = *Shared* — sender pays own bank, intermediary and receiving fees are deducted from the recipient's amount. **`BEN`** = *Beneficiary* — recipient pays every single bank fee." },
      { q: "Which SWIFT charge code should I choose for university tuition or a Canadian GIC?", a: "Always choose **`OUR` (Guaranteed Full Value)**. On `SHA`, correspondent banks can deduct $15–$30 in transit, leaving your tuition invoice or CAD 20,635 GIC short and delaying your enrolment or visa file." },
      { q: "Why did my recipient receive $25 less even though my bank charged me a wire fee?", a: "Your wire almost certainly went out on **`SHA`** (the default on most retail bank screens). Your wire fee covered *only* your sending bank—an intermediary correspondent bank in the US or Europe deducted $15–$30 mid-flight." },
      { q: "Does `SWIFT OUR` cost more upfront?", a: "Yes—banks typically charge an extra **$15 to $30 equivalent** (for example, ICICI Money2World charges ₹1,000 vs ₹750) to pre-fund correspondent charges. It is still far cheaper than sending a second top-up wire." },
      { q: "Do Wise, Remitly, or Skydo have SWIFT OUR/SHA fees?", a: "When they settle over **local domestic bank rails** (ACH, Faster Payments, SEPA, IMPS/NEFT), there are **no SWIFT correspondent banks** at all—the exact figure shown at checkout lands intact. SWIFT fees apply only if a specific exotic currency requires a wire payout." },
    ],
    sources: [
      SOURCES.iciciM2w,
      SOURCES.hdfcRemit,
      SOURCES.sbiForex,
      SOURCES.wisePricingUs,
      SOURCES.moneyTransfersBest,
    ],
  },

  "is-this-money-transfer-service-safe-in-india": {
    intro:
      "Every week, thousands of Indians see a glossy Instagram ad or a WhatsApp forward promising *\"Send money to the USA/UK at ZERO markup, no PAN, no TCS!\"* **Stop immediately.** In India, handling foreign exchange without explicit Reserve Bank of India authorisation is illegal under **Section 10 of FEMA**, and unlicensed apps or hawala-style \"peer swaps\" expose you to frozen bank accounts, zero recourse if your lakhs disappear, and Enforcement Directorate scrutiny. Taking **three minutes** to run this official RBI check protects your life savings.",
    takeaways: [
      "Under **FEMA (Foreign Exchange Management Act, 1999)**, *only* **RBI-authorised entities**—**AD Category-I banks**, **AD Category-II dealers**, **FFMCs** (for permitted forex/MTSS), or **RBI PA-CB** payment aggregators—may handle cross-border remittances in India.",
      "Verify any company directly on **`rbi.org.in` → FEMA** across both the active **Authorised Dealer / FFMC** lists *and* the **List of Cancelled FFMC Licences**.",
      "**Real regulatory checks are a GREEN flag:** Any legitimate Indian remittance service *must* verify your **`PAN`**, **`Aadhaar`/Passport KYC**, and **`Form A2` purpose**—anyone offering \"no PAN / no TCS\" is breaking the law or scamming you.",
      "Never pay into a **personal bank account** or share an **OTP / screen-share**—and if scammed, call India's national cybercrime helpline **`1930`** or report on **`cybercrime.gov.in`** immediately.",
    ],
    sections: [
      {
        id: "authorised",
        heading: "Who is legally allowed to move your money across India's border?",
        lead: "FEMA divides Indian foreign-exchange licences into four clear tiers—knowing them lets you verify any app in 60 seconds.",
        blocks: [
          {
            type: "table",
            caption: "RBI FEMA authorisation tiers in India and what each can legally do (checked December 2026).",
            head: ["RBI licence category", "Who holds it", "What they are legally allowed to do"],
            rows: [
              ["**Authorised Dealer Category-I (`AD-I`)**", "Scheduled commercial banks (SBI, HDFC, ICICI, Axis, Kotak, Yes Bank, HSBC, DBS, etc.)", "**Full spectrum:** all permitted LRS outward transfers, corporate trade, NRE/NRO accounts, and issuing `e-FIRA` / `e-FIRC`"],
              ["**Authorised Dealer Category-II (`AD-II`)**", "Upgraded non-bank forex firms & select cooperative banks", "Permitted non-trade current-account remittances (education, travel, family maintenance under LRS), forex cards, and MTSS agent payouts"],
              ["**Full-Fledged Money Changer (`FFMC`)**", "Authorised non-bank forex changers", "Buying/selling foreign currency notes, coins, forex cards, and acting as Indian **MTSS** inward personal remittance agents (e.g., cash pickup)"],
              ["**Payment Aggregator – Cross Border (`PA-CB`)**", "RBI-regulated cross-border fintechs partnering with AD-I banks", "Facilitating regulated online import/export cross-border payments (e.g., freelancer & SaaS export collections) under RBI caps & AD-I settlement"],
            ],
          },
          p("Notice how fintech apps work legally in India: even if a modern fintech app itself is *not* a commercial bank, it **must** either hold an active RBI **AD-II / PA-CB** authorisation or explicitly name its **RBI AD Category-I partner bank** in its legal footer and terms of service (for example, routing settlement through Yes Bank, HDFC, RBL, Axis, or DBS India)."),
        ],
      },
      {
        id: "check",
        heading: "Your 5-minute RBI safety verification checklist",
        lead: "Run these five checks before transferring ₹1 to any platform you haven't used before.",
        blocks: [
          list([
            "**1. Read the website footer for the legal entity & RBI partner.** Look for the exact registered Indian company name (`Private Limited` / `Limited`), CIN, and explicit mention of its **AD-I partner bank**, **AD-II licence**, or **PA-CB** status. Vague language like *\"global fintech network\"* with no named Indian bank is an immediate stop sign.",
            "**2. Cross-check on `rbi.org.in` (including the Cancelled list!).** Visit the RBI website → **FEMA** → check the regional lists of **Authorised Dealers Category-I**, **Category-II**, and **FFMCs**—and *always* scan the **\"List of Full Fledged Money Changers Licences Cancelled\"** to confirm a licence hasn't been revoked.",
            "**3. Look for mandatory `PAN`, KYC, and `Form A2` compliance.** Ironically, friction is your friend here: a licensed Indian service is **legally required** to collect your `PAN`, run identity verification, declare your purpose (`Form A2` outward / Purpose Code inward), and apply statutory TCS above ₹10 lakh.",
            "**4. Confirm the rupee payment account is a verified corporate / nodal account.** When funding an outward transfer by NEFT/RTGS, the beneficiary account name must match the **authorised corporate entity or nodal bank account**—*never* an individual's personal savings account or random UPI handle.",
            "**5. Check recent regulatory & Enforcement Directorate news.** Even slick tech startups can run into FEMA trouble if they collect funds without proper AD-I / PA-CB approval. A quick news search for `<provider name> RBI FEMA` before trusting them with ₹10 lakh takes ten seconds.",
          ], true),
          GUIDE_FIGURES.kycDoc(
            "aadhaar.webp",
            "Sample Indian Aadhaar verification reference illustrating standard legitimate RBI KYC checks",
            "Legitimate KYC signal",
            "Regulated platforms verify PAN + Aadhaar/Passport via DigiLocker or Video KYC—never over WhatsApp",
            "Legitimate RBI-regulated services use encrypted in-app DigiLocker, CKYC, or Video KYC portals. **Never** send photos of your PAN, Aadhaar, or bank OTPs to an unknown agent on WhatsApp or Telegram.",
          ),
        ],
      },
      {
        id: "scams",
        heading: "Seven unmistakable red flags of a remittance scam or illegal hawala trap",
        lead: "If you see even ONE of these seven signs, close the app and walk away immediately.",
        blocks: [
          list([
            "**\"Zero TCS, No PAN needed!\"** — Illegal hawala / informal swap. Your Indian bank account can be frozen by cyber-police if linked to mule accounts.",
            "**Asking you to transfer INR to a stranger's personal savings account** while someone abroad \"Zelles\" your relative in the US (*peer-to-peer informal swap*—violates FEMA Section 3 and routinely ends in fraud or frozen accounts).",
            "**Exchange rates 3%–5% better than the live mid-market rate** with zero explanation (no legitimate business loses money on every transfer).",
            "**Urgency & secrecy:** \"Lock this rate in 10 minutes before it expires!\" or \"Don't tell your bank it's for investment.\"",
            "**Asking for your bank OTP, UPI PIN, net-banking password, or AnyDesk/TeamViewer screen-share.**",
            "**Unsolicited offers on WhatsApp, Telegram, or Instagram DMs** posing as \"student forex agents.\"",
            "**No traceable transaction reference (`UTR` / `SWIFT MT103`)** or refusal to state their refund timeline if a wire fails.",
          ]),
          warn("Already transferred money to a suspected scammer? Act in minutes, not days", "Immediately **(1)** call your Indian bank's fraud desk with the exact `UTR` reference to request a lien/recall, **(2)** dial India's national cybercrime helpline **`1930`**, and **(3)** file an online complaint at `https://cybercrime.gov.in` with screenshots of all chats and payment receipts."),
        ],
      },
      {
        id: "use-railor",
        heading: "How Railor helps you vet providers before you ever click Sign Up",
        lead: "Railor checks regulatory rails, surfaces KYC partners, and flags compliance alerts transparently right alongside every quote.",
        blocks: [
          GUIDE_VIDEOS.stepDetails({
            title: "Audit FEMA badges, KYC verification partners, and official sources inside Railor",
            caption: "Every eligible Indian provider on Railor shows its regulatory compliance summary, first-party source links, and exact KYC documents upfront.",
            cta: { label: "Inspect verified providers", href: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
          }),
          {
            type: "steps",
            title: "Use Railor as your safety filter before sending from India",
            items: [
              {
                title: "Start from Railor's curated, source-linked provider directory",
                text: "Instead of clicking random Google or Instagram ads, open [Railor's live comparator](/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1) where every listed provider links directly to its verified official domain and published fee schedule.",
                action: { label: "Compare verified India providers", href: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
              },
              {
                title: "Click into the FEMA / regulatory badge and KYC tab",
                text: "Inspect whether the provider routes via RBI-authorised AD-I partner banks or MTSS agents, who performs the KYC verification, and whether Railor has flagged any active regulatory or pricing cautions.",
              },
              {
                title: "Verify the domain matches when clicking out",
                text: "Always confirm your browser address bar shows the provider's official `https://` domain before uploading `PAN` or funding via NEFT/RTGS.",
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "How do I verify if a money transfer service is RBI-authorised in India?", a: "Check the company's legal footer for its exact Indian corporate name and **AD-I / AD-II / FFMC / PA-CB** status, then verify that entity on **`rbi.org.in` → FEMA**—and check the **Cancelled FFMC Licences** list to ensure its licence is still active." },
      { q: "Is peer-to-peer currency swapping (\"I'll pay INR to your dad, you Zelle my brother USD\") legal in India?", a: "No. Informal cross-border settlement outside RBI-authorised channels violates **Section 3 of FEMA** (often called hawala / unauthorised foreign exchange dealing) and leaves you with zero legal protection—plus severe bank-freeze risks if any counterparty account is linked to cyber-fraud." },
      { q: "Are online apps like BookMyForex, ICICI Money2World, Skydo, DashX, and Wise Business safe?", a: "Regulated Indian platforms that route funds through **RBI-authorised AD Category-I partner banks**, collect mandatory `PAN` & purpose codes, and issue official `SWIFT MT103` or `e-FIRA` documentation operate within FEMA. Always verify current live product availability and regulatory status before large transfers." },
      { q: "Why does a safe transfer app ask for my PAN, Aadhaar, and a selfie?", a: "RBI Master Directions on KYC and FEMA mandate identity verification, `PAN` reporting, and sanctions screening before releasing international remittances. Skipping KYC is a hallmark of an unlicensed operator, not a perk." },
      { q: "What should I do immediately if I accidentally sent money to a fake forex agent?", a: "Call **`1930`** (India's National Cybercrime Helpline), file a complaint on **`cybercrime.gov.in`** immediately, and contact your Indian bank's fraud team with the `UTR` / `IMPS` reference so they can attempt to freeze funds before they are withdrawn." },
    ],
    sources: [
      SOURCES.rbiFemaAuth,
      SOURCES.rbiLrsFaq,
      SOURCES.incomeTaxTcs,
    ],
  },

  "send-money-to-india-nre-nro-accounts": {
    intro:
      "If you are a **Non-Resident Indian (NRI)** sending savings back home—or supporting parents in India—choosing the wrong Indian bank account can accidentally trap your money inside India or trigger an unnecessary **30% TDS tax hit** on your interest. Under RBI FEMA rules, **NRE**, **NRO**, **FCNR(B)**, and a **resident family member's savings account** behave completely differently once the rupees land. Here is the clear, human breakdown so your money lands in the exact right bucket the first time.",
    takeaways: [
      "**NRE (Non-Resident External):** For *foreign-earned* income sent into India in INR. **Interest is 100% tax-free in India** and both principal and interest are **100% freely repatriable** back abroad with zero upper limit.",
      "**NRO (Non-Resident Ordinary):** Built for *India-sourced* income (rent, Indian dividends, pension, property sale). Interest faces **~30% TDS (+ surcharge/cess)** unless reduced via DTAA, and repatriation abroad is capped at **USD 1 million per financial year** requiring `PAN`, `Form A2`, `Form 15CA`, and a CA's `Form 15CB`.",
      "**FCNR(B) Deposit:** Hold your savings in **USD, GBP, EUR, CAD, or AUD** (1–5 year fixed deposit) in India—tax-free interest in India, freely repatriable, and **zero INR depreciation risk**.",
      "**Sending to your own NRE account vs. parents' resident account:** Check provider compatibility first—not every low-cost remittance app credits NRE accounts cleanly without extra KYC.",
    ],
    sections: [
      {
        id: "accounts",
        heading: "NRE vs. NRO vs. FCNR(B) vs. Resident Account—side by side",
        lead: "One simple rule: **never accidentally deposit foreign savings you might need abroad again into an NRO account.**",
        blocks: [
          {
            type: "table",
            caption: "RBI FEMA rules comparing NRI and resident Indian bank accounts (checked December 2026).",
            head: ["Feature", "**NRE Account**", "**NRO Account**", "**FCNR(B) Deposit**", "**Resident Relative's Account**"],
            rows: [
              ["**Currency held**", "Indian Rupees (`INR`)", "Indian Rupees (`INR`)", "Foreign currency (`USD`, `GBP`, `EUR`, `CAD`, `AUD`, `JPY`)", "Indian Rupees (`INR`)"],
              ["**What money goes in**", "**Foreign earnings** remitted from abroad", "**India-earned income** (rent, dividends, pension, sale proceeds) + foreign credits", "**Foreign earnings** (1–5 yr fixed deposit)", "Personal gifts / family support to resident Indian relatives"],
              ["**Tax on interest in India**", "**100% Tax-Free** in India *(check tax in your country of residence!)*", "**Taxable (~30% TDS** + surcharge/cess; DTAA relief possible)", "**100% Tax-Free** in India", "Taxable in the **relative's** Indian income tax slab"],
              ["**Can you send it back abroad? (Repatriation)**", "**100% Freely Repatriable** (principal + interest, no cap)", "Capped at **USD 1 million per FY** (needs `PAN`, `Form A2`, `15CA` & CA **`15CB`**)", "**100% Freely Repatriable** (no FX conversion loss)", "Only under the relative's own **LRS** ($250k/FY + TCS rules)"],
              ["**Exchange-rate risk**", "Exposed to INR movement", "Exposed to INR movement", "**Zero INR FX risk** (stays in USD/GBP/EUR)", "Exposed to INR movement"],
            ],
          },
          tip("Watch your home-country taxes too!", "While **NRE** and **FCNR(B)** interest is completely tax-free *in India*, countries that tax worldwide income—like the **United States (IRS FBAR / Form 8938)**, **UK**, and **Canada**—still generally require you to report foreign bank accounts above reporting thresholds and declare that interest on your overseas tax return. Ask a cross-border CPA."),
        ],
      },
      {
        id: "when-to-use-which",
        heading: "Real-life scenarios: which Indian account should receive your transfer?",
        lead: "Pick the destination account based on what happens to the money *after* it arrives.",
        blocks: [
          list([
            "**\"I'm parking overseas savings in India, and might move the money back to the US/UK in 3 years.\"** → Send straight to your **`NRE` account** (or **`FCNR(B)`** if you want to stay in USD/GBP). Never route it through an NRO account, or you'll lose automatic free repatriation and pay 30% TDS on interest.",
            "**\"I'm sending ₹75,000/month for my parents' groceries, electricity, and medical care.\"** → Send directly to **your parents' resident savings account** (or your own NRE account if they hold a Power of Attorney / Mandate card). Under Section 56(2)(x), money gifted to specified close relatives (parents, spouse, siblings) is **tax-free in India** for them.",
            "**\"I'm paying an Indian home-loan EMI or local property maintenance on an Indian flat.\"** → Either your **NRE** or **NRO** account works—using local Indian rent inside your **NRO** first avoids unnecessary currency conversions, and topping up shortfalls from abroad into **NRE** keeps future flexibility intact.",
            "**\"I'm moving back to India permanently next year.\"** → Remember that under FEMA, once you become a *Resident Indian* again, you must promptly re-designate NRE/NRO accounts to resident accounts (or an **RFC — Resident Foreign Currency** account to keep foreign currency holdings intact).",
          ]),
          GUIDE_FIGURES.kycDoc(
            "cheque.webp",
            "Sample Indian bank cheque leaf showing IFSC code and account number needed for NRE, NRO, or resident credits",
            "Account details check",
            "Confirm whether the account number is NRE, NRO, or Resident before hitting Send",
            "An NRE and NRO account at the exact same HDFC, ICICI, or SBI branch often share the exact same **11-character `IFSC` code**—only the account number differs. Label them clearly inside your transfer app so you never credit the wrong one by accident.",
          ),
        ],
      },
      {
        id: "provider-compatibility",
        heading: "Provider compatibility: Wise, Remitly, Xoom & bank wires into NRE/NRO",
        lead: "Transfer fees don't change by account type—but *which providers accept NRE/NRO credits* definitely does.",
        blocks: [
          p("Here is a quirk that surprises many NRIs: **sending to an NRE account is not automatically supported by every remittance rail.** To qualify as an NRE credit under FEMA, the Indian receiving bank must verify that the funds genuinely originated in **convertible foreign exchange from abroad**—not from a domestic rupee pool that lost its foreign-origin trail!"),
          list([
            "**Wise:** Explicitly supports bank deposits into **Indian resident, NRE, and NRO accounts** from major sending countries (US, UK, Europe, Australia, Singapore, Canada) at the mid-market rate + transparent fee.",
            "**Remitly & Xoom:** Support direct bank deposits to major Indian banks (HDFC, ICICI, SBI, Axis, Kotak)—*always verify inside checkout* whether your specific bank's NRE account accepts local IMPS/NEFT settlement from that provider or requires a direct wire/remittance tag.",
            "**Indian Bank NRI Remittance Portals (e.g., ICICI Money2India, HDFC QuickRemit, SBI Express Remit):** Purpose-built for NRE/NRO credits with seamless bank-side documentation—just compare their **FX markup** against **Wise** and **Instarem** before transferring, because NRI bank portals occasionally lag mid-market by 0.5% to 1.5%.",
          ]),
          GUIDE_VIDEOS.whyMatch({
            title: "Compare USD / GBP → INR payouts into NRE, NRO, and resident accounts",
            caption: "Railor ranks every provider by net rupees delivered and surfaces payout-rail and receipt notes so you keep clean FEMA documentation.",
            cta: { label: "Compare USD → INR live", href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1" },
          }),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to maximize your NRI transfer to India",
        lead: "NRI transfers are often larger ($3,000–$25,000)—meaning a 1% spread gap easily costs ₹20,000+ per transfer.",
        blocks: [
          {
            type: "steps",
            title: "Your 4-step NRI transfer checklist on Railor",
            items: [
              {
                title: "Enter your real NRI transfer amount on Railor",
                text: "Open [USD → INR](/prices?from=USD&to=INR&amount=5000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1) (or switch to `GBP`, `EUR`, `AED`, `CAD`, `AUD`, `SGD`) and enter your actual sum—such as `$5,000` or `£10,000`.",
                action: { label: "Compare $5,000 USD → INR", href: "/prices?from=USD&to=INR&amount=5000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1" },
              },
              {
                title: "Compare specialist apps against your NRI bank portal",
                text: "Put **Wise**, **Instarem**, **Remitly**, and your Indian NRI bank's live quote side by side. Even a `40 BPS` (`0.40%`) improvement on `$10,000` lands roughly **₹3,500+ extra** in your NRE account.",
              },
              {
                title: "Save your remittance advice for every NRE/NRO credit",
                text: "Download and archive the PDF transfer receipt for every single credit—Indian banks frequently ask for foreign-origin proof years later if you ever convert funds or repatriate from an NRO account.",
              },
              {
                title: "Set a target-rate alert for bulk NRE transfers",
                text: "Waiting for a favorable USD/INR or GBP/INR rate before funding an Indian NRE fixed deposit? Enable **Threshold updates** in Railor so we email you the moment your target rupee level hits.",
              },
            ],
          },
          GUIDE_FIGURES.railorAlerts(
            "Catch better USD/INR and GBP/INR swings for NRE savings transfers",
            "Set a threshold alert on Railor instead of checking rates manually every morning—perfect for NRIs batching quarterly or annual savings transfers.",
          ),
        ],
      },
    ],
    faq: [
      { q: "What is the biggest difference between an NRE and an NRO account?", a: "An **NRE** account holds rupees converted from **foreign earnings**, offers **tax-free interest in India**, and is **100% freely repatriable** abroad. An **NRO** account holds **India-earned income** (rent, pension, dividends), incurs **~30% TDS on interest**, and caps repatriation at **USD 1 million per FY** with Form `15CA`/`15CB` CA certification." },
      { q: "Can I transfer money from my NRE account to an NRO account—and back again?", a: "You can move money **from NRE → NRO** freely, **but moving money back from NRO → NRE** is treated as repatriation: it counts toward your **USD 1 million/FY** NRO cap and requires tax clearance (`Form 15CA` and CA certificate `Form 15CB`). Keep foreign savings inside NRE unless you need them in NRO." },
      { q: "Can I send USD directly from the US to my own NRE account using Wise or Remitly?", a: "Yes—**Wise** explicitly supports NRE and NRO bank accounts in India, and several major NRI remittance platforms do as well. Always verify inside the provider's checkout that NRE accounts are supported for your chosen bank and keep the remittance receipt." },
      { q: "Is sending money to my parents' resident Indian account cheaper than sending to my NRE account?", a: "No—the **transfer fee and exchange rate are identical** on the same provider. Choose based on *ownership, repatriation needs, and tax rules*, not transfer fees." },
      { q: "What happens if an NRI keeps using an old resident Indian savings account?", a: "Under FEMA, once your residential status becomes NRI, you are legally required to **convert your existing resident savings account into an NRO account** (or close it) and open a fresh NRE account for foreign remittances. Continuing to operate a resident savings account as an NRI violates FEMA regulations." },
    ],
    sources: [
      SOURCES.rbiNriFaq,
      SOURCES.wisePricingUs,
      SOURCES.remitlyIndia,
      SOURCES.hdfcRemit,
      SOURCES.iciciM2w,
    ],
  },
};
