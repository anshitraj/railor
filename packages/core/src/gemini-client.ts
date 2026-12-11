/**
 * One place that decides how Railor reaches Gemini.
 *
 * GOOGLE_GENAI_USE_VERTEXAI=true sends every call to Vertex AI: billed as
 * ordinary Google Cloud usage, so the Gemini API's monthly spend cap does not
 * stop it. Vertex signs in with VERTEX_API_KEY when one is set, and otherwise
 * with the service account of the machine it runs on (no key to leak or
 * rotate). Without the flag, calls go to the Gemini API with GEMINI_API_KEY.
 */
import { GoogleGenAI, type GoogleGenAIOptions } from "@google/genai";

export const vertexEnabled = () => process.env.GOOGLE_GENAI_USE_VERTEXAI?.trim().toLowerCase() === "true";
export const vertexApiKey = () => process.env.VERTEX_API_KEY?.trim() || undefined;
export const geminiApiKey = () => (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)?.trim() || undefined;
export const geminiConfigured = () => vertexEnabled() || Boolean(geminiApiKey());

/** The "-latest" names exist only on the Gemini API; Vertex answers 404 to them. */
const VERTEX_NAMES: Record<string, string> = {
  "gemini-flash-latest": "gemini-3.8-flash",
  "gemini-pro-latest": "gemini-3.1-pro-preview",
};

export const geminiModelId = (model: string) => (vertexEnabled() ? (VERTEX_NAMES[model] ?? model) : model);

/** An SDK client for whichever service is switched on; null when neither is set up. */
export function geminiClient(httpOptions?: GoogleGenAIOptions["httpOptions"]): GoogleGenAI | null {
  if (!vertexEnabled()) {
    const apiKey = geminiApiKey();
    return apiKey ? new GoogleGenAI({ apiKey, httpOptions }) : null;
  }
  const apiKey = vertexApiKey();
  const client = new GoogleGenAI(
    apiKey
      ? { vertexai: true, apiKey, httpOptions }
      : { vertexai: true, project: process.env.GOOGLE_CLOUD_PROJECT, location: process.env.GOOGLE_CLOUD_LOCATION || "global", httpOptions },
  );
  const generate = client.models.generateContent.bind(client.models);
  client.models.generateContent = (params) => generate({ ...params, model: geminiModelId(params.model) });
  return client;
}
