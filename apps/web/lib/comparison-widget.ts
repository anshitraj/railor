import { z } from "zod";
import { defaultRoute, validRoute } from "./fx-insights";

export const layouts = ["list", "calculator", "compare"] as const;
export type WidgetLayout = typeof layouts[number];
export const designs = {
  list: {
    name: "List", width: 480, height: 544, hint: "Compare payouts at a glance",
    instruction: "Place the list in the main content column so visitors can compare providers and estimated payouts side by side.",
  },
  calculator: {
    name: "Calculator", width: 480, height: 530, hint: "Compare transfer payouts after fees",
    instruction: "Place the calculator near the transfer amount or checkout summary. Leave both currency selectors and the swap control accessible.",
  },
  compare: {
    name: "Side by side", width: 600, height: 660, hint: "See the difference between two offers",
    instruction: "Give the two offers the main content column. Allow the widget to stack them on narrow screens and keep the payout difference visible.",
  },
} as const;

export const widgetConfig = z.object({
  profile: z.enum(["personal","business"]).default("personal"),
  from: z.string(), to: z.string(), amount: z.number(), theme: z.enum(["light", "dark"]),
  // Continue to resolve widget URLs saved before the redesign.
  layout: z.preprocess(value => value === "spotlight" ? "calculator" : value === "breakdown" ? "compare" : value,
    z.enum(layouts).default("list")),
}).refine(validRoute);

export type WidgetConfig = z.infer<typeof widgetConfig>;
export type PublishedWidget = { id: string; config: WidgetConfig };

// A converter link opens a draft only. Publishing still requires an explicit action.
export function widgetStartingConfig(params: Record<string, string | string[] | undefined>): WidgetConfig {
  const layout = params.layout === "calculator" ? "calculator" : "list";
  const profile = params.profile === "business" ? "business" : "personal";
  const base = { layout, profile, theme: "light" } as const;
  const config = widgetConfig.safeParse({
    ...base, from: params.from, to: params.to,
    amount: typeof params.amount === "string" ? Number(params.amount) : NaN,
  });
  return config.success ? config.data : { ...base, ...defaultRoute };
}

export function widgetPrompt(origin: string, config: WidgetConfig, id?: string) {
  const design = designs[config.layout];
  const url = new URL(id ? "/embed/compare/" + encodeURIComponent(id) : "/app/developers/widget", origin);
  return [
    `Embed Railor’s ${design.name} widget as a reusable component. Use the app’s existing styles for the surrounding page only. ${design.instruction}`,
    `Use the ${config.theme} theme for ${config.profile} transfers starting at ${config.amount} ${config.from} → ${config.to}.`,
    id ? `Load the published widget in an iframe using this exact URL\n${url.href}\nRailor renders the entire design and pricing inside the frame. Do not recreate the UI, fetch prices separately or change the URL.`
      : `Before implementing, ask me to publish this design and share the updated prompt from ${url.href}. Wait for the published URL.`,
    `Use a borderless block iframe with width 100%, max-width ${design.width}px and height ${design.height}px. Set the title to “Compare transfer payouts with Railor”, loading to “lazy” and referrerPolicy to “no-referrer”. Preserve scrolling for larger text and keep the estimate notice visible.`,
    "Verify keyboard navigation, amount changes and currency selection at 320px and desktop widths. Use Railor’s hosted prices without adding credentials or storing quotes.",
  ].join("\n\n");
}

export function widgetSkill(origin: string, config: WidgetConfig, id?: string) {
  return [
    "---", "name: railor-comparison-widget",
    "description: Install or update the Railor comparison widget in a web app using its published URL and selected transfer settings.",
    "---", "", "# Railor " + designs[config.layout].name + " widget", "",
    widgetPrompt(origin, config, id), "",
    "## Updating an existing integration", "",
    "The published URL determines the design and defaults. Request the new URL when settings change. Verify the replacement before removing the previous integration. Leave publication and billing to the workspace owner.", "",
  ].join("\n");
}
