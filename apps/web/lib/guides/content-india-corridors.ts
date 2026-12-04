import type { Block, GuideContent, Section } from "./content";
import { GUIDE_FIGURES, GUIDE_VIDEOS, SOURCES } from "./media";

const p = (text: string): Block => ({ type: "p", text });
const list = (items: string[], ordered = false): Block => ({ type: "list", items, ordered });
const tip = (title: string, text: string): Block => ({ type: "callout", tone: "tip", title, text });
const warn = (title: string, text: string): Block => ({ type: "callout", tone: "warning", title, text });
const note = (title: string, text: string): Block => ({ type: "callout", tone: "note", title, text });

/** Shared FY 2026–27 India LRS & Union Budget 2026 TCS summary table (effective April 1, 2026). */
export const INDIA_TCS_TABLE: Block = {
  type: "table",
  caption: "India LRS Tax Collected at Source (TCS) under Section 206C(1G), effective April 1, 2026 (FY 2026–27). Verify latest notifications on incometax.gov.in.",
  head: ["Remittance purpose under LRS", "Annual threshold (per PAN)", "TCS rate above threshold", "Creditable in ITR?"],
  rows: [
    ["**Education via Section 80E bank loan** *(specified financial institution)*", "No threshold needed", "**0% (Nil)**", "N/A (no tax collected)"],
    ["**Education (self-funded)** or **Medical treatment**", "Up to **₹10 lakh** per FY", "**2%** *(reduced from 5% in Union Budget 2026)*", "Yes — Form 26AS / AIS"],
    ["**Overseas tour program packages**", "**No exemption** (from ₹1)", "**2% flat**", "Yes — Form 26AS / AIS"],
    ["**Other LRS purposes** *(family maintenance, gifts, overseas stocks/property)*", "Up to **₹10 lakh** per FY", "**20%** on amount above ₹10 lakh", "Yes — Form 26AS / AIS"],
  ],
};

/** Shared Indian outward bank & forex channel comparison table (checked December 2026). */
export const INDIA_OUTWARD_CHANNELS_TABLE: Block = {
  type: "table",
  caption: "How major Indian outward remittance channels price LRS transfers (published schedules checked December 2026; exact quotes vary live).",
  head: ["Channel / provider", "Published transfer fee (+ 18% GST)", "Typical FX markup vs mid-market", "Watch out for"],
  rows: [
    ["**HDFC Bank** *(RemitNow)*", "₹500 up to $500; **₹1,000** above $500 (+ forex GST slab)", "~**2.5% to 3.5%** on standard retail `TT Selling Rate`", "Intermediary SWIFT fees unless full-value/OUR is chosen; branch can negotiate above ₹10L–₹20L"],
    ["**ICICI Bank** *(Money2World)*", "**₹1,000** flat guaranteed full-value (US/UK/EUR/AUD/CAD); ₹750 other online", "~**2.5% to 3.5%** on standard retail card rate", "Branch transfers cost up to ₹1,500; guaranteed full-value avoids SWIFT deductions"],
    ["**State Bank of India (SBI)**", "Online retail: ~USD 10 / EUR 10 / GBP 8 / AED 25; branch: 0.125% + ₹500 SWIFT", "~**2.5% to 3.25%** above interbank", "Lowest fixed commission at branch, but retail FX markup still dominates on large sums"],
    ["**RBI-Authorised Forex Dealers & Fintechs** *(e.g. BookMyForex, Instarem, AD-II partners)*", "Often ₹0 to ₹1,000 flat + GST depending on corridor & partner bank", "Typically tighter (**~0.5% to 1.5%**) via partner AD-I tie-ups", "Check live RBI authorisation & exact AD-I partner bank before funding; some global apps pause India outward"],
    ["**Education Portals** *(Flywire / Convera)*", "Often ₹0 upfront fee; domestic NEFT/RTGS payment in INR", "~**1.5% to 2.5%** baked into INR quote", "Instant student-ID reconciliation at partner universities, but compare INR total vs bank/forex quote"],
  ],
};

interface CorridorSpec {
  slug: string;
  countryName: string;
  countryShort: string;
  currencyName: string;
  currencyCode: string;
  countryCode: string;
  docFile: string;
  docAlt: string;
  docCaption: string;
  intro: string;
  takeaways: string[];
  detailsHeading: string;
  detailsLead: string;
  details: string[];
  localRailRows: string[][];
  localInsights: string[];
  studyOrUseCaseNote: { title: string; text: string };
  railorQuery: string;
  extraFaq: Array<{ q: string; a: string }>;
}

