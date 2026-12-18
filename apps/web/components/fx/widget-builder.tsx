"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, Monitor, Smartphone, Sun, Moon, UserRound, Building2, Trash2, ArrowRight } from "lucide-react";
import { publishWidget, unpublishWidget } from "../../app/app/developers/widget/actions";
import { defaultRoute, fmt, validRoute } from "../../lib/fx-insights";
import { designs, layouts, type PublishedWidget, type WidgetConfig, type WidgetLayout } from "../../lib/comparison-widget";
import { WidgetInstall, type WidgetContact } from "./widget-install";
import { ComparisonWidget } from "./widget";
import s from "./fx.module.css";
import w from "./widget.module.css";

function Thumbnail({ layout }: { layout: WidgetLayout }) {
  return <svg aria-hidden width="68" height="46" viewBox="0 0 68 46" fill="none">
    <rect x=".5" y=".5" width="67" height="45" rx="6" fill="var(--paper)" stroke="var(--rule)"/>
    <path d="M7 8h15m24 0h13" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    {layout === "calculator" ? <>
      {[12,25].map(y => <g key={y}>
        <rect x="6" y={y} width="56" height="12" rx="3" fill="#eeeae5"/>
        <path d={`M10 ${y+6}h13m25 0h8`} stroke="#453933" strokeWidth="2.5" strokeLinecap="round"/>
      </g>)}
      <circle cx="34" cy="24" r="4" fill="#211b17"/>
      <path d="M33 26v-4m2 0v4" stroke="white"/>
      <rect x="6" y="39" width="56" height="4" rx="2" fill="#cc4418"/>
    </> : layout === "compare" ? <>
      {[6,35].map(x => <g key={x}>
        <rect x={x} y="14" width="27" height="26" rx="4" fill={x===6 ? "#ffdfcc" : "#eeeae5"}/>
        <circle cx={x+6} cy="20" r="2.8" fill={x===6 ? "#ce481e" : "#817871"}/>
        <path d={`M${x+5} 28h17m-17 6h10`} stroke="#62544b" strokeWidth="2.5" strokeLinecap="round"/>
      </g>)}
    </> : [18,27,36].map((y,i) => <g key={y}>
      <circle cx="10" cy={y} r="3" fill={["#ea6134","#758685","#88405a"][i]}/>
      <path d={"M17 "+y+"h13m16 0h13"} stroke="currentColor" opacity=".55" strokeWidth="2.6" strokeLinecap="round"/>
    </g>)}
  </svg>;
}

