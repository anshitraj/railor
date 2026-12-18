import { z } from "zod";
import { validRoute } from "./fx-insights";

export const layouts = ["list", "spotlight", "breakdown"] as const;
export type WidgetLayout = typeof layouts[number];
export const designs = {
  list: {
    name: "List", width: 480, height: 544, hint: "Compare payouts at a glance",
    instruction: "Place the list in the main content column so visitors can compare providers and estimated payouts side by side.",
  },
  spotlight: {
    name: "Spotlight", width: 400, height: 562, hint: "One provider at a time",
    instruction: "Place the card beside the main content on desktop and below it on mobile. Keep the provider controls accessible.",
  },
  breakdown: {
    name: "Breakdown", width: 640, height: 610, hint: "Compare fees and rates",
    instruction: "Give the fee and payout table the full content width. Allow the rows to stack on smaller screens.",
  },
} as const;

export const widgetConfig = z.object({
  profile: z.enum(["personal","business"]).default("personal"),
  from: z.string(), to: z.string(), amount: z.number(), theme: z.enum(["light", "dark"]),
  layout: z.enum(layouts).default("list"),
}).refine(validRoute);

export type WidgetConfig = z.infer<typeof widgetConfig>;
export type PublishedWidget = { id: string; config: WidgetConfig };

export function widgetPrompt(origin: string, config: WidgetConfig, id?: string) {
  const design = designs[config.layout];
  const url = new URL(id ? "/embed/compare/" + encodeURIComponent(id) : "/app/developers/widget", origin);
  return [
    `Integrate Railor’s ${design.name} widget into the app as a reusable component. Match the existing layout, spacing and typography. ${design.instruction}`,
    `Use the ${config.theme} theme for ${config.profile} transfers starting at ${config.amount} ${config.from} → ${config.to}.`,
    id ? `Load the published widget in an iframe using this exact URL\n${url.href}`
      : `Before implementing, ask me to publish this design and share the updated prompt from ${url.href}. Wait for the published URL.`,
    `Set the frame to 100% width, up to ${design.width}px wide and ${design.height}px high. Use the title “Compare transfer payouts with Railor”, lazy loading and a no-referrer policy. Keep the estimate notice visible.`,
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
