import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { ConverterResult } from "./converter-result";

const compress = promisify(gzip);

// Keep every quote and its evidence available immediately. Compact only the
// auxiliary directory, falling back to the plain transport on encoding failure.
export async function packConverter(prices: ConverterResult): Promise<ConverterResult> {
  const { candidateDirectory, ...quote } = prices;
  if (!candidateDirectory) return prices;
  const packed = await compress(candidateDirectory, { level: 3 }).catch(() => null);
  return packed ? { ...quote, directoryGzip: packed.toString("base64") } : prices;
}
