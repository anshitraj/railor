import "server-only";
import type { PriceCheckInput, PriceRow } from "@railor/core";
import type { Browser, Page } from "playwright-core";
import { asiaExtraBrowserQuotes, transferExtraBrowserQuotes, westQuotes, eastQuotes, boardQuotes, ukQuotes,
  australianQuotes, pangeaOffer, sonaliQuotes } from "@railor/core/guest-calculators";

async function additionalSources(input: PriceCheckInput, now: Date, newPage?:()=>Promise<Page>) {
  const groups=await Promise.allSettled([
    eastQuotes(input,now,fetch,newPage),
    boardQuotes(input,now,fetch,newPage),
    westQuotes(input,now,fetch,newPage),
    sonaliQuotes(input,now,fetch),
  ]);
  return groups.flatMap(group=>group.status==="fulfilled"?group.value:[]);
}

export const publicPages = (input:PriceCheckInput,now:Date) => additionalSources(input,now);

/** Scheduler only. Callers cannot supply a URL, browser profile or credentials. */
export async function scheduledCalculators(input: PriceCheckInput, now: Date): Promise<PriceRow[]> {
  const endpoint = process.env.RAILOR_PRICING_BROWSER_WS?.trim();
  if (!endpoint) return publicPages(input,now);
  let connection: Promise<Browser> | undefined;
  let expired = false;
  const newPage = async (): Promise<Page> => {
    if (expired) throw new Error("Calculator deadline exceeded");
    const { chromium } = await import("playwright-core");
    if (expired) throw new Error("Calculator deadline exceeded");
    connection ??= chromium.connect(endpoint, { timeout: 5_000 });
    const browser = await connection;
    const page = await browser.newPage({ acceptDownloads: false, serviceWorkers: "block" });
    page.setDefaultTimeout(8_000);
    page.setDefaultNavigationTimeout(15_000);
    return page;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const results = Promise.allSettled([
      asiaExtraBrowserQuotes(input, now, newPage),
      transferExtraBrowserQuotes(input, now, newPage),
      ukQuotes(input, now, newPage),
      australianQuotes(input, now, newPage),
      pangeaOffer(input, now, newPage),
      additionalSources(input,now,newPage),
    ]).then(groups => groups.flatMap(group => group.status === "fulfilled" ? group.value : []));
    return await Promise.race([results, new Promise<PriceRow[]>(resolve => {
      timer = setTimeout(() => resolve([]), 35_000);
    })]);
  } finally {
    expired = true;
    clearTimeout(timer);
    // Closing a connected client disconnects it and cleans up its isolated contexts.
    await connection?.then(browser => browser.close()).catch(() => undefined);
  }
}
