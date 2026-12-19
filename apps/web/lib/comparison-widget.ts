import { z } from "zod";
import { defaultRoute, validRoute } from "./fx-insights";

export const layouts = ["list", "tape", "calculator", "gaps", "compare", "cost", "recurring", "ticker", "chart"] as const;
export type WidgetLayout = typeof layouts[number];
export const designs = {
  chart: {
    name: "Exchange rate chart", width: 480, height: 710,
    hint: "Let readers explore a currency pair over a week, a month, three months or a year. Daily market rates exclude provider fees.",
    placement: "Currency guides and market reports",
    instruction: "Keep both currency selectors, the time ranges, the daily market rate source and the comparison link visible.",
  },
  list: {
    name: "Provider list", width: 480, height: 544, hint: "Help visitors shortlist providers. Show up to three offers for one transfer, with the estimated payout and the source of each price.",
    placement: "Remittance guides",
    instruction: "Place the list in the main content column so visitors can compare providers and estimated payouts side by side.",
  },
  tape: {
    name: "Payout ticker", width: 1200, height: 156,
    hint: "Compare up to six estimated payouts after fees. Green means above the median shown and red means below. Switch between basis points and percent. 100 bps equals 1%.",
    placement: "News sites, FX dashboards and finance apps",
    instruction: "Show the route, unit switch and pause control. Explain that the arrows compare payouts with the current median for this transfer. They do not measure movement over time.",
  },
  calculator: {
    name: "Currency converter", width: 480, height: 560, hint: "Let visitors change the amount, switch providers and see the effective rate after fees alongside the amount that arrives.",
    placement: "Checkout and invoices",
    instruction: "Show Railor’s after-fee payout near the transfer amount. Leave both currency selectors, the provider choice and the swap control accessible.",
  },
  compare: {
    name: "Side by side", width: 600, height: 660, hint: "Put two offers next to each other. Visitors can compare fees, exchange rates and the difference in the recipient’s currency.",
    placement: "Provider reviews",
    instruction: "Give the two offers the main content column. Allow the widget to stack them on narrow screens and keep the payout difference visible.",
  },
  gaps: {
    name: "Payout gaps", width: 650, height: 760,
    hint: "Rank up to five offers by the amount that arrives. Each row shows how much the recipient would give up compared with the highest payout shown.",
    placement: "Comparison pages",
    instruction: "Keep each provider’s payout and difference from the highest displayed offer together, including the currency and estimate notice.",
  },
  cost: {
    name: "Cost breakdown", width: 480, height: 630,
    hint: "Show the difference between the mid-market value and the provider’s payout. Visitors can check how much of the transfer reaches the recipient.",
    placement: "Fee explainers",
    instruction: "Retain the provider selector, the mid-market comparison and the net payout. The provider fee is already reflected in the payout.",
  },
  recurring: {
    name: "Recurring payouts", width: 520, height: 685,
    hint: "Compare the totals for 3, 6 or 12 equal transfers. Visitors can see how a small difference per payment adds up over time.",
    placement: "Freelancer and payroll tools",
    instruction: "Keep the transfer count selector and constant-price assumption visible. Explain that future rates and fees may change.",
  },
  ticker: {
    name: "Provider carousel", width: 1120, height: 366,
    hint: "Enter a tuition fee, hospital bill or invoice in the receiving currency. Compare what each provider could deliver and see any shortfall or surplus.",
    placement: "College portals, hospital payments and supplier invoices",
    instruction: "Keep the optional amount due, estimated payouts, fees and carousel controls visible. Enter only an amount. The widget checks the bill locally and never requests a student or patient identifier.",
  },
} as const;

