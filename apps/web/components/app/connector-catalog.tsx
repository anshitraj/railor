"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, Plug, Plus, Search } from "lucide-react";
import { CONNECTOR_GROUPS, connectorBlurb, connectorGroup } from "../../lib/connector-groups";
import { toast } from "../toast";
import { ProviderLogo } from "./provider-logo";
import styles from "./connector-catalog.module.css";

type Provider = { slug: string; name: string; category: string; description: string };
const INITIAL = 8;

export function ConnectorCatalog({ providers }: { providers: Provider[] }) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const term = search.trim().toLowerCase();

  const sections = useMemo(() => {
    const matches = providers.filter(({ name, slug, category }) => `${name} ${slug} ${category}`.toLowerCase().includes(term));
    return CONNECTOR_GROUPS.map((group) => ({
      ...group,
      items: matches
        .filter((provider) => connectorGroup(provider) === group.id)
        .map((provider) => ({ ...provider, blurb: connectorBlurb(provider, group.id) })),
    })).filter((section) => section.items.length);
  }, [providers, term]);
  const total = sections.reduce((sum, section) => sum + section.items.length, 0);

  return (
    <section className={styles.catalog} aria-labelledby="connector-title">
      <header className={styles.header}>
        <span className={styles.mark}><Plug size={24} aria-hidden /></span>
        <div><h1 id="connector-title">Connectors</h1><p>Browse payment providers for future Railor integrations.</p></div>
        <Link href="/app/settings/connections">Manage provider accounts <ArrowUpRight size={15} aria-hidden /></Link>
      </header>
      <div className={styles.card}>
        <div className={styles.toolbar}>
          <label className={styles.search}>
            <Search size={17} aria-hidden />
            <input type="search" value={search} aria-label="Search connectors" placeholder="Search providers" onChange={(event) => setSearch(event.target.value)} />
          </label>
          <span role="status">{total} {total === 1 ? "provider" : "providers"}</span>
        </div>
        {sections.length ? sections.map((section) => {
          const open = Boolean(term) || expanded.has(section.id);
          const shown = open ? section.items : section.items.slice(0, INITIAL);
          return (
            <section key={section.id} className={styles.group} aria-labelledby={`group-${section.id}`}>
              <h2 id={`group-${section.id}`}>{section.label}<span>{section.items.length}</span></h2>
              <ul role="list" className={styles.grid}>
                {shown.map((provider) => (
                  <li key={provider.slug}>
                    <ProviderLogo slug={provider.slug} name={provider.name} size={44} className={styles.logo} />
                    <span className={styles.text}><strong>{provider.name}</strong><small>{provider.blurb}</small></span>
                    <button type="button" className={styles.add} aria-label={`Connect ${provider.name}`} title="Coming soon"
                      onClick={() => toast(`${provider.name} is coming soon`, "This connector isn’t live yet. Prices stay free to compare meanwhile.")}>
                      <Plus size={18} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              {!term && section.items.length > INITIAL ? (
                <button type="button" className={styles.toggle} aria-expanded={open}
                  onClick={() => setExpanded((current) => { const next = new Set(current); if (next.has(section.id)) next.delete(section.id); else next.add(section.id); return next; })}>
                  {open ? "Show fewer" : `Show all ${section.items.length}`}<ChevronDown size={14} aria-hidden data-open={open} />
                </button>
              ) : null}
            </section>
          );
        }) : <p className={styles.empty}>No providers match your search.</p>}
      </div>
    </section>
  );
}
