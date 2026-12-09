import Link from "next/link";
import { ArrowRight, BellRing, Check, Code2, FileSpreadsheet, FileText, MessagesSquare, ReceiptText, Scale, Search, TrendingUp, type LucideIcon } from "lucide-react";
import { Flag } from "@railor/ui";
import { MetabolicLogo } from "../../app/ask/metabolic-visuals";
import { SundayLogo } from "../../app/ask/agent-identity";
import { ProviderLogo } from "../../app/provider-logo";
import { LoopOnView } from "../home/loop-on-view";
import home from "../home/home.module.css";
import styles from "./business.module.css";

const signIn = (path: string) => `/login?intent=start&next=${encodeURIComponent(path)}`;
export const BUSINESS_PRICES_HREF = "/app/prices?profile=business&direction=receive&country=IN&purpose=services";
const delay = (seconds: number) => ({ animationDelay: `${seconds}s` });

const LADDER: ReadonlyArray<{ id: string; icon: LucideIcon; title: string; text: string }> = [
  { id: "prices", icon: Scale, title: "Price every payment", text: "Before money leaves" },
  { id: "payroll", icon: FileSpreadsheet, title: "Run payroll abroad", text: "From one sheet" },
  { id: "audit", icon: ReceiptText, title: "Audit what arrived", text: "Against your bank" },
  { id: "sunday", icon: BellRing, title: "Watch your rivals", text: "With Sunday" },
  { id: "build", icon: Code2, title: "Build it into your product", text: "API and MCP" },
];

export function BusinessHero() {
  return (
    <section className={styles.hero} aria-labelledby="business-title">
      <div className={`${home.container} ${styles.split}`}>
        <div>
          <p className={home.eyebrow}>Railor for business</p>
          <h1 id="business-title" className={styles.heroTitle}>Grow across borders. Keep more of every payment.</h1>
          <p className={home.lead}>Compare what each route really delivers, price your payroll, check what actually arrived and watch the market, in one place.</p>
          <div className={styles.actions}>
            <Link href={BUSINESS_PRICES_HREF} className={`${home.btn} ${home.btnPrimary} press`}>Compare business prices<ArrowRight size={17} aria-hidden /></Link>
            <Link href="/pricing" className={`${home.btn} ${home.btnSecondary} press`}>See plans</Link>
          </div>
        </div>
        <LoopOnView className={styles.scene}>
          <ol className={styles.ladder} aria-label="How a business uses Railor">
            {LADDER.map((step, index) => (
              <li key={step.id} data-anim="step" style={{ ...delay(index * 1.1), marginLeft: `${index * 6}%` }}>
                <a href={`#${step.id}`}>
                  <span><step.icon size={18} aria-hidden /></span>
                  <span><strong>{step.title}</strong>{step.text}</span>
                </a>
              </li>
            ))}
          </ol>
        </LoopOnView>
      </div>
    </section>
  );
}

const PAYROLL = [
  { name: "Designer", country: "PH", pay: "$1,800" },
  { name: "Developer", country: "IN", pay: "$3,200" },
  { name: "Support lead", country: "NG", pay: "$1,200" },
  { name: "Marketer", country: "MX", pay: "$2,100" },
];

