"use client";

import { useState, useTransition } from "react";
import { ChartLine, Monitor, Smartphone, Sun, Moon, UserRound, Building2, Trash2, CodeXml, ListOrdered, Calculator, Columns2, Receipt, Repeat2, GalleryHorizontal, ChartNoAxesColumn, Activity, Paintbrush, Upload, X, Check } from "lucide-react";
import { publishWidget, unpublishWidget } from "../../app/app/developers/widget/actions";
import { uploadWidgetLogo } from "../../app/app/developers/widget/upload";
import { validRoute } from "../../lib/fx-insights";
import { RoutePicker } from "./route-picker";
import { accents, widgetBrand, widgetConfig, brandLink, type WidgetBrand, designs, layouts, sameWidget, widgetSize, widgetSummary, type PublishedWidget, type WidgetConfig, type WidgetLayout } from "../../lib/comparison-widget";
import { WhiteLabel, WidgetInstall, type WidgetContact } from "./widget-install";
import { WidgetView } from "./widget";
import { useQuotes } from "./quotes";
import c from "./widget-library.module.css";
import s from "./fx.module.css";
import w from "./widget.module.css";

const layoutIcons = { chart: ChartLine, list: ListOrdered, calculator: Calculator, tape: Activity, gaps: ChartNoAxesColumn,
  compare: Columns2, cost: Receipt, recurring: Repeat2, ticker: GalleryHorizontal };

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

function BrandSettings({ config, brand, update, busy, setBusy, email }: {
  config: WidgetConfig; email: string;
  brand: WidgetBrand; update: (patch: Partial<WidgetBrand>) => void;
  busy: boolean; setBusy: (value: boolean) => void;
}) {
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const [shared, setShared] = useState("");
  const ready = widgetConfig.safeParse(config).success;
  const validLink = brandLink.safeParse(brand.link).success;
  async function upload(file?: File) {
    setBusy(true);
    setError("");
    setCanRetry(false);
    setShared("");
    let decoded = false;
    try {
      const logo = file ? await logoData(file) : brand.logo;
      decoded = true;
      if (!logo) return;
      update({ logo });
      const response = await uploadWidgetLogo({ ...config, brand: { ...brand, logo } });
      if (response.error) { setError(response.error); setCanRetry(true); }
      else setShared(brand.name);
    }
    catch (err) {
      setCanRetry(decoded);
      setError(decoded ? "Couldn’t confirm delivery. Retry to share your setup." :
        err instanceof Error && !(err instanceof DOMException) ? err.message : "Couldn’t read that image. Try a different logo.");
    }
    finally { setBusy(false); }
  }

  return <fieldset disabled={busy} id="brand-settings" className={c.brand}>
    <div className={c.fields}>
      <h2>White label</h2>
      <label>Brand name<input value={brand.name} maxLength={40} placeholder="Your company" required
        onChange={e => update({ name:e.target.value })}/></label>
      <label>Button text<input value={brand.label} maxLength={32} placeholder="Compare transfers" required
        onChange={e => update({ label:e.target.value })}/></label>
      <label className={c.destination}>Button link<input type="url" required value={brand.link} maxLength={1024} placeholder="https://yourcompany.com/transfers"
        aria-invalid={!!brand.link && !validLink} onChange={e => update({ link:e.target.value.trim() })}/>
        <small>{validLink ? "Visitors go directly to this URL." : "Use a public HTTPS link for your button."}</small>
      </label>
      <div className={c.colors} role="group" aria-label="Button color">
        {accents.map((color,i) => <button type="button" key={color} style={{background:color}} aria-pressed={brand.accent === color}
          aria-label={["Blue","Green","Purple","Orange","Black"][i]} onClick={() => update({ accent: color })}>
          {brand.accent === color && <Check size={16}/>}
        </button>)}
      </div>
    </div>
    <div className={c.identity}>
      <h3>Company logo</h3>
      {brand.logo && <img alt={brand.name} src={brand.logo} className={c.logoPreview}/>}
      <p id="logo-notice">Upload to share your logo, workspace, contact details and widget settings with Railor. We’ll follow up at {email}. Uploading doesn’t publish your widget.</p>
      <div className={c.uploadRow}>
        <label className={c.upload} aria-disabled={!ready || busy}><Upload size={15}/>{busy ? "Sharing…" : brand.logo ? "Replace & share" : "Upload & share"}
          <input type="file" aria-describedby="logo-notice" disabled={busy || !ready} accept="image/png,image/jpeg,image/webp" aria-label="Upload logo" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}/>
        </label>
        {brand.logo && <button type="button" aria-label="Remove logo from preview" title="Remove from preview" disabled={busy} onClick={() => { update({ logo: undefined }); setShared(""); setError(""); }}><X size={16}/></button>}
        <small>PNG, JPEG or WebP · 2 MB</small>
      </div>
      {!ready && <small>Complete the brand, button and transfer fields to upload.</small>}
      {error && <p role="alert">{error} {canRetry && brand.logo && ready && <button type="button" className={c.retry} onClick={() => void upload()}>Retry</button>}</p>}
      <p role="status">{shared && "Setup shared for " + shared + ". We’ll follow up by email."}</p>
    </div>
  </fieldset>;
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
    name: contact.company.slice(0,40), link: "", label: "Compare transfers", accent: accents[0],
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
      <h1>Widget library</h1>
      <p>Choose a design for your site. Change a transfer once to update every preview.</p>
    </header>
    <nav aria-label="Jump to a widget" className={c.index}>
      {order.map(layout => {
        const Icon = layoutIcons[layout];
        return <a href={"#widget-" + layout} key={layout} onClick={() => change({ layout })}><Icon size={17} aria-hidden/>{designs[layout].name}</a>;
      })}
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
    {config.brand && <BrandSettings config={config} email={contact.email} brand={config.brand} update={updateBrand} busy={busy} setBusy={setBusy}/>}
    <div>
      {order.map((layout, i) => {
        const draft = { ...config, layout };
        const design = designs[layout];
        const size = widgetSize(draft);
        const published = business && widgets.some(item => sameWidget(item.config, draft));
        const title = "widget-title-" + layout;
        return <section className={c.entry} data-wide={layout === "tape" || layout === "ticker"} key={layout} id={"widget-" + layout} aria-labelledby={title} tabIndex={-1}>
          <div className={c.info}>
            <div className={c.kicker}><span>{String(i + 1).padStart(2,"0")}</span>{design.placement}</div>
            <h2 id={title}>{design.name}</h2>
            <p>{design.hint}</p>
            {layout === "calculator" && <div className={w.switcher} role="group" aria-label="Converter layout">
              <button type="button" aria-pressed={config.orientation !== "horizontal"} onClick={() => change({ orientation: "vertical" })}>Vertical</button>
              <button type="button" aria-pressed={config.orientation === "horizontal"} onClick={() => change({ orientation: "horizontal" })}>Horizontal</button>
            </div>}
            {(layout === "ticker" || layout === "tape") && <div className={c.transfer}><RoutePicker value={config} onChange={change}/></div>}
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