export const accents = ["#2357C6", "#087562", "#7336B0", "#A43716", "#211B17"] as const;
export const brandLink = z.string().max(1024).url().refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
});
export const widgetBrand = z.object({
  name: z.string().trim().min(1).max(40),
  link: brandLink,
  label: z.string().trim().min(1).max(32),
  accent: z.enum(accents),
  logo: z.string().max(48000).regex(/^data:image\/(?:png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/).optional(),
});
export type WidgetBrand = z.infer<typeof widgetBrand>;

export const widgetConfig = z.object({
  brand: widgetBrand.optional(),
  profile: z.enum(["personal","business"]).default("personal"),
  from: z.string(), to: z.string(), amount: z.number(), theme: z.enum(["light", "dark"]),
  orientation: z.enum(["vertical", "horizontal"]).optional(),
  // Continue to resolve widget URLs saved before the redesign.
  layout: z.preprocess(value => value === "spotlight" ? "calculator" : value === "breakdown" ? "compare" : value,
    z.enum(layouts).default("list")),
}).refine(validRoute).transform(({ orientation, ...base }) => ({
  ...base,
  ...(base.layout === "calculator" && orientation && { orientation }),
}));

export type WidgetConfig = z.infer<typeof widgetConfig>;
export type PublishedWidget = { id: string; config: WidgetConfig };

// A converter link opens a draft only. Publishing still requires an explicit action.
export function widgetStartingConfig(params: Record<string, string | string[] | undefined>): WidgetConfig {
  const layout = params.layout === "converter" ? "calculator" : layouts.find(item => item === params.layout) ?? "list";
  const profile = params.profile === "business" ? "business" : "personal";
  const base = {
    layout, profile, theme: params.theme === "dark" ? "dark" : "light",
    ...(layout === "calculator" && params.orientation === "horizontal" && { orientation: "horizontal" as const }),
  } as const;
  const config = widgetConfig.safeParse({
    ...base, from: params.from, to: params.to,
    amount: params.amount === undefined ? defaultRoute.amount : typeof params.amount === "string" ? Number(params.amount) : NaN,
  });
  return config.success ? config.data : { ...base, ...defaultRoute };
}

/** Only public draft fields travel through the sign-in URL. */
export function widgetDraftQuery({ from, to, amount, profile, layout, theme, orientation }: WidgetConfig) {
  const params = new URLSearchParams({ layout, from, to, amount: String(amount), profile, theme });
  if (layout === "calculator" && orientation === "horizontal") params.set("orientation", orientation);
  return params.toString();
}

export function widgetSummary(c: WidgetConfig) {
  const route = c.profile + " transfers starting at " + c.amount + " " + c.from + " → " + c.to;
  return c.layout === "calculator" && c.orientation === "horizontal" ? route + " · horizontal layout" : route;
}

export function sameWidget(a: WidgetConfig, b: WidgetConfig) {
  return a.brand?.name.trim() === b.brand?.name.trim() && a.brand?.link === b.brand?.link && a.brand?.logo === b.brand?.logo &&
    a.brand?.label.trim() === b.brand?.label.trim() && a.brand?.accent === b.brand?.accent && a.layout === b.layout && a.theme === b.theme && a.profile === b.profile &&
    a.from === b.from && a.to === b.to && a.amount === b.amount &&
    (a.layout !== "calculator" || (a.orientation ?? "vertical") === (b.orientation ?? "vertical"));
}

export function widgetSize(config: WidgetConfig) {
  const { width, height } = designs[config.layout];
  return { width: config.layout === "calculator" && config.orientation === "horizontal" ? 820 : width, height };
}

function frame(origin: string, config: WidgetConfig, id: string) {
  const title = config.layout === "chart" ? "Exchange rate history" : "Compare transfer payouts";
  return { ...widgetSize(config), title, src: new URL("/embed/compare/" + encodeURIComponent(id), origin).href };
}

export function widgetEmbed(origin: string, config: WidgetConfig, id: string) {
  if (!z.string().uuid().safeParse(id).success) throw new Error("Publish the widget before generating embed code.");
  const { src, title, width, height } = frame(origin, config, id);
  return [
    "<iframe",
    '  title="' + title + '"',
    '  src="' + src + '"',
    '  width="' + width + '" height="' + height + '"',
    '  style="display:block;width:100%;max-width:' + width + 'px;border:0;margin:0 auto"',
    '  loading="lazy"',
    '  referrerpolicy="no-referrer"',
    "></iframe>",
  ].join("\n");
}

export function widgetPrompt(origin: string, config: WidgetConfig, id?: string) {
  const design = designs[config.layout];
  const { width, height, title, src } = frame(origin, config, id ?? "");
  return [
    `Embed Railor’s ${design.name} widget as a reusable component. Use the app’s existing styles for the surrounding page only. ${design.instruction}`,
    `Use the ${config.theme} theme for ${widgetSummary(config)}.`,
    ...(config.brand ? ["The hosted widget contains the approved branding and destination link. Keep both inside the frame."] : []),
    id ? `Load the published widget in an iframe using this exact URL\n${src}\nRailor renders the entire design and pricing inside the frame. Do not recreate the UI, fetch prices separately or change the URL.`
      : `Before implementing, ask me to publish this design and share the updated prompt from ${new URL("/app/developers/widget", origin).href}. Wait for the published URL.`,
    `Use a centered borderless block iframe with width 100%, max-width ${width}px and height ${height}px. Set the title to “${title}”, loading to “lazy” and referrerPolicy to “no-referrer”. Preserve scrolling for larger text and keep the source and notices visible.`,
    "Verify keyboard navigation and widget controls at 320px and desktop widths. Use Railor’s hosted prices without adding credentials or storing quotes.",
  ].join("\n\n");
}

export function widgetSkill(origin: string, config: WidgetConfig, id?: string) {
  return [
    "---", "name: railor-comparison-widget",
    "description: Install or update the Railor transfer comparison widget in a web app using its published URL and selected display settings.",
    "---", "", "# Railor " + designs[config.layout].name + " widget", "",
    widgetPrompt(origin, config, id), "",
    "## Updating an existing integration", "",
    "The published URL determines the design and defaults. Request the new URL when settings change. Verify the replacement before removing the previous integration. Leave publication and billing to the workspace owner.", "",
  ].join("\n");
}
