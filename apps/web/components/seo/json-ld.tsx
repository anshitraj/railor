import { jsonLdScript } from "../../lib/guides/schema";

/**
 * Structured data as JSON-LD. It is a data block, not executable script, so the
 * nonce-based CSP doesn't apply to it. "<" is escaped so content can never end the tag.
 */
export function JsonLd({ data }: { data: unknown | readonly unknown[] }) {
  const blocks = Array.isArray(data) ? data : [data];
  return <>{blocks.map((block, index) => <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(block) }} />)}</>;
}
