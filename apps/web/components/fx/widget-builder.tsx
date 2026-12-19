"use client";

import { useState, useTransition } from "react";
import { ArrowUp, ArrowDown, Monitor, Smartphone, Sun, Moon, UserRound, Building2, Trash2, CodeXml, Paintbrush, Upload, X, Check } from "lucide-react";
import { publishWidget, unpublishWidget } from "../../app/app/developers/widget/actions";
import { validRoute } from "../../lib/fx-insights";
import { RoutePicker } from "./route-picker";
import { accents, widgetBrand, brandLink, type WidgetBrand, designs, layouts, sameWidget, widgetSize, widgetSummary, type PublishedWidget, type WidgetConfig, type WidgetLayout } from "../../lib/comparison-widget";
import { WhiteLabel, WidgetInstall, type WidgetContact } from "./widget-install";
import { WidgetView } from "./widget";
import { useQuotes } from "./quotes";
import c from "./widget-library.module.css";
import s from "./fx.module.css";
import w from "./widget.module.css";

async function logoData(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG or WebP under 2 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 420 / image.width, 96 / image.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/webp", 0.9);
    if (data.length > 48000) throw new Error("Use a smaller logo.");
    return data;
  } finally { image.close(); }
}

function BrandSettings({ brand, update, busy, setBusy }: {
  brand: WidgetBrand; update: (patch: Partial<WidgetBrand>) => void;
  busy: boolean; setBusy: (value: boolean) => void;
}) {
  const [error, setError] = useState("");
  const validLink = brandLink.safeParse(brand.link).success;
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try { update({ logo: await logoData(file) }); }
    catch (err) { setError(err instanceof Error && !(err instanceof DOMException) ? err.message : "Couldn’t read that image. Try a different logo."); }
    finally { setBusy(false); }
  }

  return <div id="brand-settings" className={c.brand}>
    <div className={c.identity}>
      <h2>White label</h2>
      <p>Your logo and button appear in all previews. Only the widget you publish goes live.</p>
      <div className={c.uploadRow}>
        <label className={c.upload}><Upload size={15}/>{busy ? "Loading…" : brand.logo ? "Replace logo" : "Upload logo"}
          <input type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" aria-label="Upload logo" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}/>
        </label>
        {brand.logo && <button type="button" aria-label="Remove logo" disabled={busy} onClick={() => update({ logo: undefined })}><X size={16}/></button>}
        <small>PNG, JPEG or WebP · 2 MB</small>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={c.colors} role="group" aria-label="Button color">
        {accents.map((color,i) => <button type="button" key={color} style={{background:color}} aria-pressed={brand.accent === color}
          aria-label={["Blue","Green","Purple","Orange","Black"][i]} onClick={() => update({ accent: color })}>
          {brand.accent === color && <Check size={16}/>}
        </button>)}
      </div>
    </div>
    <div className={c.fields}>
      <label>Brand name<input value={brand.name} maxLength={40} placeholder="Your company" required
        onChange={e => update({ name:e.target.value })}/></label>
      <label>Button text<input value={brand.label} maxLength={32} placeholder="Compare transfers" required
        onChange={e => update({ label:e.target.value })}/></label>
      <label className={c.destination}>Button link<input type="url" required value={brand.link} maxLength={1024} placeholder="https://yourcompany.com/transfers"
        aria-invalid={!!brand.link && !validLink} onChange={e => update({ link:e.target.value.trim() })}/>
        <small aria-live="polite">{validLink ? "Opens your link exactly as entered. Transfer details stay private." : "Enter a public HTTPS link to enable your button and generate code."}</small>
      </label>
      {(!brand.name.trim() || !brand.label.trim()) && <small>Enter your brand name and button text to finish setup.</small>}
    </div>
  </div>;
}