export function WidgetBuilder({ origin, initial, business, manage, contact }: {
  origin: string; initial: PublishedWidget[]; business: boolean; manage: boolean; contact: WidgetContact;
}) {
  const [config, setConfig] = useState<WidgetConfig>({ ...defaultRoute, profile:"personal", theme:"light", layout:"list" });
  const [widgets, setWidgets] = useState(initial);
  const [message, setMessage] = useState("");
  const [mobile,setMobile] = useState(false);
  const [pending,start] = useTransition();
  const current = widgets.find(({ config: c }) => c.layout === config.layout && c.profile === config.profile &&
    c.theme === config.theme && c.from === config.from && c.to === config.to && c.amount === config.amount);
  const valid = validRoute(config);
  function change(patch: Partial<WidgetConfig>) {
    setConfig(prev => ({ ...prev, ...patch }));
    setMessage("");
  }
  function publish() {
    start(async () => {
      try {
        const data = await publishWidget(config);
        if ("widget" in data) {
          setWidgets(prev => [data.widget, ...prev]);
          setMessage("Published. Get your integration below.");
        } else setMessage(data.error);
      } catch { setMessage("Couldn’t publish. Refresh and try again."); }
    });
  }
  function remove(id: string) {
    if (!window.confirm("Stop displaying this widget on all websites using its code?")) return;
    start(async () => {
      try {
        if (await unpublishWidget(id)) {
          setWidgets(prev => prev.filter(item => item.id !== id));
          setMessage("Widget unpublished.");
        } else setMessage("Unable to remove this widget.");
      } catch { setMessage("Couldn’t unpublish. Refresh and try again."); }
    });
  }
  return <div className={s.page}>
    <header><h1>Comparison widget</h1>
      <p>Let visitors compare transfer payouts on your site. Choose a layout and set the starting transfer in the preview.</p>
    </header>
    <div className={s.builder}>
      <section className={s.panel + " " + w.settings}>
        <h2>Layout</h2>
        <div className={w.designs} role="group" aria-label="Widget layout">
          {layouts.map(layout => <button type="button" key={layout} aria-pressed={config.layout===layout} onClick={() => change({layout})}>
            <Thumbnail layout={layout}/><span>{designs[layout].name}<small>{designs[layout].hint}</small></span>
            <i>{config.layout===layout && <Check size={13}/>}</i>
          </button>)}
        </div>
        <div><h3>Transfer type</h3>
          <div className={w.switcher} role="group" aria-label="Transfer type">
            <button type="button" aria-pressed={config.profile==="personal"} onClick={() => change({profile:"personal"})}><UserRound size={15}/> Personal</button>
            <button type="button" aria-pressed={config.profile==="business"} onClick={() => change({profile:"business"})}><Building2 size={15}/> Business</button>
          </div>
        </div>
        <div><h3>Appearance</h3>
          <div className={w.switcher} role="group" aria-label="Theme">
            <button type="button" aria-pressed={config.theme==="light"} onClick={() => change({theme:"light"})}><Sun size={15}/> Light</button>
            <button type="button" aria-pressed={config.theme==="dark"} onClick={() => change({theme:"dark"})}><Moon size={15}/> Dark</button>
          </div>
        </div>
        <p className={s.note}>{config.profile==="business" ? "Public prices for business services." : "Public prices for personal transfers."} Published widgets keep their original settings.</p>
        {!business ? <Link className={s.primary} href="/app/upgrade">Upgrade to Business to publish</Link>
          : current ? <a href="#widget-install" className={s.primary}>Add to your app <ArrowRight size={16}/></a>
          : !manage ? <p>Ask an owner or admin to publish.</p>
          : <button type="button" className={s.primary} disabled={!valid || pending} onClick={publish}>{pending ? "Saving…" : "Publish widget"} <ArrowRight size={16}/></button>}
        <p role="status">{message}</p>
      </section>
      <section className={s.preview}>
        <div className={s.between}><h3>Interactive preview</h3>
          <div className={w.switcher}>
            <button type="button" aria-pressed={!mobile} aria-label="Desktop preview" onClick={() => setMobile(false)}><Monitor size={16}/></button>
            <button type="button" aria-pressed={mobile} aria-label="Mobile preview" onClick={() => setMobile(true)}><Smartphone size={16}/></button>
          </div>
        </div>
        <div className={w.canvas} style={{maxWidth:mobile?320:designs[config.layout].width}}>
          <ComparisonWidget config={config} onChange={change}/>
        </div>
      </section>
    </div>
    <div id="widget-install" className={w.anchor}>
      {valid ? <WidgetInstall origin={origin} contact={contact} config={config} id={business ? current?.id : undefined}/>
        : <p role="alert">Enter a valid transfer in the preview to generate installation instructions.</p>}
    </div>
    {!!widgets.length && <section className={s.panel}>
      <h2>{business ? "Published widgets" : "Paused widgets · Business required"}</h2>
      {widgets.map(({ id, config: c }) => <div key={id} className={s.between + " " + w.saved}>
        <div><b>{designs[c.layout].name} · {fmt(c.amount)} {c.from} → {c.to}</b><small>{c.profile} · {c.theme}</small></div>
        <div className={s.row}>
          <a href="#widget-install" className={s.chip} onClick={() => {
            setWidgets(prev => [...prev.filter(widget => widget.id === id), ...prev.filter(widget => widget.id !== id)]);
            change(c);
          }}>Add to your app</a>
          {manage && <button type="button" className={s.chip} disabled={pending} onClick={() => remove(id)}><Trash2 size={14}/>Unpublish</button>}
        </div>
      </div>)}
    </section>}
  </div>;
}
