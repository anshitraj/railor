import "server-only";
import { modelUnavailable } from "@railor/core";
import { geminiApiKey, geminiConfigured, geminiModelId, vertexApiKey, vertexEnabled } from "@railor/core";
import { GoogleAuth } from "google-auth-library";

/**
 * A small Gemini REST client for the agent. REST rather than the SDK because
 * Gemini 4 models take thinking levels and thought signatures the bundled SDK
 * version predates, and the agent needs every part of a reply passed back
 * untouched (a function call without its thought signature is rejected).
 *
 * Each role is a chain of models, strongest first: a model the key cannot
 * reach, or one that is out of quota, is skipped and the next one answers.
 */

export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

export interface FunctionCall { id?: string; name: string; args?: Record<string, unknown> }
export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: FunctionCall;
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
}
export interface GeminiContent { role: "user" | "model"; parts: GeminiPart[] }
export interface FunctionDeclaration { name: string; description: string; parameters: Record<string, unknown> }

export interface GenerateRequest {
  system: string;
  contents: GeminiContent[];
  functions?: FunctionDeclaration[];
  /** Restrict the reply to these functions (the model must call one). */
  forceFunctions?: string[];
  /** A JSON Schema the reply must follow. Not combined with functions. */
  json?: Record<string, unknown>;
  thinking?: ThinkingLevel;
  maxOutputTokens?: number;
  signal?: AbortSignal;
  /** How long one model may take before the call fails. Default 150 s. */
  timeoutMs?: number;
}

export interface Usage { input: number; output: number; costUsd: number }
export interface GenerateResult {
  model: string;
  /** The reply's parts, verbatim, to append to the conversation. */
  parts: GeminiPart[];
  text: string;
  calls: FunctionCall[];
  usage: Usage;
}

export type ModelRole = "coordinator" | "worker" | "deep";

const DEFAULT_CHAINS: Record<ModelRole, string[]> = {
  // Google's own split for agent work: a deep model coordinates, a fast one runs the parallel workers.
  coordinator: ["gemini-4-neon", "gemini-4-argon", "gemini-3.1-pro-preview", "gemini-pro-latest", "gemini-flash-latest"],
  worker: ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-flash-latest"],
  // Not Carbon: in tests it took over 140 s to write one answer, and Google positions it for background jobs, not someone waiting.
  deep: ["gemini-4-neon", "gemini-4-argon", "gemini-3.1-pro-preview", "gemini-pro-latest"],
};

const ENV: Record<ModelRole, string> = {
  coordinator: "RAILOR_AGENT_COORDINATOR_MODEL",
  worker: "RAILOR_AGENT_WORKER_MODEL",
  deep: "RAILOR_AGENT_DEEP_MODEL",
};

export function modelChain(role: ModelRole): string[] {
  const configured = process.env[ENV[role]]?.split(",").map((value) => value.trim()).filter(Boolean);
  return configured?.length ? configured : DEFAULT_CHAINS[role];
}

/** USD per million tokens (input, output), Gemini API standard tier. Thinking tokens bill as output. */
const PRICES: Array<[RegExp, number, number]> = [
  [/^gemini-4-(carbon|argon)/, 4, 20],
  [/^gemini-4-neon/, 3, 15],
  [/^gemini-4-hydrogen/, 1.5, 7.5],
  [/pro/, 2, 12],
  [/flash-lite/, 0.1, 0.4],
  // Launch price until 31 Dec 2026; it doubles on 1 Jan 2027.
  [/^gemini-3\.8-flash/, 0.75, 3.75],
  [/flash/, 0.5, 3],
];

export function estimateCost(model: string, input: number, output: number): number {
  const [, inPrice, outPrice] = PRICES.find(([pattern]) => pattern.test(model)) ?? [/./, 2, 12];
  return (input * inPrice + output * outPrice) / 1_000_000;
}

export { geminiConfigured };

let googleAuth: GoogleAuth | undefined;

