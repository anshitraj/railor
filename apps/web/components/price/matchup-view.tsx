import { ArrowUpRight } from "lucide-react";
import { ProviderLogo } from "../app/provider-logo";
import type { GatewayCompany, GatewayMatchup } from "../../lib/gateway-matchup";
import styles from "./matchup-view.module.css";

export const matchupDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The full difference between two gateways, market by market. */
export function MatchupView({ a, b, matchup }: { a: GatewayCompany; b: GatewayCompany; matchup: GatewayMatchup }) {
  const sources = [...new Set([...a.entries, ...b.entries].flatMap((entry) => entry.sources))];
  return (
    <div className={styles.view}>
      <p className={styles.verdict}>{matchup.verdict}</p>
      {matchup.sections.map((section) => (
        <section key={section.market} className={styles.section} aria-label={section.title}>
          <h3>{section.title}</h3>
          <table>
            <thead>
              <tr>
                <th scope="col" aria-label="Detail" />
                {[a, b].map((company) => (
                  <th scope="col" key={company.slug}>
                    <a href={company.website} target="_blank" rel="noreferrer noopener">
                      <ProviderLogo slug={company.slug} name={company.name} size={26} loading="eager" />
                      {company.name}
                      <ArrowUpRight size={13} aria-hidden />
                    </a>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td data-better={row.better === "a" || undefined}>{row.a}{row.better === "a" ? <span>Lower fee</span> : null}</td>
                  <td data-better={row.better === "b" || undefined}>{row.b}{row.better === "b" ? <span>Lower fee</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      <p className={styles.fine}>
        Published list rates, read on {matchupDate(matchup.checkedOn)}. Offers, volume discounts and your contract change them. Railor has not tested either company, and nobody pays to be listed.
        {" "}Sources:{" "}
        {sources.map((url, index) => (
          <a key={url} href={url} target="_blank" rel="noreferrer noopener">{new URL(url).hostname.replace(/^www\./, "")}{index < sources.length - 1 ? ", " : ""}</a>
        ))}
      </p>
    </div>
  );
}
