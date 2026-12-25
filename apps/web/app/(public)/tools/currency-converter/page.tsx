import { Converter } from "../../../../components/marketing/tools/converter";
import { TransferQuestions } from "../../../../components/marketing/tools/transfer-questions";
import { conversionQuestions } from "../../../../lib/transfer-questions";
import { defaultRoute, validRoute } from "../../../../lib/fx-insights";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Currency converter with transfer fees",
  description: "Convert currencies and compare what a recipient could receive after provider fees.",
  path: "/tools/currency-converter",
});

export default async function CurrencyConverter({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const candidate = {
    from: typeof params.from === "string" ? params.from.toUpperCase() : defaultRoute.from,
    to: typeof params.to === "string" ? params.to.toUpperCase() : defaultRoute.to,
    amount: typeof params.amount === "string" && /^\d+(?:\.\d{1,2})?$/.test(params.amount) ? Number(params.amount) : defaultRoute.amount,
  };
  const route = validRoute(candidate) ? candidate : defaultRoute;
  return <>
    <Converter key={[route.from, route.to, route.amount].join("-")} initial={route} />
    <TransferQuestions title="Currency conversion and fees" questions={conversionQuestions} />
  </>;
}