/** Where one generateContent call goes and how it signs in: the Gemini API, or Vertex AI. */
async function endpoint(model: string): Promise<{ url: string; headers: Record<string, string> }> {
  const id = encodeURIComponent(geminiModelId(model));
  if (!vertexEnabled()) {
    const key = geminiApiKey();
    if (!key) throw new GeminiError("GEMINI_API_KEY is not set.", 401);
    return { url: `https://generativelanguage.googleapis.com/v1beta/models/${id}:generateContent`, headers: { "x-goog-api-key": key } };
  }
  const key = vertexApiKey();
  if (key) return { url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${id}:generateContent`, headers: { "x-goog-api-key": key } };
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  if (!project) throw new GeminiError("GOOGLE_CLOUD_PROJECT is required for Vertex AI.", 401);
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || "global";
  const host = location === "global" ? "aiplatform.googleapis.com" : `${location}-aiplatform.googleapis.com`;
  googleAuth ??= new GoogleAuth({ scopes: "https://www.googleapis.com/auth/cloud-platform" });
  const token = await googleAuth.getAccessToken();
  return { url: `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${id}:generateContent`, headers: { authorization: `Bearer ${token}` } };
}

class GeminiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function generateOnce(model: string, request: GenerateRequest, thinkingOverride?: ThinkingLevel | null): Promise<GenerateResult> {
  const generationConfig: Record<string, unknown> = {};
  const thinking = thinkingOverride === undefined ? request.thinking : thinkingOverride;
  if (thinking) generationConfig.thinkingConfig = { thinkingLevel: thinking };
  if (request.maxOutputTokens) generationConfig.maxOutputTokens = request.maxOutputTokens;
  if (request.json) {
    generationConfig.responseMimeType = "application/json";
    generationConfig.responseJsonSchema = request.json;
  }
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: request.system }] },
    contents: request.contents,
    generationConfig,
  };
  if (request.functions?.length) {
    body.tools = [{ functionDeclarations: request.functions }];
    if (request.forceFunctions?.length) {
      body.toolConfig = { functionCallingConfig: { mode: "ANY", allowedFunctionNames: request.forceFunctions } };
    }
  }
  const { url, headers } = await endpoint(model);
  const timeout = AbortSignal.timeout(Math.max(5_000, request.timeoutMs ?? 150_000));
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: request.signal ? AbortSignal.any([request.signal, timeout]) : timeout,
  });
  const payload = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: Array<{ content?: { parts?: GeminiPart[] }; finishReason?: string }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  };
  if (!response.ok) {
    const msg = payload.error?.message ?? `Gemini answered HTTP ${response.status}`;
    // Some models reject specific thinking levels (e.g. MINIMAL); gracefully retry on the same model with "low" or no thinkingConfig.
    if (response.status === 400 && /thinking[\s_]*level|thinkingConfig/i.test(msg) && thinking !== null) {
      const nextThinking = thinking === "minimal" ? "low" : null;
      return generateOnce(model, request, nextThinking);
    }
    throw new GeminiError(msg, response.status);
  }
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const input = payload.usageMetadata?.promptTokenCount ?? 0;
  const output = (payload.usageMetadata?.candidatesTokenCount ?? 0) + (payload.usageMetadata?.thoughtsTokenCount ?? 0);
  return {
    model,
    parts,
    text: parts.filter((part) => part.text && !part.thought).map((part) => part.text).join("").trim(),
    calls: parts.flatMap((part) => (part.functionCall ? [part.functionCall] : [])),
    usage: { input, output, costUsd: estimateCost(model, input, output) },
  };
}

/** Tries each model of the role's chain until one answers. */
export async function generate(role: ModelRole | string[], request: GenerateRequest): Promise<GenerateResult> {
  const models = Array.isArray(role) ? role : modelChain(role);
  let last: unknown = new Error("No Gemini model is configured.");
  for (const model of models) {
    try {
      return await generateOnce(model, request);
    } catch (error) {
      if (request.signal?.aborted) throw error;
      last = error;
      if (!modelUnavailable(error)) throw error;
    }
  }
  throw last;
}

/**
 * A JSON reply, tolerating fenced blocks, prose around it, or a model that
 * starts an incomplete JSON block and restarts with a clean JSON object later.
 */
export function parseJson<T>(text: string): T | null {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(trimmed) as T; } catch { /* fall through */ }

  // Scan top-level balanced `{ ... }` spans (ignoring braces inside JSON strings) and try the last complete one first.
  const candidates: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!;
    if (inString) {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === "{") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === "}") {
      if (depth > 0) depth -= 1;
      if (depth === 0 && start >= 0) {
        candidates.push(trimmed.slice(start, i + 1));
        start = -1;
      }
    }
  }
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    try { return JSON.parse(candidates[i]!) as T; } catch { /* try previous */ }
  }

  // Final fallback: try each `{` before the last `}`.
  const lastClose = trimmed.lastIndexOf("}");
  if (lastClose <= 0) return null;
  let open = trimmed.indexOf("{");
  while (open >= 0 && open < lastClose) {
    try { return JSON.parse(trimmed.slice(open, lastClose + 1)) as T; } catch { /* advance */ }
    open = trimmed.indexOf("{", open + 1);
  }
  return null;
}
