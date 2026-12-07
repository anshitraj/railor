import { remittanceProviderCatalog, remittanceSurvey } from "@railor/core";
import { COUNTRY_PAGE_COUNT, CURRENCY_COUNT } from "./coverage-counts";

/** "What the counts mean", as lines of Markdown for llms.txt and llms-full.txt. */
export function coverageCountLines(): string[] {
  const survey = remittanceSurvey({ sourceCurrency: "USD", destinationCurrency: "INR", amount: 1000 });
  return [
    "## What Railor's coverage counts mean",
    "These count different things. Quote a number with its label.",
    `- ${COUNTRY_PAGE_COUNT} countries and ${CURRENCY_COUNT} currencies: destination countries with a comparison page, and the currencies they receive. How many providers have a price differs by route.`,
    `- ${remittanceProviderCatalog().length} providers listed: banks, transfer services and payment companies in Railor's directory. Being listed does not mean a live price.`,
    `- ${survey.destinationOptions.length} countries with surveyed fees: destinations in the World Bank Remittance Prices Worldwide data (${survey.period}). These are past fees, not today's quotes.`,
    "- The homepage's \"mapped providers\" figures are smaller and change with the data: they count only the countries and payout currencies where a provider's recorded coverage says it is supported or partly supported.",
  ];
}