export function WidgetBuilder({ origin, initial, business, manage, contact, startingConfig }: {
  startingConfig: WidgetConfig;
  origin: string; initial: PublishedWidget[]; business: boolean; manage: boolean; contact: WidgetContact;
}) {
  const [config, setConfig] = useState<WidgetConfig>(startingConfig);
  const [widgets, setWidgets] = useState(initial);
  const [message, setMessage] = useState("");
  const [mobile,setMobile] = useState(false);
  const [pending,start] = useTransition();
  const [open, setOpen] = useState(false);
  const current = widgets.find(item => sameWidget(item.config, config));
  const [busy, setBusy] = useState(false);
  const [savedBrand, setSavedBrand] = useState<WidgetBrand>({
    name: "", link: "", label: "Compare transfers", accent: accents[0],
  });
  const brandValid = !config.brand || widgetBrand.safeParse(config.brand).success;
  const valid = validRoute(config) && !busy && brandValid;
  function toggleBrand() {
    if (config.brand) setSavedBrand(config.brand);
    change({ brand: config.brand ? undefined : savedBrand });
  }
  function updateBrand(patch: Partial<WidgetBrand>) {
    setConfig(prev => prev.brand ? { ...prev, brand: { ...prev.brand, ...patch } } : prev);
  }
  const prices = useQuotes(config, config.profile, true, 6);
  const order = [startingConfig.layout, ...layouts.filter(layout => layout !== startingConfig.layout)];
  function generate(layout: WidgetLayout) {
    change({ layout });
    setOpen(true);
  }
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
          setMessage("");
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
  return <div className={s.page + " " + c.library} id="widget-library">
    <header className={c.header}>
      <div>
        <h1>Widget library</h1>
        <p>Compare fees and payouts on your own site. Try a transfer here to update every preview.</p>
      </div>
      <a href="#widget-guide">How to embed <ArrowDown size={15}/></a>
    </header>
    <nav aria-label="Jump to a widget" className={c.index}>
      {order.map(layout => <a href={"#widget-" + layout} key={layout}>{designs[layout].name}</a>)}
    </nav>
    <section className={c.settings} aria-label="Shared preview settings">
      <div className={w.switcher} role="group" aria-label="Transfer type">
        <button type="button" aria-pressed={config.profile==="personal"} onClick={() => change({profile:"personal"})}><UserRound size={15}/> Personal</button>
        <button type="button" aria-pressed={config.profile==="business"} onClick={() => change({profile:"business"})}><Building2 size={15}/> Business</button>
      </div>
      <div className={w.switcher} role="group" aria-label="Theme">
        <button type="button" aria-pressed={config.theme==="light"} onClick={() => change({theme:"light"})}><Sun size={15}/> Light</button>
        <button type="button" aria-pressed={config.theme==="dark"} onClick={() => change({theme:"dark"})}><Moon size={15}/> Dark</button>
      </div>
      <div className={w.switcher} role="group" aria-label="Preview width">
        <button type="button" aria-pressed={!mobile} aria-label="Desktop preview" onClick={() => setMobile(false)}><Monitor size={16}/></button>
        <button type="button" aria-pressed={mobile} aria-label="Mobile preview" onClick={() => setMobile(true)}><Smartphone size={16}/></button>
      </div>
      <button type="button" className={c.brandToggle} disabled={busy} aria-expanded={!!config.brand} onClick={toggleBrand}>
        <Paintbrush size={16}/>White label <span aria-hidden/>
      </button>
    </section>
    {config.brand && <BrandSettings brand={config.brand} update={updateBrand} busy={busy} setBusy={setBusy}/>}
    <div>
      {order.map((layout, i) => {
        const draft = { ...config, layout };
        const design = designs[layout];
        const size = widgetSize(draft);
        const published = business && widgets.some(item => sameWidget(item.config, draft));
        const title = "widget-title-" + layout;
        return <section className={c.entry} key={layout} id={"widget-" + layout} aria-labelledby={title} tabIndex={-1}>
          <div className={c.info}>
            <div className={c.kicker}><span>{String(i + 1).padStart(2,"0")}</span>{design.placement}</div>
            <h2 id={title}>{design.name}</h2>
            <p>{design.hint}</p>
            {layout === "calculator" && <div className={w.switcher} role="group" aria-label="Converter layout">
              <button type="button" aria-pressed={config.orientation !== "horizontal"} onClick={() => change({ orientation: "vertical" })}>Vertical</button>
              <button type="button" aria-pressed={config.orientation === "horizontal"} onClick={() => change({ orientation: "horizontal" })}>Horizontal</button>
            </div>}
            {layout === "ticker" && <div className={c.transfer}><RoutePicker value={config} onChange={change}/></div>}
          </div>
          <div className={c.stage} data-layout={layout}>
            <div className={w.canvas} style={{maxWidth: mobile ? 320 : size.width}}>
              <WidgetView config={draft} onChange={change} prices={prices}/>
            </div>
          </div>
          <div className={c.actions}>
            <button type="button" className={s.primary} disabled={!valid || pending} onClick={() => generate(layout)}>
              <CodeXml size={17}/> Generate code
            </button>
            {!brandValid
              ? <a href="#brand-settings">Finish white label setup</a>
              : <small>{published ? "Published · " : ""}{size.width} × {size.height} px</small>}
          </div>
        </section>;
      })}
    </div>
    <section id="widget-guide" aria-labelledby="guide-title" className={c.guide}>
      <div className={s.between}>
        <h2 id="guide-title">How to embed a widget</h2>
        <a href="#widget-library">Back to widgets <ArrowUp size={15}/></a>
      </div>
      <ol>
        <li><strong>Choose a starting transfer</strong><p>Set the amount and currencies in a preview. Pick the transfer type and theme above. Your visitors can change the transfer in every widget except the ticker.</p></li>
        <li><strong>Generate your code</strong><p>Choose Generate code under a design. A Business workspace owner or admin can publish it to create a public widget URL.</p></li>
        <li><strong>Add it to your site</strong><p>Paste the iframe into an HTML block, copy the AI prompt or download SKILL.md. Check the result at phone and desktop widths.</p></li>
      </ol>
      <details>
        <summary>What happens when I change a design?</summary>
        <p>Published widgets keep their settings. Publish the new design, replace the embed on your site and check it before unpublishing the old version.</p>
      </details>
      <details>
        <summary>Where does the widget button send visitors?</summary>
        <p>By default it opens the selected transfer on Railor. Turn on White label to display your name or logo, set the button color and send visitors to your own public link instead.</p>
      </details>
      <details>
        <summary>Which prices can visitors see?</summary>
        <p>Widgets use public quotes and estimates for the selected transfer. Account-specific quotes stay private. Visitors can open Railor for the full comparison.</p>
      </details>
    </section>
    {open && <WidgetInstall origin={origin} config={config} id={business ? current?.id : undefined} business={business}
      manage={manage} pending={pending} message={message} publish={publish} onClose={() => { setMessage(""); setOpen(false); }}/>}
    {message && !open && <p role="status">{message}</p>}
    {valid && <WhiteLabel contact={contact} config={config}/>}
    {!!widgets.length && <section className={s.panel}>
      <h2>{business ? "Published widgets" : "Paused widgets · Business required"}</h2>
      {widgets.map(({ id, config: c }) => <div key={id} className={s.between + " " + w.saved}>
        <div><b>{designs[c.layout].name} · {c.brand?.name ?? c.theme}</b><small>{widgetSummary(c)}</small></div>
        <div className={s.row}>
          <button type="button" disabled={pending} className={s.chip} onClick={() => {
            setWidgets(prev => [...prev.filter(widget => widget.id === id), ...prev.filter(widget => widget.id !== id)]);
            setConfig(c);
            setMessage("");
            setOpen(true);
          }}>Generate code</button>
          {manage && <button type="button" className={s.chip} disabled={pending} onClick={() => remove(id)}><Trash2 size={14}/>Unpublish</button>}
        </div>
      </div>)}
    </section>}
  </div>;
}