function buildIndiaCorridorGuide(spec: CorridorSpec): GuideContent {
  return {
    intro: spec.intro,
    takeaways: spec.takeaways,
    sections: [
      {
        id: "who",
        heading: `RBI LRS rules for sending money from India to ${spec.countryName}`,
        lead: "Every legal personal transfer out of India flows through the Liberalised Remittance Scheme—know the ceiling and mandatory documents upfront.",
        blocks: [
          p(`If you are a **resident individual in India** (including a minor with a parent or guardian countersigning), you can legally send up to **USD 250,000 per financial year** (April 1 to March 31)—or the exact equivalent in **${spec.currencyName} (${spec.currencyCode})**—under the Reserve Bank of India's **Liberalised Remittance Scheme (LRS)** for permitted current or capital-account purposes.`),
          p("Two rules trip people up every year. First, **LRS is strictly for individuals**: private limited companies, LLPs, partnership firms, HUFs, and trusts cannot use LRS and must remit through separate FEMA business routes. Second, **the USD 250,000 cap is cumulative across every single Indian bank, forex dealer, international debit/credit card forex spend, and app you use in that financial year**—so keep a simple spreadsheet of your running total."),
          list([
            "**Mandatory `PAN` card:** Required for *every* LRS transfer regardless of amount.",
            "**`Form A2` purpose declaration:** You declare the exact RBI purpose (studies abroad, maintenance of close relatives, gift, medical treatment, or travel) and confirm the funds belong to you.",
            "**Identity & address KYC:** Your Indian bank already holds your KYC; an authorised forex dealer or online remittance platform will verify your PAN, Aadhaar/Passport, and bank account before your first transfer.",
            "**Permitted purposes only:** Education, family maintenance, gifts, medical treatment, travel, and permitted overseas investments are allowed; *lottery tickets, overseas margin/forex trading, and crypto exchanges are strictly prohibited under LRS.*",
          ]),
          GUIDE_FIGURES.kycDoc(
            spec.docFile,
            spec.docAlt,
            `${spec.countryShort} corridor prep`,
            `Keep your PAN & passport ready before initiating an INR → ${spec.currencyCode} transfer`,
            spec.docCaption,
          ),
        ],
      },
      {
        id: "recipient",
        heading: spec.detailsHeading,
        lead: spec.detailsLead,
        blocks: [
          list(spec.details),
          {
            type: "table",
            caption: `Banking details & clearing rails used in ${spec.countryName} (checked December 2026).`,
            head: ["Detail / rail", "Format", "When you need it"],
            rows: spec.localRailRows,
          },
          ...spec.localInsights.map(p),
          tip(spec.studyOrUseCaseNote.title, spec.studyOrUseCaseNote.text),
        ],
      },
      {
        id: "channels",
        heading: `Indian banks vs. authorised forex dealers for INR → ${spec.currencyCode}`,
        lead: "Your home bank feels convenient, but standard retail TT selling rates routinely hide 2.5% to 3.5% inside the exchange rate.",
        blocks: [
          p(`When you send **INR to ${spec.currencyCode}** from India, you have three regulated routes: your **Indian AD Category-I bank** (HDFC RemitNow, ICICI Money2World, SBI Foreign Remittance, Axis, Kotak), an **RBI-authorised forex dealer / fintech** partnered with an AD-I bank, or—for university tuition—a **specialized student portal** like Flywire or Convera. Here is how their published fee models compare:`),
          INDIA_OUTWARD_CHANNELS_TABLE,
          p("Look closely at the third column: even when a bank lowers its wire fee to ₹750 or ₹1,000, a **3% exchange-rate markup on ₹10 lakh silently costs ₹30,000**—thirty times the headline wire fee. On any transfer above ₹1 lakh, the *exchange rate* (and whether `SWIFT OUR` full-value delivery is included) determines who actually delivers the most " + `${spec.currencyName}.`),
          GUIDE_VIDEOS.whyCost({
            title: `See how FX markup + SWIFT charges move your INR → ${spec.currencyCode} payout`,
            caption: `Railor strips away marketing claims and shows the exact ${spec.currencyCode} that lands in ${spec.countryName} after wire fees, GST, and FX spread.`,
            cta: { label: `Compare INR → ${spec.currencyCode} live`, href: spec.railorQuery },
          }),
        ],
      },
      {
        id: "tcs",
        heading: "Tax Collected at Source (TCS) under Union Budget 2026 rules",
        lead: "Know whether 0%, 2%, or 20% TCS applies to your transfer so your cash flow isn't caught short on fee deadline day.",
        blocks: [
          p("Under Section 206C(1G) of the Income-tax Act—updated in **Union Budget 2026 effective April 1, 2026 (FY 2026–27)**—your Indian bank or authorised dealer must collect **TCS** once your cumulative LRS remittances cross **₹10 lakh per PAN per financial year** (except overseas tour packages, which carry a flat 2% rate with no threshold)."),
          INDIA_TCS_TABLE,
          note("TCS is advance tax—NOT a lost fee", "Every rupee collected as TCS is deposited by your bank against your `PAN` and appears in **Form 26AS** and your **Annual Information Statement (AIS)**. When you file your Income Tax Return (ITR), you either offset it against your income tax due or claim it back as a refund. *Tip:* Because the ₹10 lakh exemption is **per PAN**, parents sending ₹16 lakh for a child's living expenses can split ₹8 lakh each from their separate PANs and bank accounts to stay below the threshold cleanly."),
          p("Want every edge case—including GST on currency conversion slabs and family pooling rules? Read our deep dive on [LRS limit and TCS on foreign remittances](/guides/lrs-limit-and-tcs-explained)."),
        ],
      },
      {
        id: "use-railor",
        heading: `How to use Railor to send INR → ${spec.currencyCode} cleanly`,
        lead: `Follow these five steps to compare live ${spec.currencyCode} payouts, verify KYC documents, and avoid hidden bank wire deductions.`,
        blocks: [
          GUIDE_VIDEOS.stepCompare({
            title: `Comparing live INR → ${spec.currencyCode} options on Railor`,
            caption: `Rank regulated providers strictly by net ${spec.currencyName} arriving—with source badges and realistic arrival windows.`,
            cta: { label: `Compare INR → ${spec.currencyCode} now`, href: spec.railorQuery },
          }),
          {
            type: "steps",
            title: `Your 5-step Railor workflow for India → ${spec.countryName}`,
            items: [
              {
                title: `Open Railor pre-set for INR → ${spec.currencyCode}`,
                text: `Type the exact rupee amount you want to convert (or check how many rupees are needed to land an exact ${spec.currencyCode} tuition or rent figure).`,
                action: { label: `Compare INR → ${spec.currencyCode} live`, href: spec.railorQuery },
              },
              {
                title: "Verify your purpose and remaining LRS & ₹10L TCS headroom",
                text: "Check how much you have already remitted under your `PAN` since April 1 so you budget any applicable 2% or 20% TCS alongside the transfer amount.",
              },
              {
                title: `Compare net ${spec.currencyCode} received—not headline wire fees`,
                text: `Sort by **Cheapest** in Railor and inspect the **BPS / % below mid-market** badge next to each provider. Watch whether the quote includes full-value delivery or uses SWIFT \`SHA\` (where correspondent banks may shave $15–$30 off).`,
              },
              {
                title: "Check the KYC & Delivery tabs before creating an account",
                text: `Inspect exact required documents (\`PAN\`, \`Aadhaar\` / Passport, \`Form A2\`, admission letter for education) and verified approval timelines before funding via NEFT/RTGS.`,
              },
              {
                title: "Save your corridor & archive your receipt + TCS certificate",
                text: `Sending recurring monthly living expenses to ${spec.countryName}? Turn on Railor's **weekly or threshold rate alerts**, and keep every transfer's bank reference and Form 27D TCS certificate for ITR filing.`,
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: `How much money can I send from India to ${spec.countryName} in one year?`, a: "Resident Indian individuals can remit up to **USD 250,000** (or equivalent in " + `${spec.currencyCode}) per financial year (April–March) under the RBI's Liberalised Remittance Scheme (LRS), combined across all Indian banks, forex dealers, and apps.` },
      { q: "What is the current TCS rate on sending money from India in FY 2026–27?", a: "Effective **April 1, 2026**, remittances up to **₹10 lakh per PAN per FY** attract **0% TCS** (except overseas tour packages at 2% flat). Above ₹10 lakh: **0%** for Section 80E education loans, **2%** for self-funded education or medical treatment, and **20%** for gifts, family maintenance, or overseas investments. All TCS is creditable or refundable in your ITR." },
      ...spec.extraFaq,
      { q: "Should I pick SWIFT OUR or SHA when wiring money from an Indian bank?", a: "Pick **`OUR` (Guaranteed Full Value)** whenever paying an exact tuition invoice, GIC deposit, or rent—otherwise intermediary banks along the SWIFT chain can deduct $15–$30 from the recipient's amount. Read [SWIFT OUR, SHA and BEN explained](/guides/swift-charges-our-sha-ben-explained)." },
      { q: "Are the prices shown on Railor guaranteed quotes?", a: "Railor shows live public quotes and dated published fee schedules with explicit source labels and timestamps so you can shortlist the highest payout. Always confirm the final locked rate inside the authorised provider's checkout before sending NEFT/RTGS funds." },
    ],
    sources: [
      SOURCES.rbiLrsFaq,
      SOURCES.incomeTaxTcs,
      SOURCES.hdfcRemit,
      SOURCES.iciciM2w,
      SOURCES.sbiForex,
      SOURCES.wisePricingUs,
    ],
  };
}

export const INDIA_CORRIDOR_CONTENT: Record<string, GuideContent> = {
  "send-money-from-india-to-usa": buildIndiaCorridorGuide({
    slug: "send-money-from-india-to-usa",
    countryName: "the United States",
    countryShort: "India → USA",
    currencyName: "US dollars",
    currencyCode: "USD",
    countryCode: "US",
    docFile: "pan.webp",
    docAlt: "Sample Indian PAN card required for every RBI LRS remittance to the United States",
    docCaption: "Your **PAN card** is mandatory on every single LRS transfer from India to the USA—even for a $200 family gift—because your bank reports all LRS transfers and TCS credits against your PAN.",
    intro:
      "Sending money from **India to the United States**—whether for a university semester in Boston, family support in California, or investing in US equities—is completely routine once you understand two parallel systems: **India's RBI LRS & TCS rules** on the sending side, and **US ABA routing + SWIFT wire codes** on the receiving side. Here is the exact playbook to avoid losing **3% in bank FX markups** or tripping over a wrong routing number.",
    takeaways: [
      "Resident Indians can send up to **USD 250,000 per financial year** under **LRS** with a mandatory **`PAN`** and **`Form A2`** purpose declaration.",
      "Effective **April 1, 2026**, TCS above ₹10 lakh/PAN is **0%** for Section 80E education loans, **2%** for self-funded education/medical, and **20%** for gifts, maintenance, or US investments.",
      "US accounts do **not** have an IBAN—ask for the recipient's **9-digit `ABA routing number`** (verify *wire* vs *ACH* routing!), **account number**, **account type (Checking/Savings)**, and **`SWIFT/BIC`**.",
      "Indian banks like HDFC, ICICI, and SBI charge ₹500–₹1,500 upfront *plus* a typical **2.5%–3.5% FX markup**—always compare net USD delivered on Railor first.",
    ],
    detailsHeading: "What to ask the person (or university) in the USA for",
    detailsLead: "The US banking system uses two different routing numbers at many big banks—confirming this one detail avoids a 10-day wire bounce.",
    details: [
      "**Full legal name** exactly as registered on the US bank account (plus the recipient's **US street address**, which US banks require for AML screening).",
      "**Account number** and **account type** (*Checking* or *Savings*).",
      "**9-digit `ABA Routing Number`:** *Crucial US quirk:* major banks like Bank of America, Chase, and Wells Fargo often publish one routing number for domestic ACH and a **separate routing number for incoming wires**. Ask which one matches your transfer method.",
      "**8- or 11-character `SWIFT/BIC` code** (for example, `CHASUS33` or `BOFAUS3N`) when sending an international wire from an Indian bank.",
      "**University student ID / invoice reference** if paying US tuition directly so the bursar credits the right account.",
    ],
    localRailRows: [
      ["`ABA Routing Number`", "9 digits (e.g., `021000021`)", "Every US transfer; verify wire vs ACH routing for big US banks"],
      ["US Account Number", "Typically 8–17 digits + Checking/Savings", "Always required"],
      ["`SWIFT/BIC`", "8 or 11 chars (e.g., `CHASUS33`)", "Required for SWIFT wires from Indian banks (HDFC/ICICI/SBI)"],
      ["`IBAN`", "**Not used in the US**", "Never ask a US recipient for an IBAN—they don't have one"],
    ],
    localInsights: [
      "Because **USD is the world's primary clearing currency**, almost every SWIFT wire from India to a smaller US credit union or regional bank passes through a large US correspondent bank (like JPMorgan Chase, Citibank, or BNY Mellon) in New York. On a standard `SHA` wire, that intermediary bank can quietly deduct **$15 to $30** before the dollars reach the recipient.",
      "If you are paying a **US university invoice or apartment security deposit** where every penny must match, explicitly select **`OUR` / Guaranteed Full Value** (such as ICICI Money2World's ₹1,000 full-value corridor) or use a specialist provider that locks the exact delivered USD upfront.",
    ],
    studyOrUseCaseNote: {
      title: "Funding a US student's checking account vs. paying the bursar",
      text: "Paying the university directly requires the official fee invoice and `Form A2` marked *Studies Abroad*. Once your child opens a US checking account (Chase College, Bank of America Advantage, or Discover), sending monthly living support to their own US account under *Education / Maintenance* is often faster and lets them pay rent domestically via Zelle or ACH.",
    },
    railorQuery: "/prices?from=INR&to=USD&amount=100000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1",
    extraFaq: [
      { q: "What details do I need to wire money from India to a US bank account?", a: "The recipient's exact legal name, US street address, bank account number, account type (Checking or Savings), **9-digit `ABA routing number`** (confirm wire routing vs ACH routing), and the bank's **`SWIFT/BIC`** code." },
      { q: "Can I send money from India to a friend in the US as a gift?", a: "Yes—*Gifts* is a permitted LRS purpose under RBI rules. Remember that gifts fall under the **general LRS TCS slab** (0% up to ₹10 lakh per PAN per FY; **20% TCS** on the excess above ₹10 lakh, refundable/adjustable in your ITR)." },
      { q: "How long does an India to USA transfer take?", a: "Online bank wires (HDFC RemitNow, ICICI Money2World, SBI) and authorised forex dealers typically settle in **1 to 3 US business days** once KYC and NEFT/RTGS funding clear, excluding US and Indian bank holidays." },
    ],
  }),

  "send-money-from-india-to-uk": buildIndiaCorridorGuide({
    slug: "send-money-from-india-to-uk",
    countryName: "the United Kingdom",
    countryShort: "India → UK",
    currencyName: "British pounds",
    currencyCode: "GBP",
    countryCode: "GB",
    docFile: "uk-passport.webp",
    docAlt: "UK corridor identity verification reference alongside Indian PAN and Form A2 documents",
    docCaption: "Senders in India verify with **PAN + Aadhaar/Passport + Form A2**, while UK universities or student recipients provide their CAS/offer letter and UK bank account details.",
    intro:
      "The **India to UK** corridor powers everything from Master's tuition in London and Manchester to supporting family in Birmingham and paying UK visa or accommodation deposits. Once your recipient has a UK bank account—with its **6-digit `Sort Code`** and **8-digit account number**—moving rupees into pounds is fast and predictable, provided you compare the **INR → GBP exchange rate** before letting your Indian bank apply a 3% retail spread.",
    takeaways: [
      "UK accounts use a **6-digit `Sort Code` (`XX-XX-XX`)** and **8-digit account number** locally—plus a **22-character `GB` IBAN** and **`SWIFT/BIC`** for bank wires from India.",
      "Under **LRS**, resident Indians can remit up to **USD 250,000 equivalent in GBP per FY**; self-funded UK tuition/living above ₹10 lakh attracts **2% TCS** (0% if backed by a Section 80E education loan).",
      "Specialist services that tap into the UK's **Faster Payments** network often credit GBP far faster than legacy SWIFT wires—and avoid $15–$30 intermediary deductions.",
      "Always compare **HDFC, ICICI Money2World, SBI, Flywire/Convera, and RBI-authorised forex dealers** by net GBP arriving before paying.",
    ],
    detailsHeading: "What to ask the person (or UK university) for",
    detailsLead: "UK banking details are among the cleanest in the world—every domestic account fits inside a neat 6 + 8 digit format.",
    details: [
      "**Full legal name** matching the UK bank account (note: UK banks use *Confirmation of Payee* name-matching on domestic rails, so exact spelling matters).",
      "**6-digit `Sort Code`** formatted as three pairs (e.g., `04-00-04` for Monzo or `20-00-00` for Barclays) and **8-digit Account Number**.",
      "**22-character UK `IBAN`** (starts with `GB`, embedding both the sort code and account number) plus the **8- or 11-character `SWIFT/BIC`** for SWIFT wires from Indian banks.",
      "**University Student ID / CAS reference** if paying tuition to a UK university directly.",
    ],
    localRailRows: [
      ["UK `Sort Code`", "6 digits (`XX-XX-XX`)", "Domestic Faster Payments & specialist payouts"],
      ["UK Account Number", "8 digits", "Every UK bank payout"],
      ["UK `IBAN`", "22 chars starting with `GB`", "SWIFT wires from Indian banks (HDFC / ICICI / SBI)"],
      ["`SWIFT/BIC`", "8 or 11 chars (e.g., `BARCGB22`)", "International bank wires into the UK"],
    ],
    localInsights: [
      "Many Indian students arriving in the UK open digital bank accounts like **Monzo**, **Starling**, **Revolut**, or traditional high-street student accounts (**Barclays**, **HSBC**, **Lloyds**, **NatWest**). Check whether the recipient's UK bank charges an *incoming international SWIFT fee* (several high-street UK banks charge £0–£7 on incoming wires, while some digital accounts prefer local Faster Payments settlement).",
      "When paying UK university tuition, universities routinely push students toward **Flywire** or **Convera** inside their fee portal. That convenience automatically matches your student ID—*but* always compare Flywire's INR total against your Indian bank's guaranteed full-value wire (`SWIFT OUR`) and authorised forex dealers; on a £18,000 tuition bill, a 1.5% spread difference is over **₹30,000**.",
    ],
    studyOrUseCaseNote: {
      title: "UK Student Visa maintenance funds vs. tuition wire timing",
      text: "If you are funding UK tuition before your CAS or enrolment deadline, initiate the LRS transfer **at least 5 working days early**—Indian public holidays and UK bank holidays rarely overlap, and first-time LRS `Form A2` verification can add 24–48 hours.",
    },
    railorQuery: "/prices?from=INR&to=GBP&amount=100000&destinationCountry=GB&direction=send&profile=personal&country=IN&purpose=personal&market=1",
    extraFaq: [
      { q: "What bank details do I need to send money from India to a UK account?", a: "The recipient's full legal name, **6-digit `Sort Code`**, and **8-digit account number**—plus their **22-character `GB` IBAN** and **`SWIFT/BIC`** code when wiring from an Indian bank." },
      { q: "Can I send GBP to a Monzo, Starling, or Revolut UK account from India?", a: "Yes, provided you use the exact UK `IBAN` and `SWIFT/BIC` listed inside their app (or a specialist provider paying via UK Faster Payments). Confirm inside the recipient's app whether SWIFT inbound is active on their plan." },
      { q: "Is Flywire cheaper than HDFC or ICICI for UK university fees?", a: "Not automatically. Flywire and Convera typically carry a **1.5%–2.5% FX markup** (with zero upfront fee), whereas Indian banks charge ₹750–₹1,000 plus ~2.5%–3.5% markup unless negotiated, and authorised forex dealers can sit closer to 0.5%–1.5%. Always compare the **exact INR debited** for the exact GBP invoice." },
    ],
  }),

  "send-money-from-india-to-canada": buildIndiaCorridorGuide({
    slug: "send-money-from-india-to-canada",
    countryName: "Canada",
    countryShort: "India → Canada",
    currencyName: "Canadian dollars",
    currencyCode: "CAD",
    countryCode: "CA",
    docFile: "ca-passport.webp",
    docAlt: "Canadian corridor document preparation reference for student GIC and family transfers",
    docCaption: "Funding a Canadian **CAD 20,635 GIC** or university tuition? Keep the student's passport, college offer letter, and the Canadian partner bank's GIC funding instructions ready alongside your Indian `PAN`.",
    intro:
      "Whether you are funding a **CAD 20,635 student GIC**, paying Canadian college tuition, or supporting family in Toronto or Vancouver, sending money from **India to Canada** has two unique quirks: Canadian banks do **not** use IBANs (they combine a **3-digit Institution Number** + **5-digit Transit Number**), and GIC transfers require an *exact* dollar credit down to the cent—meaning `SWIFT SHA` intermediary deductions can stall your visa file.",
    takeaways: [
      "Canada does **not** use IBANs—ask for the **3-digit `Institution Number`**, **5-digit `Transit Number`**, **account number**, and **`SWIFT/BIC`** (for bank wires).",
      "For a **Canadian student GIC** (CAD 20,635+ with CIBC, Scotiabank, ICICI Bank Canada, or Simplii), *always* ensure **full-value delivery (`SWIFT OUR`)** so correspondent banks don't shave CAD 20–30 off the mandatory GIC balance.",
      "Do **not** expect Canadian `Interac e-Transfer` to work directly from an Indian bank—Interac is strictly domestic inside Canada.",
      "Self-funded education transfers above ₹10 lakh attract **2% TCS** (effective April 1, 2026), while **Section 80E education loans attract 0% TCS**.",
    ],
    detailsHeading: "What to ask the person (or Canadian bank/college) for",
    detailsLead: "Canadian cheques and banking apps print the 3-digit institution and 5-digit transit codes right at the bottom—copy all three pieces cleanly.",
    details: [
      "**Full legal name** and Canadian residential address exactly as on the recipient's bank profile (or the student's **GIC Reference / Account Number** for a GIC deposit).",
      "**3-digit `Institution Number`** identifying the Canadian bank (for example: `001` BMO, `002` Scotiabank, `003` RBC, `004` TD, `010` CIBC).",
      "**5-digit `Transit Number`** identifying the exact local branch.",
      "**Account number** (typically 7 to 12 digits) and the bank's **`SWIFT/BIC` code** (e.g., `ROYCCAT2` for RBC or `CIBCCATT` for CIBC) plus full branch address for SWIFT wires.",
    ],
    localRailRows: [
      ["`Institution Number`", "3 digits (e.g., `003` RBC, `010` CIBC)", "Identifies the Canadian bank"],
      ["`Transit Number`", "5 digits (branch code)", "Identifies the exact branch for Canadian EFT / wires"],
      ["Account Number", "7–12 digits", "Combined with Institution + Transit for every deposit"],
      ["`SWIFT/BIC`", "8 or 11 chars (e.g., `TDOMCATTTOR`)", "Required for international wires from India; **Canada has no IBAN**"],
    ],
    localInsights: [
      "A common headache on **India → Canada** wires is the Canadian receiving bank's **incoming wire fee**: Big Five Canadian banks routinely charge **CAD 15 to CAD 20** to receive an international wire, *plus* any intermediary deduction in transit. For a strict **CAD 20,635 GIC deposit**, check your GIC partner bank's exact funding letter—some (like ICICI Bank Canada or CIBC's dedicated student GIC portal) explicitly state whether a processing fee must be added on top of CAD 20,635.",
      "Compare your **Indian bank wire** against **RBI-authorised forex platforms** and **Flywire / Convera** before paying a large CAD 20,635 GIC or CAD 25,000 tuition bill. A 1.5% difference in the INR → CAD rate equals roughly **₹20,000 to ₹25,000** saved in one click.",
    ],
    studyOrUseCaseNote: {
      title: "GIC funding tip: keep the sender name aligned with GIC rules",
      text: "Many Canadian GIC programs require the GIC wire to come **from the student's own Indian bank account** (or a joint account with parents, or a direct sanctioned education loan account). Double-check your CIBC / Scotiabank / SBI Canada GIC funding letter *before* initiating the transfer so the GIC isn't rejected and bounced back.",
    },
    railorQuery: "/prices?from=INR&to=CAD&amount=100000&destinationCountry=CA&direction=send&profile=personal&country=IN&purpose=personal&market=1",
    extraFaq: [
      { q: "What numbers do I need to send money from India to Canada?", a: "The recipient's full legal name, **3-digit Institution Number**, **5-digit Transit Number**, **account number**, and (for SWIFT wires) the bank's **`SWIFT/BIC`** code and branch address. Canada does not use IBAN." },
      { q: "How should I send my CAD 20,635 GIC from India to save the most?", a: "First verify whose Indian bank account your Canadian GIC bank accepts (student's own account vs parents' account). Then compare the **exact all-in INR total** (including wire fee, GST, and `SWIFT OUR` full-value guarantee) across your Indian bank, authorised forex dealers, and the GIC portal—avoiding unverified FX markups." },
      { q: "Can I send money from India straight to someone's Interac e-Transfer email?", a: "No. `Interac e-Transfer` works strictly between domestic Canadian bank accounts. Transfers from India must settle via bank deposit (EFT/wire) through an RBI-authorised bank or remittance provider." },
    ],
  }),

  "send-money-from-india-to-australia": buildIndiaCorridorGuide({
    slug: "send-money-from-india-to-australia",
    countryName: "Australia",
    countryShort: "India → Australia",
    currencyName: "Australian dollars",
    currencyCode: "AUD",
    countryCode: "AU",
    docFile: "au-passport.webp",
    docAlt: "Australian corridor document verification reference alongside Indian PAN and LRS forms",
    docCaption: "Sending AUD for Australian university tuition (CoE), OSHC health cover, or family living costs? Have your `PAN`, `Form A2`, and university fee invoice ready before locking an exchange rate.",
    intro:
      "From paying **Confirmation of Enrolment (CoE)** tuition deposits in Melbourne and Sydney to sending living support to family in Brisbane, **India to Australia** transfers hinge on one local code—the **6-digit `BSB` number**—and watching the **INR → AUD spread** carefully. Because AUD moves sharply with commodity cycles and Reserve Bank of Australia rate decisions, checking live payouts before clicking send can easily save ₹15,000+ on a single semester's fees.",
    takeaways: [
      "Australian bank accounts do **not** use IBANs—ask for the **6-digit `BSB` (`XXX-XXX`)**, **account number**, and **`SWIFT/BIC`** (for SWIFT wires).",
      "Australia's instant **`PayID` / `Osko`** aliases only work *inside* Australia—transfers from India credit the underlying BSB + account number.",
      "Under LRS (USD 250,000/FY), self-funded Australian tuition/living above ₹10 lakh incurs **2% TCS** (effective April 1, 2026), while **Section 80E education loans carry 0% TCS**.",
      "Check whether the Australian receiving bank (CommBank, ANZ, Westpac, NAB) charges an incoming SWIFT fee—choose **`SWIFT OUR`** for exact tuition or OSHC invoices.",
    ],
    detailsHeading: "What to ask the person (or Australian university) for",
    detailsLead: "Australia's `BSB` (Bank-State-Branch) code pinpoints both the bank and branch in six crisp digits.",
    details: [
      "**Full legal name** exactly as listed on the Australian bank account (plus recipient residential address if requested by your bank).",
      "**6-digit `BSB` number** formatted `XXX-XXX` (for instance, `062-000` for CommBank Sydney or `013-006` for ANZ Melbourne).",
      "**Account number** (typically 6 to 9 digits) and the bank's **8- or 11-character `SWIFT/BIC` code** (e.g., `CTBAAU2S` for CommBank, `ANZBAU3M` for ANZ, `WPACAU2S` for Westpac, `NATAAU3303M` for NAB).",
      "**Student ID & CoE / Offer invoice number** when paying an Australian university or Overseas Student Health Cover (OSHC) provider.",
    ],
    localRailRows: [
      ["`BSB` (Bank-State-Branch)", "6 digits (`XXX-XXX`)", "Every Australian bank deposit (domestic & specialist)"],
      ["Australian Account Number", "6–9 digits", "Paired with BSB for all credits"],
      ["`SWIFT/BIC`", "8 or 11 chars (e.g., `CTBAAU2S`)", "Required for SWIFT wires from Indian banks; **Australia has no IBAN**"],
      ["`PayID` / `Osko`", "Phone or email alias", "**Domestic Australia only** — ask for BSB + account number instead"],
    ],
    localInsights: [
      "Major Australian banks (CommBank, ANZ, Westpac, NAB) typically levy an **AUD 10 to AUD 15 incoming international wire fee** when funds arrive via traditional SWIFT `SHA`. That deduction comes straight out of the student's or university's credit unless you pay via a guaranteed full-value (`OUR`) option or a specialist settling via Australia's local Direct Entry/NPP rails.",
      "Because **Australian universities** frequently give students a choice between **Flywire / Convera** and a **direct SWIFT wire** on the offer letter, always put the exact AUD invoice amount into Railor and compare the all-in rupee debit across all options before committing.",
    ],
    studyOrUseCaseNote: {
      title: "Australian CoE tuition & OSHC payments: keep the bank receipt",
      text: "Your Australian university will not issue your **Confirmation of Enrolment (CoE)** for the Subclass 500 student visa until funds reconcile. Upload the **SWIFT MT103 / TT copy** (showing the exact student reference) to your university admissions portal the same day your Indian bank releases the wire.",
    },
    railorQuery: "/prices?from=INR&to=AUD&amount=100000&destinationCountry=AU&direction=send&profile=personal&country=IN&purpose=personal&market=1",
    extraFaq: [
      { q: "What bank details do I need to send money from India to Australia?", a: "The recipient's exact account name, **6-digit `BSB` code**, and **account number**—plus the bank's **`SWIFT/BIC`** code when wiring from an Indian bank. Australia does not use IBAN." },
      { q: "Can I send money from India directly to an Australian PayID?", a: "No. `PayID` is strictly for domestic Australian NPP/Osko transfers. Ask the recipient to open their CommBank, ANZ, NAB, or Westpac app and copy their 6-digit `BSB` and account number instead." },
      { q: "How long does an India to Australia bank transfer take?", a: "Usually **1 to 3 business days** once your Indian bank verifies `Form A2` and releases the transfer, accounting for the India–Australia time-zone difference and bank holidays." },
    ],
  }),

  "send-money-from-india-to-uae": buildIndiaCorridorGuide({
    slug: "send-money-from-india-to-uae",
    countryName: "the United Arab Emirates",
    countryShort: "India → UAE",
    currencyName: "UAE dirhams",
    currencyCode: "AED",
    countryCode: "AE",
    docFile: "emirates-id.webp",
    docAlt: "UAE recipient identification reference alongside Indian LRS sender documents",
    docCaption: "Senders in India need `PAN` + `Form A2`, while UAE recipients use their **23-character `AE` IBAN** (and **Emirates ID** if picking up funds or verifying a local UAE wallet/exchange account).",
    intro:
      "Most remittance guides talk about sending dirhams *from* Dubai to India—but thousands of Indian families also send money **from India to the UAE** for family maintenance, university study in Dubai or Abu Dhabi, property instalments, or travel support. Because the **UAE dirham (`AED`) is formally pegged to the US dollar** (at `3.6725 AED = 1 USD`), your INR → AED exchange rate moves almost in lockstep with USD/INR—and UAE banks enforce strict **23-character `IBAN`** and **Central Bank purpose-of-payment** formatting.",
    takeaways: [
      "Every UAE bank account uses a **23-character `IBAN` starting with `AE`**—used for *both* local UAE transfers and international wires from India.",
      "The **UAE dirham is pegged to the US dollar** (`~3.6725 AED/USD`), so watching USD/INR rate trends tells you directly whether INR → AED is favorable today.",
      "UAE banks require an accurate **Central Bank of the UAE (CBUAE) purpose-of-payment code**—mismatched narration can pause incoming wires in Dubai or Abu Dhabi.",
      "Indian banks like SBI, HDFC, and ICICI charge ~₹500–₹1,000 + **2.5%–3.5% FX markup** on AED outward wires; compare live net AED delivered on Railor first.",
    ],
    detailsHeading: "What to ask the person in the UAE for",
    detailsLead: "UAE banking runs strictly on IBANs—no separate sort codes or routing numbers are needed.",
    details: [
      "**Full legal name** matching the UAE bank account (e.g., Emirates NBD, FAB, ADCB, Mashreq, Dubai Islamic Bank, or Wio).",
      "**23-character UAE `IBAN`** starting with `AE` followed by 2 check digits, 3 bank digits, and 16 account digits (`AEkk BBB CCCCCCCCCCCCCCCC`).",
      "**8- or 11-character `SWIFT/BIC` code** (e.g., `EBILAEAD` for Emirates NBD or `NBADAEAA` for FAB) for SWIFT wires from India.",
      "**Recipient address, mobile number, and exact transfer purpose** (required for both India's `Form A2` and UAE Central Bank incoming payment screening).",
    ],
    localRailRows: [
      ["UAE `IBAN`", "23 alphanumeric chars starting with `AE`", "Mandatory for every UAE bank transfer (domestic & international)"],
      ["`SWIFT/BIC`", "8 or 11 chars (e.g., `EBILAEAD`)", "Required for international SWIFT wires into the UAE"],
      ["CBUAE Purpose Code", "Standard UAE payment reason", "Ensures Emirates NBD / FAB / ADCB credit funds without compliance hold"],
    ],
    localInsights: [
      "Because **AED is pegged to USD**, many Indian banks actually convert your INR → USD → AED internally behind the scenes—sometimes sneaking in a **double FX spread** if you don't check the final AED credited against the true mid-market INR/AED rate!",
      "Watch out for the **UAE weekend & banking cut-off**: the UAE banking week runs **Monday through Friday** (aligned with global markets since 2022), while Friday afternoons can experience shorter treasury clearing windows. Initiating your LRS transfer on Monday–Thursday morning IST usually gives the cleanest next-day settlement.",
    ],
    studyOrUseCaseNote: {
      title: "Sending money to the UAE for property or business investment?",
      text: "Resident individuals *can* purchase permitted overseas immovable property under the USD 250,000 LRS limit—remember that capital-account remittances above ₹10 lakh attract **20% TCS** (refundable/adjustable in ITR) and require strict FEMA compliance documentation with your AD-I bank. Never route commercial UAE company invoices through personal LRS.",
    },
    railorQuery: "/prices?from=INR&to=AED&amount=100000&destinationCountry=AE&direction=send&profile=personal&country=IN&purpose=personal&market=1",
    extraFaq: [
      { q: "What bank details do I need to send money from India to Dubai or Abu Dhabi?", a: "The recipient's full legal name matching their account, their **23-character UAE `IBAN` (starting with `AE`)**, and the UAE bank's **`SWIFT/BIC`** code for bank wires." },
      { q: "Why does the INR to AED exchange rate move with the US dollar?", a: "The Central Bank of the UAE maintains a fixed currency peg of **3.6725 AED per 1 USD**. Whenever the Indian rupee strengthens or weakens against the US dollar, INR → AED moves by almost the exact same percentage." },
      { q: "Can I send rupees from India to a UAE exchange house like Al Ansari or LuLu for cash pickup?", a: "Outward remittances from India under LRS must flow through an **RBI-authorised Indian bank or dealer** into permitted channels—most retail online LRS platforms settle directly into a **UAE bank account via IBAN** rather than cash counters in the UAE." },
    ],
  }),

  "send-money-from-india-to-singapore": buildIndiaCorridorGuide({
    slug: "send-money-from-india-to-singapore",
    countryName: "Singapore",
    countryShort: "India → Singapore",
    currencyName: "Singapore dollars",
    currencyCode: "SGD",
    countryCode: "SG",
    docFile: "sg-nric.webp",
    docAlt: "Singapore corridor banking and identification prep reference",
    docCaption: "Senders in India need `PAN` + `Form A2`; recipients in Singapore provide their DBS/OCBC/UOB bank account number, bank/branch code, and `SWIFT/BIC` (or verify PayNow/NRIC locally).",
    intro:
      "Singapore is one of India's closest education, career, and family hubs—and its domestic banking network (**FAST** and **PayNow**) is famously instantaneous. When sending **INR to SGD from India**, however, your transfer still crosses RBI's LRS framework first. Knowing the right Singapore bank codes (DBS, POSB, OCBC, UOB) and comparing net SGD payouts keeps you from handing 2.5%–3.5% away in retail bank conversion spreads.",
    takeaways: [
      "Singapore does **not** use IBANs—ask for the **bank name**, **account number**, **4-digit Bank Code + 3-digit Branch Code** (where requested), and **`SWIFT/BIC`**.",
      "**`PayNow` / `UPI–PayNow` linkage:** Selected Indian banks support the official **RBI–MAS UPI–PayNow** real-time corridor for small personal transfers; for larger tuition or relocation sums, compare bank wires and authorised specialists on Railor.",
      "Under LRS (USD 250,000/FY), self-funded tuition/medical above ₹10 lakh attracts **2% TCS** (effective April 1, 2026), **0% on Section 80E education loans**, and **20% on general gifts/maintenance/investments** above ₹10 lakh.",
      "Watch **POSB vs. DBS account codes**: POSB is part of DBS Bank (`DBSSSGSG`), and its branch code is often embedded in the first 3 digits of the account number—confirm directly in the DBS digibank app.",
    ],
    detailsHeading: "What to ask the person (or Singapore university) for",
    detailsLead: "Singapore accounts are compact and fast to clear—just verify the exact bank code and whether it's a DBS or POSB savings format.",
    details: [
      "**Full legal name** matching the Singapore bank account (DBS, POSB, OCBC, UOB, Standard Chartered SG, or Citibank SG).",
      "**Account number** (typically 9 to 10 digits—confirm with no extra dashes).",
      "**4-digit Bank Code** (e.g., `7171` for DBS/POSB, `7339` for OCBC, `7375` for UOB) and **3-digit Branch Code** if requested by your remittance provider.",
      "**8- or 11-character `SWIFT/BIC` code** (e.g., `DBSSSGSG` for DBS/POSB, `OCBCSGSG` for OCBC, `UOVBSGSG` for UOB) for SWIFT wires from India.",
    ],
    localRailRows: [
      ["Bank & Branch Code", "4-digit Bank Code + 3-digit Branch Code", "Used by FAST & local specialist SGD payouts"],
      ["Singapore Account Number", "9–10 digits", "Always required for bank deposit"],
      ["`SWIFT/BIC`", "8 or 11 chars (e.g., `DBSSSGSG`, `OCBCSGSG`)", "Required for international wires from India; **Singapore has no IBAN**"],
      ["`PayNow` / `UPI–PayNow`", "SG Mobile No., `NRIC/FIN`, or corporate `UEN`", "Instant small-value personal P2P on participating Indian banks"],
    ],
    localInsights: [
      "India and Singapore launched the **UPI–PayNow real-time linkage** (supported by select Indian banks such as SBI, Indian Bank, Indian Overseas Bank, and ICICI/Axis on designated flows), allowing instant small-value personal transfers using a Singapore mobile number. However, UPI–PayNow carries strict daily caps (typically around ₹60,000 / SGD 1,000 equivalent) and bank-set retail FX rates—so for **tuition fees at NUS/NTU/SMU, rental deposits, or larger family transfers**, bank wires and authorised specialists remain essential.",
      "Singapore banks (DBS, OCBC, UOB) commonly levy an **SGD 10 incoming telegraphic transfer commission** on standard SWIFT wires unless paid via local FAST rails or `SWIFT OUR`. Factor that SGD 10 into your comparison when wiring smaller sums.",
    ],
    studyOrUseCaseNote: {
      title: "Sending tuition or hostel deposits to NUS, NTU, or SMU?",
      text: "Check the university's student billing portal: Singapore universities often offer Flywire, Convera, or direct DBS/OCBC telegraphic transfer (`SWIFT OUR`). Compare the exact **INR cost** for the exact SGD invoice across all three—and quote your **Student Matriculation Number** in the SWIFT narration.",
    },
    railorQuery: "/prices?from=INR&to=SGD&amount=100000&destinationCountry=SG&direction=send&profile=personal&country=IN&purpose=personal&market=1",
    extraFaq: [
      { q: "What details do I need to send money from India to a DBS, OCBC, or UOB account?", a: "The recipient's full name, **account number**, **Bank Code** (`7171` DBS/POSB, `7339` OCBC, `7375` UOB), and the bank's **`SWIFT/BIC`** code (`DBSSSGSG`, `OCBCSGSG`, `UOVBSGSG`) for wires. Singapore does not use IBAN." },
      { q: "Can I use UPI to send money directly to PayNow in Singapore?", a: "Yes, through participating Indian banks connected to the official **RBI–MAS UPI–PayNow** corridor—subject to daily caps (typically around ₹60,000 / SGD 1,000 equivalent) and your bank's quoted INR → SGD rate. For larger sums, compare LRS providers on Railor." },
      { q: "How long does an India to Singapore transfer take?", a: "Standard bank wires and authorised online transfers usually arrive in **1 to 2 business days** thanks to tight IST–SGT time-zone alignment (Singapore is only 2.5 hours ahead of India)." },
    ],
  }),

  "send-money-abroad-for-study-from-india": {
    intro:
      "Paying for an overseas degree is often the single largest international transfer an Indian family ever makes—frequently **₹15 lakh to ₹50 lakh a year** across university tuition, Canadian GICs or German blocked accounts, and monthly living expenses. On sums that big, a casual **2% hidden FX markup quietly burns ₹60,000 to ₹1,00,000**, and misunderstanding **Union Budget 2026's TCS rules** can freeze cash you needed for visa proof. Here is the complete, human step-by-step playbook for Indian students and parents.",
    takeaways: [
      "**Effective April 1, 2026 (FY 2026–27):** Education remittances funded via a **Section 80E specified-institution education loan** carry **0% TCS** (no upper cap!). **Self-funded education** carries **0% up to ₹10 lakh** and **2% TCS** *(down from 5%)* on the excess above ₹10 lakh.",
      "Always separate **university tuition wires** (paid straight to the bursar using `SWIFT OUR` / full-value delivery) from **student living expenses** (sent to the student's foreign bank account once opened).",
      "**Flywire & Convera** guarantee effortless student-ID reconciliation at partner universities, *but* typically embed a **1.5%–2.5% INR FX markup**—always compare their INR total against your Indian bank (negotiated rate!) and authorised forex dealers.",
      "Families paying out of personal savings can legally split remittances across **both parents' PANs** (₹10 lakh TCS-free threshold *per PAN*, plus separate USD 250,000 LRS limits).",
    ],
    sections: [
      {
        id: "tcs-2026",
        heading: "Union Budget 2026 TCS rules for Indian students (the #1 cash-flow lever)",
        lead: "One smart funding decision—Section 80E bank loan vs. personal savings—can immediately free up lakhs in upfront cash flow.",
        blocks: [
          p("Every outward education remittance from India runs under the RBI's **Liberalised Remittance Scheme (LRS)**—capped at **USD 250,000 per financial year per resident individual**. Alongside the bank's FX spread and wire fee, your bank checks **Tax Collected at Source (TCS)** under Section 206C(1G)."),
          p("Thanks to the **Union Budget 2026 revision effective April 1, 2026 (FY 2026–27)**, Indian families got welcome relief on self-funded education:"),
          INDIA_TCS_TABLE,
          tip("How families legally avoid unnecessary TCS lock-up", "Two completely legitimate strategies: **(1) Use a Section 80E education loan** from a scheduled bank or notified NBFC—every rupee remitted directly from that loan attracts **0% TCS**. **(2) Use separate family PANs** when self-funding: the ₹10 lakh zero-TCS threshold applies *per individual PAN per financial year*, so a mother sending ₹9.5 lakh and a father sending ₹9.5 lakh from their respective bank accounts triggers **₹0 TCS** on ₹19 lakh total. Always keep clear source-of-funds trails and ask your CA if you have questions."),
          p("Remember: even when 2% TCS *is* collected on self-funded education above ₹10 lakh, **it is NOT a permanent fee**—it shows up in your **Form 26AS / AIS** and is adjusted against your income tax or refunded when you file your ITR."),
        ],
      },
      {
        id: "tuition-vs-living",
        heading: "Tuition vs. GIC / Blocked Account vs. Living Costs",
        lead: "Three different study payments—each with its own paperwork, urgency, and best transfer channel.",
        blocks: [
          {
            type: "table",
            caption: "Matching each overseas study payment to the right channel and SWIFT instruction.",
            head: ["Payment type", "Who receives the funds", "Must-have instruction & tip"],
            rows: [
              ["**University Tuition & Enrolment Deposit**", "Foreign university's official bank account (or Flywire/Convera portal)", "Use **`SWIFT OUR` (Guaranteed Full Value)** and include exact **Student ID** in narration so bursar credits it immediately"],
              ["**Canada GIC (`CAD 20,635+`) / Germany Blocked Account (`Expatrio` / `Coracle`)**", "Designated Canadian bank (CIBC/Scotiabank/ICICI CA) or German blocked-account IBAN", "Confirm whether funds must originate from the **student's own Indian account**, and add any stated GIC/wire buffer fee"],
              ["**Monthly Living Expenses** *(rent, groceries, phone)*", "Student's personal checking account opened after arrival abroad", "Compare specialist forex dealers vs bank online apps every few months; batch quarterly to cut fixed wire fees"],
            ],
          },
          GUIDE_FIGURES.kycDoc(
            "funds.webp",
            "Sample source-of-funds and bank statement document requested for large student education transfers",
            "Education paperwork checklist",
            "Assemble your education LRS folder 7 days before your university deadline",
            "Banks and RBI-authorised forex dealers typically ask for: **(1)** Sender's `PAN` & `Aadhaar`/Passport, **(2)** Student's Passport & Visa/I-20/CAS/CoE, **(3)** University **Offer Letter + official Fee Invoice**, **(4)** Signed **`Form A2`** marked *Studies Abroad (`S0305`)*, and **(5)** Loan sanction letter (if claiming **0% Section 80E TCS**).",
          ),
        ],
      },
      {
        id: "compare-channels",
        heading: "Flywire & Convera vs. Indian Banks (HDFC / ICICI / SBI) vs. Forex Dealers",
        lead: "University portals feel effortless—until you calculate what their INR quote actually costs you.",
        blocks: [
          p("Almost every US, UK, Canadian, and Australian university now embeds **Flywire** or **Convera** inside its student fee portal. They quote you an exact amount in Indian Rupees (`INR`), let you pay via domestic NEFT/RTGS, and automatically match the money to your student ID within 2–3 days. *That convenience is genuinely real*—especially when a deadline is 72 hours away."),
          p("The catch? Flywire and Convera earn their margin inside the exchange rate—routinely **1.5% to 2.5% above mid-market**. On a **$25,000 USD** tuition invoice (~₹23 lakh), a 2% spread costs roughly **₹46,000**. Before clicking Pay inside Flywire:"),
          INDIA_OUTWARD_CHANNELS_TABLE,
          list([
            "**Ask your Indian bank's branch manager for a \"Preferential Treasury Rate\"** on tuition transfers above ₹10 lakh—HDFC, ICICI, SBI, and Axis branches routinely trim their retail 3% markup down to 0.7%–1.2% when asked politely in writing.",
            "**Always check if the university accepts direct SWIFT wire (`OUR`)** alongside Flywire—most still print their direct bank wire coordinates on the fee invoice.",
            "**Keep the `SWIFT MT103` copy** immediately after your bank dispatches the wire and email it to the university's international student finance desk so they can trace it if needed.",
          ]),
          GUIDE_VIDEOS.whyCost({
            title: "Watch how a 1.5% vs. 3% FX markup changes a real tuition transfer",
            caption: "On education transfers of ₹10 lakh–₹30 lakh, the exchange-rate spread is worth tens of thousands of rupees more than the ₹1,000 wire fee.",
            cta: { label: "Compare education corridors live", href: "/prices?from=INR&to=USD&amount=1000000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
          }),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to save lakhs across a 2- to 4-year overseas degree",
        lead: "Turn every semester's tuition and living transfer into a disciplined 3-minute check.",
        blocks: [
          {
            type: "steps",
            title: "Your Railor education-remittance workflow",
            items: [
              {
                title: "Benchmark the exact mid-market INR value of your tuition invoice first",
                text: "Open Railor for your destination (`INR → USD`, `INR → GBP`, `INR → CAD`, `INR → AUD`, or `INR → EUR`) and type the exact INR amount quoted by Flywire or your bank. Compare how far that quote sits from the live mid-market benchmark.",
                action: { label: "Benchmark INR → USD now", href: "/prices?from=INR&to=USD&amount=1000000&destinationCountry=US&direction=send&profile=personal&country=IN&purpose=personal&market=1" },
              },
              {
                title: "Compare regulated banks and authorised forex providers side-by-side",
                text: "Check the top complete quotes on Railor to see realistic wire fees, FX markups, and delivery windows—use the lowest quote as leverage when negotiating a preferential rate with your own Indian bank branch.",
              },
              {
                title: "Check corridor-specific student rules before wiring",
                text: "Heading to the UK, Canada, Australia, or the US? Read our dedicated corridor breakdowns—like [India to Canada (GIC & Transit codes)](/guides/send-money-from-india-to-canada) or [India to UK (Sort Codes & CAS)](/guides/send-money-from-india-to-uk).",
              },
              {
                title: "Turn on threshold email alerts 4–6 weeks before semester fees fall due",
                text: "Don't wait until the night before tuition is due when you're forced to accept any rate. Click **Email me updates** on Railor to track INR/USD, INR/GBP, or INR/CAD dips weeks ahead of your deadline.",
              },
            ],
          },
          GUIDE_FIGURES.railorAlerts(
            "Watch currency dips weeks before university tuition deadlines",
            "Setting a threshold alert on Railor lets parents remit when the rupee firms up rather than paying peak panic rates on deadline day.",
          ),
        ],
      },
    ],
    faq: [
      { q: "What is the TCS rate on sending money abroad for education from India in 2026–27?", a: "Effective **April 1, 2026**: **0% TCS** if funded via an eligible **Section 80E education loan** (no upper cap). For **self-funded education**, **0% up to ₹10 lakh per PAN per FY** and **2% TCS** on the amount exceeding ₹10 lakh (reduced from 5% in Union Budget 2026). All TCS is refundable or adjustable in your ITR." },
      { q: "Should I pay university tuition via Flywire/Convera or a direct Indian bank wire?", a: "Compare the **exact all-in INR amount** on the same day. Flywire/Convera auto-reconcile your student ID cleanly but typically charge a **1.5%–2.5% FX markup**. A negotiated bank wire (`SWIFT OUR`) or RBI-authorised forex dealer can often save ₹20,000–₹40,000 on a large tuition invoice if the university accepts direct bank wires." },
      { q: "Can both parents send money under LRS for the same child's education?", a: "Yes! Each resident individual parent has their own **USD 250,000 annual LRS cap** and their own **₹10 lakh annual zero-TCS threshold** under their individual `PAN`, provided funds are remitted from their respective bank accounts." },
      { q: "Does a student's living allowance count as \"education\" for the lower 2% TCS rate?", a: "Yes—banks generally treat genuine student living expenses (rent, food, books, health insurance) remitted under the RBI purpose code for *Studies Abroad* alongside valid student admission/visa proof under the education TCS category. Confirm documentation with your AD-I bank upfront." },
      { q: "How many days before the tuition deadline should I send the wire?", a: "Allow **5 to 7 working days**—especially on your first LRS transfer—to cover document verification, NEFT/RTGS settlement, SWIFT transit, and the university bursar's internal posting queue." },
    ],
    sources: [
      SOURCES.rbiLrsFaq,
      SOURCES.incomeTaxTcs,
      SOURCES.flywire,
      SOURCES.convera,
      SOURCES.hdfcRemit,
      SOURCES.iciciM2w,
      SOURCES.sbiForex,
    ],
  },
};