/** The three tools that are open today, each with a small looping picture of what it does. */
export function BusinessTools() {
  return (
    <section className={home.section} aria-labelledby="tools-title">
      <div className={home.container}>
        <div className={home.head}>
          <div>
            <p className={home.eyebrow}>Open today</p>
            <h2 id="tools-title" className={home.title}>Three places businesses lose money. Check all three.</h2>
          </div>
          <p className={home.lead}>The price you accept, the payroll you run and the amount that lands.</p>
        </div>

        <div className={styles.tools}>
          <article id="prices" className={styles.tool} data-home-reveal>
            <LoopOnView className={`${styles.scene} ${styles.art}`}>
              {[["wise", "Wise"], ["payoneer", "Payoneer"], ["skydo", "Skydo"]].map(([slug, name], index) => (
                <div key={slug} className={styles.quoteRow}>
                  <ProviderLogo slug={slug!} name={name!} size={30} />
                  <span>{name}</span>
                  <i data-anim="grow" style={delay(index * 0.25)} />
                </div>
              ))}
              <p className={styles.caption}>Fee and exchange rate together, ranked by what arrives</p>
            </LoopOnView>
            <h3>Price every payment</h3>
            <p>See banks, transfer apps and business accounts side by side for your amount, whether you are paying a supplier or being paid by a client.</p>
            <Link href={BUSINESS_PRICES_HREF} className={home.textLink}>Compare business prices<ArrowRight size={15} aria-hidden /></Link>
          </article>

          <article id="payroll" className={styles.tool} data-home-reveal>
            <LoopOnView className={`${styles.scene} ${styles.art}`}>
              {PAYROLL.map((person, index) => (
                <div key={person.name} className={styles.payRow}>
                  <Flag code={person.country} size={24} round />
                  <span>{person.name}</span>
                  <b>{person.pay}</b>
                  <em data-anim="tick" style={delay(index * 0.5)}><Check size={13} strokeWidth={3} aria-hidden /></em>
                </div>
              ))}
              <p className={styles.caption}>Example payroll sheet</p>
            </LoopOnView>
            <h3>Run payroll abroad</h3>
            <p>Upload a payroll sheet or payslips. Railor prices every payout: the cheapest way to pay each person and what arrives against their net pay.</p>
            <Link href={signIn("/app/payroll")} className={home.textLink}>Price your payroll<ArrowRight size={15} aria-hidden /></Link>
          </article>

          <article id="audit" className={styles.tool} data-home-reveal>
            <LoopOnView className={`${styles.scene} ${styles.art}`}>
              <div className={styles.match}>
                <div data-anim="meet-left"><FileText size={18} aria-hidden /><span>Provider says</span><b>₹4,15,300</b></div>
                <div data-anim="meet-right"><ReceiptText size={18} aria-hidden /><span>Bank shows</span><b>₹4,14,120</b></div>
              </div>
              <p className={styles.gap} data-anim="pop">₹1,180 unaccounted for</p>
              <p className={styles.caption}>Example</p>
            </LoopOnView>
            <h3>Audit what arrived</h3>
            <p>Match your provider’s payouts to what reached your bank, so a quiet fee or a worse rate does not go unnoticed.</p>
            <Link href={signIn("/app/audit")} className={home.textLink}>Audit a payout<ArrowRight size={15} aria-hidden /></Link>
          </article>
        </div>
      </div>
    </section>
  );
}

const LANES: ReadonlyArray<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Search, title: "Live corridor prices", text: "Fees and exchange margins for your amount" },
  { icon: FileText, title: "Official documents", text: "Provider terms, limits and requirements" },
  { icon: MessagesSquare, title: "Real user reports", text: "What people say went wrong" },
];

export function MetabolicBusiness() {
  return (
    <section id="metabolic" className={styles.metabolic} aria-labelledby="metabolic-title">
      <div className={`${home.container} ${styles.split}`}>
        <div data-home-reveal>
          <div className={styles.product}>
            <MetabolicLogo size={48} />
            <span>Metabolic</span>
            <em>Coming soon</em>
          </div>
          <h2 id="metabolic-title" className={home.title}>Ask a money question. Get a researched answer.</h2>
          <p className={home.lead}>Metabolic is Railor’s research agent. It works through prices, documents and user reports at the same time, then names the best pick and what to watch out for.</p>
          <ul className={styles.points}>
            <li><Check size={16} aria-hidden />Standard and Deep for everyday corridor questions</li>
            <li><Check size={16} aria-hidden />Ultron for a longer audit, with the report emailed to you</li>
            <li><Check size={16} aria-hidden />Sources shown next to the claims</li>
          </ul>
          <Link href={signIn("/app/ask")} className={`${home.btn} ${home.btnPrimary} press`}>Get told when it opens<ArrowRight size={17} aria-hidden /></Link>
        </div>

        <LoopOnView className={`${styles.scene} ${styles.chat}`}>
          <p className={styles.question} data-anim="in">Cheapest way for our US client to pay us $5,000 into India?</p>
          <div className={styles.thinking}>
            <span className={styles.orbit} data-anim="spin"><MetabolicLogo size={34} /></span>
            <span>Researching in parallel</span>
          </div>
          <ul className={styles.lanes}>
            {LANES.map((lane, index) => (
              <li key={lane.title}>
                <lane.icon size={18} aria-hidden />
                <span><strong>{lane.title}</strong>{lane.text}</span>
                <i><b data-anim="fill" style={delay(0.6 + index * 0.5)} /></i>
              </li>
            ))}
          </ul>
          <div className={styles.checked} aria-label="Providers it can compare">
            {[["wise", "Wise"], ["skydo", "Skydo"], ["payoneer", "Payoneer"], ["xflow", "Xflow"]].map(([slug, name], index) => (
              <span key={slug} data-anim="pop" style={delay(2.2 + index * 0.18)}><ProviderLogo slug={slug!} name={name!} size={34} /></span>
            ))}
          </div>
        </LoopOnView>
      </div>
    </section>
  );
}

