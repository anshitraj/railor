"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Moon, Sun } from "lucide-react";
import { designs, layouts, widgetDraftQuery, type WidgetConfig } from "../../../lib/comparison-widget";
import { priceParams, validRoute, type Route } from "../../../lib/fx-insights";
import { previews, type PreviewSlug } from "../../../lib/public-tool-catalog";
import { ComparisonWidget } from "../../fx/widget";
import type { InitialPublicQuote } from "../../fx/quotes";
import { RoutePicker } from "../../fx/route-picker";
import fx from "../../fx/fx.module.css";
import { PaymentAuditPreview, PayrollPreview, TargetRatePreview } from "./calculators";
import s from "./tools.module.css";

const help = {
  "fx-monitor": "Select a day on the chart to inspect its rate. Compare providers to see how fees change the amount that arrives.",
  "rate-alerts": "Once you sign in, choose Get rate alerts on your transfer, then select an update schedule or a target rate.",
  "pricing-intelligence": "Compare the same amount and currency pair across providers. Check each price’s date and eligibility before choosing a service.",
  "payment-audit": "A shortfall may reflect a fee, a partial payment or a different rate. Check the receipt and bank entry together before following up.",
  "transfer-check": "Use the full amount charged to the sender, including any fees paid separately. Check that the payment method and countries match.",
  payroll: "For different salaries or destinations, check each route separately. A payroll import lets you compare individual payouts together.",
};

function WidgetSettings({ value, change }: { value: WidgetConfig; change: (patch: Partial<WidgetConfig>) => void }) {
  return <div className={s.settings}>
    <label>Widget design
      <select value={value.layout} onChange={event => change({ layout: event.target.value as WidgetConfig["layout"] })}>
        {["chart" as const, ...layouts.filter(layout => layout !== "chart")].map(layout =>
          <option key={layout} value={layout}>{designs[layout].name}</option>)}
      </select>
    </label>
    <label>Transfer type
      <select value={value.profile} onChange={event => change({ profile: event.target.value === "business" ? "business" : "personal" })}>
        <option value="personal">Personal</option><option value="business">Business</option>
      </select>
    </label>
    <div className={s.switcher} role="group" aria-label="Widget theme">
      <button type="button" aria-pressed={value.theme === "light"} onClick={() => change({ theme: "light" })}><Sun size={16}/>Light</button>
      <button type="button" aria-pressed={value.theme === "dark"} onClick={() => change({ theme: "dark" })}><Moon size={16}/>Dark</button>
    </div>
    {value.layout === "calculator" && <div className={s.switcher} role="group" aria-label="Converter layout">
      <button type="button" aria-pressed={value.orientation !== "horizontal"} onClick={() => change({ orientation: "vertical" })}>Vertical</button>
      <button type="button" aria-pressed={value.orientation === "horizontal"} onClick={() => change({ orientation: "horizontal" })}>Horizontal</button>
    </div>}
  </div>;
}

export function ToolPreview({ slug, initial, signedIn, children, initialPublicQuote }: {
  slug: PreviewSlug; initial: WidgetConfig; signedIn: boolean; children: ReactNode;
  initialPublicQuote?: InitialPublicQuote;
}) {
  const tool = previews[slug];
  const widget = slug === "fx-widget";
  const [config, setConfig] = useState<WidgetConfig>({
    ...initial,
    ...((slug === "fx-monitor" || slug === "pricing-intelligence" || slug === "payroll") && { profile: "business" as const }),
    ...(slug === "pricing-intelligence" && { layout: "gaps" as const }),
  });
  const change = (patch: Partial<WidgetConfig>) => {
    const draft = { ...config, ...patch };
    setConfig(draft);
    if (widget && validRoute(draft)) window.history.replaceState(null, "", "?" + widgetDraftQuery(draft));
  };
  const updateRoute = ({ from, to, amount }: Route) => change({ from, to, amount });
  const valid = validRoute(config);
  const pair = priceParams(config, config.profile);
  const wide = widget && (config.layout === "tape" || config.layout === "ticker" ||
    (config.layout === "calculator" && config.orientation === "horizontal"));
  const next = widget ? tool.workspace + "?" + widgetDraftQuery(config)
    : slug === "rate-alerts" ? "/app/prices?" + pair
    : slug === "fx-monitor" || slug === "pricing-intelligence" ? tool.workspace + "?" + pair
    : tool.workspace;
  const action = signedIn ? next : "/login?intent=start&next=" + encodeURIComponent(next);
  const needsRoute = widget || slug === "rate-alerts" || slug === "fx-monitor" || slug === "pricing-intelligence";

  return <>
    <section className={s.hero} data-tool={slug} data-wide={wide || undefined}>
      <div className={s.copy}>
        <div>
          <span className={s.eyebrow}>Railor tools</span>
          <h1>{tool.name}</h1>
          <p>{tool.description}</p>
          {widget && <WidgetSettings value={config} change={change} />}
          {slug === "rate-alerts" && <TargetRatePreview key={config.from + config.to} route={config} />}
        </div>
        <div className={s.next}>
          <div className={s.actions}>
            {needsRoute && !valid
              ? <button className={s.primary} disabled>{tool.action} <ArrowRight size={17}/></button>
              : <Link className={s.primary} href={action}>{tool.action} <ArrowRight size={17}/></Link>}
            {widget && <Link href="/docs/pricing" className={s.secondary}>How rates work</Link>}
          </div>
          <small>{tool.note}</small>
        </div>
      </div>
      <div className={s.preview}>
        {slug === "payment-audit" ? <PaymentAuditPreview /> :
          slug === "payroll" ? <PayrollPreview route={config} change={updateRoute} /> :
          slug === "transfer-check" ? <div className={s.panel}>{children}</div> :
          <>
            {widget && (config.layout === "ticker" || config.layout === "tape") &&
              <div className={fx.widget}><RoutePicker value={config} onChange={updateRoute} /></div>}
            <ComparisonWidget config={config} onChange={updateRoute}
              initialPublicQuote={initialPublicQuote}
              businessPreview={slug === "pricing-intelligence" || slug === "fx-monitor"} />
          </>}
      </div>
    </section>
    <section className={s.more}>
      <div>
        <h2>{widget ? designs[config.layout].placement : tool.title}</h2>
        <p>{widget ? designs[config.layout].hint : help[slug]}</p>
      </div>
      <Link href={needsRoute && valid ? "/prices?" + pair : "/prices"}>Compare transfer prices <ArrowUpRight size={18}/></Link>
    </section>
  </>;
}
