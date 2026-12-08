import fs from "node:fs";
import path from "node:path";
import { remittanceProviderCatalog, remittanceSurvey } from "@railor/core";
import { Flag } from "@railor/ui";
import { ProviderLogo } from "../../app/provider-logo";
import { resolvePriceInput } from "../../../lib/pricing";
import { CardRail } from "./card-rail";
import { CardVideo } from "./card-video";
import home from "./home.module.css";
import styles from "./one-place.module.css";

const ORBIT = [["US", 50], ["IN", 56], ["GB", 44], ["AE", 46], ["MX", 44], ["SG", 42], ["DE", 46], ["PH", 44]] as const;
const PHONE_ROWS = [["wise", "Wise", "Best"], ["remitly", "Remitly", null], ["revolut", "Revolut", null], ["western-union", "Western Union", null]] as const;

/** Countries in the World Bank fee survey that Railor prices, with a flag we can draw. */
function surveyCountries() {
  const flags = path.join(process.cwd(), "public", "flags");
  return remittanceSurvey({ sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000 }).destinationOptions
    .filter((country) => fs.existsSync(path.join(flags, `${country.code}.svg`)));
}

/**
 * "Everything in one place": four cards you swipe through, each a picture of one
 * thing Railor does. GetOn's feature rail, with a ribbon of real destination
 * flags rolling under the globe.
 */
const STILL_LOGOS = ["wise", "remitly", "western-union", "revolut", "paypal", "payoneer", "moneygram", "xe", "airwallex", "stripe", "razorpay", "circle"];

export async function OnePlaceSection() {
  const providerCount = remittanceProviderCatalog().length;
  const currencyCount = (await resolvePriceInput({})).currencies.length;
  const countries = surveyCountries();
  const half = Math.ceil(countries.length / 2);
  const rows = [countries.slice(0, half), countries.slice(half)];
  const labels = ["Compare", "Countries", "Providers", "API and MCP"];

  return (
    <section className={home.section} aria-labelledby="one-place-title">
      <div className={home.container}>
        <div className={styles.intro}>
          <h2 id="one-place-title">Everything about sending money abroad.<br />In one place.</h2>
          <p>Compare, choose, or build it into your own product.</p>
        </div>
      </div>
      <CardRail labels={labels}>
        <article className={styles.card} aria-labelledby="op-compare">
          <p className={styles.eyebrow}>Compare</p>
          <h3 id="op-compare">Every provider.<br />One list.</h3>
          <p className={styles.lead}>Banks, apps and payment platforms side by side, ranked by what actually arrives.</p>
          <div className={`${styles.stage} ${styles.compareStage}`}>
            <span className={styles.ring} aria-hidden>
              {ORBIT.map(([code, size], index) => (
                <span key={code} className={styles.seat} style={{ "--a": `${index * (360 / ORBIT.length)}deg` } as React.CSSProperties}>
                  <span className={styles.orbit}><Flag code={code} size={size} round /></span>
                </span>
              ))}
            </span>
            <div className={styles.phone} aria-hidden>
              <div className={styles.screen}>
                <div className={styles.status}><span>9:41</span><span className={styles.island} /><span className={styles.signal}><i /><i /><i /><i /></span></div>
                <div className={styles.appTop}><span className={styles.avatar}>R</span><span className={styles.bell} /></div>
                <p className={styles.phoneLabel}>You send</p>
                <p className={styles.phoneAmount}>1,000<small>.00 USD</small></p>
                <div className={styles.actions}>
                  <span><b data-dark>⇄</b>Compare</span>
                  <span><b>➤</b>Send</span>
                  <span><b>◔</b>Alert</span>
                </div>
                <ul className={styles.stack}>
                  {PHONE_ROWS.map(([slug, name, tag]) => (
                    <li key={slug}>
                      <ProviderLogo slug={slug} name={name} size={22} />
                      <span>{name}</span>
                      {tag ? <em>{tag}</em> : <i />}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </article>

        <article className={styles.card} aria-labelledby="op-countries">
          <p className={styles.eyebrow}>Countries</p>
          <h3 id="op-countries">100+ countries covered.</h3>
          <p className={styles.lead}>See today’s rate, fee and what arrives for your route, with World Bank fee history for {countries.length} countries.</p>
          <div className={`${styles.stage} ${styles.globeStage}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a cached dotted globe */}
            <img className={styles.globe} src="/images/globe-dots.svg" alt="Global transfer corridors across supported countries" width={640} height={640} loading="lazy" decoding="async" />
            <div className={styles.ribbons} aria-label={`${countries.length} countries in the World Bank fee survey`}>
              {rows.map((row, r) => (
                <div key={r} className={styles.ribbon} data-reverse={r === 1 || undefined}>
                  <ul aria-hidden={r === 1 || undefined}>
                    {[...row, ...row].map((country, i) => (
                      <li key={`${country.code}-${i}`} aria-hidden={i >= row.length || undefined}><Flag code={country.code} size={18} round />{country.name}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className={styles.card} aria-labelledby="op-providers">
          <p className={styles.eyebrow}>Providers</p>
          <h3 id="op-providers">{providerCount}+ providers.<br />All tracked.</h3>
          <p className={styles.lead}>Banks, transfer apps, payment platforms and stablecoin rails, with prices where they publish them.</p>
          <div className={styles.stage}>
            <CardVideo kind="providers" count={providerCount} label={`Logos of payment providers, ${providerCount}+ tracked by Railor`}>
              <span className={styles.still} aria-hidden>
                {STILL_LOGOS.map((slug) => <ProviderLogo key={slug} slug={slug} name={slug} size={40} localOnly />)}
              </span>
            </CardVideo>
          </div>
        </article>

        <article className={styles.card} aria-labelledby="op-api">
          <p className={styles.eyebrow}>API and MCP</p>
          <h3 id="op-api">One API.<br />Prices for 100+ countries.</h3>
          <p className={styles.lead}>Get the price for a route and whether each provider supports it, across {currencyCount} currencies. Or ask from Claude and ChatGPT over MCP.</p>
          <div className={styles.stage}>
            <CardVideo kind="api" currencyCount={currencyCount} label="Example: the API returns each provider’s price and whether it supports the route">
              <span className={styles.stillCode} aria-hidden>POST /v1/prices<br />POST /v1/corridors/search</span>
            </CardVideo>
          </div>
        </article>
      </CardRail>
    </section>
  );
}
