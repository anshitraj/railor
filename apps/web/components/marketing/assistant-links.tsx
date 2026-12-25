import { ArrowUpRight } from "lucide-react";

const QUESTION = encodeURIComponent("Using https://www.railor.xyz/llms.txt, explain what Railor does, how it compares the fees, exchange rates and payouts of money transfer providers, and how I can use it.");

const ASSISTANTS = [
  ["Claude", "claude", "https://claude.ai/new?q="],
  ["ChatGPT", "chatgpt", "https://chatgpt.com/?q="],
  ["Gemini", "gemini-color", "https://gemini.google.com/app?q="],
  ["Perplexity", "perplexity-color", "https://www.perplexity.ai/search?q="],
] as const;

/** Opens an assistant with one fixed question about Railor. The home page and the footer style it themselves. */
export function AssistantLinks({ className }: { className?: string }) {
  return (
    <div className={className} role="group" aria-label="Ask an assistant about Railor">
      <p>Ask an assistant about Railor</p>
      <div>
        {ASSISTANTS.map(([name, icon, url]) => (
          <a key={name} href={url + QUESTION} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG logo */}
            <img src={`/brand/technology/${icon}.svg`} width="18" height="18" loading="lazy" alt="" />
            {name}<ArrowUpRight size={14} aria-hidden />
          </a>
        ))}
      </div>
    </div>
  );
}