const FEED = [
  { tone: "move", title: "Rival A cut its price on USD → INR", text: "Recipients now get more for $10,000" },
  { tone: "leader", title: "New price leader on GBP → INR", text: "Rival B moved to first place" },
  { tone: "rank", title: "Your rank changed on AED → INR", text: "From 3rd to 2nd today" },
] as const;

export function SundayBusiness() {
  return (
    <section id="sunday" className={styles.sunday} aria-labelledby="sunday-title">
      <div className={`${home.container} ${styles.split} ${styles.flip}`}>
        <LoopOnView className={`${styles.scene} ${styles.watch}`}>
          <div className={styles.sunrise}><span data-anim="breathe" /><SundayLogo size={64} /></div>
          <ul>
            {FEED.map((alert, index) => (
              <li key={alert.title} data-tone={alert.tone} data-anim="in" style={delay(index * 0.9)}>
                {alert.tone === "move" ? <TrendingUp size={17} aria-hidden /> : <BellRing size={17} aria-hidden />}
                <span><strong>{alert.title}</strong>{alert.text}</span>
              </li>
            ))}
          </ul>
          <p className={styles.caption}>Example alerts</p>
        </LoopOnView>

        <div data-home-reveal>
          <div className={styles.product}>
            <SundayLogo size={48} />
            <span>Sunday</span>
            <em>Invite only</em>
          </div>
          <h2 id="sunday-title" className={home.title}>Know when a competitor moves, the same day.</h2>
          <p className={home.lead}>Sunday is the analyst for fintechs. Ask who can partner with you, who could buy from you or what a launch needs. Name your company, rivals and corridors once, and it also tells you what changed, using Railor’s daily price checks.</p>
          <ul className={styles.points}>
            <li><Check size={16} aria-hidden />Price moves, new leaders and changes to your rank</li>
            <li><Check size={16} aria-hidden />Alerts by email, and CSV or API for your pricing sheet</li>
            <li><Check size={16} aria-hidden />Ask follow-up questions about any rival or corridor</li>
          </ul>
          <Link href={signIn("/app/sunday")} className={`${home.btn} ${home.btnPrimary} press`}>Request access<ArrowRight size={17} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

const TEAMS = [
  { title: "Agencies and exporters", text: "Invoice clients abroad and compare what each way of getting paid leaves you.", flags: ["US", "GB", "IN"] },
  { title: "Remote-first teams", text: "Price a whole payroll across countries before you send any of it.", flags: ["PH", "NG", "MX"] },
  { title: "Importers", text: "Check the exchange margin on supplier payments, not only the listed fee.", flags: ["CN", "AE", "SG"] },
  { title: "Fintechs and platforms", text: "Find partners and clients and watch competitor pricing with Sunday, or pull prices through the API.", flags: ["GB", "SG", "US"] },
] as const;

export function BusinessTeams() {
  return (
    <section id="build" className={home.section} aria-labelledby="teams-title">
      <div className={home.container}>
        <div className={home.head}>
          <div>
            <p className={home.eyebrow}>Who it is for</p>
            <h2 id="teams-title" className={home.title}>Find your business here.</h2>
          </div>
          <p className={home.lead}>Start with a price check. Add the rest when you need it.</p>
        </div>
        <ul className={styles.teams}>
          {TEAMS.map((team) => (
            <li key={team.title} data-home-reveal>
              <span className={styles.flags}>{team.flags.map((code) => <Flag key={code} code={code} size={30} round />)}</span>
              <h3>{team.title}</h3>
              <p>{team.text}</p>
            </li>
          ))}
        </ul>
        <div className={styles.build} data-home-reveal>
          <div>
            <h3>Build it into your own product</h3>
            <p>The same prices through a REST API, SDKs, a command line and an MCP server for AI tools.</p>
          </div>
          <Link href="/docs" className={`${home.btn} ${home.btnPrimary} press`}>Read the docs<ArrowRight size={17} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}
