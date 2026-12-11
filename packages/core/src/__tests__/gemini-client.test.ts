import { afterEach, describe, expect, it, vi } from "vitest";

const calls: Array<{ options: Record<string, unknown>; model?: string }> = [];
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models: { generateContent: (params: { model: string }) => Promise<void> };
    constructor(options: Record<string, unknown>) {
      const entry: (typeof calls)[number] = { options };
      calls.push(entry);
      this.models = { generateContent: async (params) => { entry.model = params.model; } };
    }
  },
}));

const { geminiClient, geminiConfigured, geminiModelId } = await import("../gemini-client.js");

const env = (values: Record<string, string>) => {
  for (const name of ["GEMINI_API_KEY", "GOOGLE_API_KEY", "VERTEX_API_KEY", "GOOGLE_GENAI_USE_VERTEXAI", "GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_LOCATION"]) vi.stubEnv(name, values[name] ?? "");
};

afterEach(() => {
  vi.unstubAllEnvs();
  calls.length = 0;
});

describe("which Gemini service is used", () => {
  it("uses the Gemini API key and leaves model names alone by default", async () => {
    env({ GEMINI_API_KEY: "studio-key" });
    await geminiClient()!.models.generateContent({ model: "gemini-flash-latest", contents: "hi" });
    expect(calls[0]).toMatchObject({ options: { apiKey: "studio-key" }, model: "gemini-flash-latest" });
    expect(calls[0]!.options.vertexai).toBeUndefined();
  });

  it("goes to Vertex with the machine's own account when switched on, even if an old key is still set", async () => {
    env({ GEMINI_API_KEY: "studio-key", GOOGLE_GENAI_USE_VERTEXAI: "true", GOOGLE_CLOUD_PROJECT: "demo-project" });
    await geminiClient()!.models.generateContent({ model: "gemini-flash-latest", contents: "hi" });
    expect(calls[0]).toMatchObject({ options: { vertexai: true, project: "demo-project", location: "global" }, model: "gemini-3.8-flash" });
    expect(calls[0]!.options.apiKey).toBeUndefined();
  });

  it("signs in to Vertex with a Vertex key when one is set", () => {
    env({ GOOGLE_GENAI_USE_VERTEXAI: "true", VERTEX_API_KEY: "vertex-key" });
    geminiClient();
    expect(calls[0]!.options).toMatchObject({ vertexai: true, apiKey: "vertex-key" });
    expect(calls[0]!.options.project).toBeUndefined();
  });

  it("renames only what Vertex does not have", () => {
    env({ GOOGLE_GENAI_USE_VERTEXAI: "true" });
    expect([geminiModelId("gemini-pro-latest"), geminiModelId("gemini-4-neon")]).toEqual(["gemini-3.1-pro-preview", "gemini-4-neon"]);
  });

  it("says nothing is set up without a key or the Vertex switch", () => {
    env({});
    expect(geminiConfigured()).toBe(false);
    expect(geminiClient()).toBeNull();
  });
});

describe("a model this account may not use", () => {
  it("falls through to the next one, while other refusals still surface", async () => {
    const { withFrontierModel } = await import("../frontier-model.js");
    const refusal = { status: 403, message: "Access requires an eligible paid billing account in a supported region, subject to our terms and policies." };
    const answered = await withFrontierModel(async (model) => {
      if (model === "gemini-4-neon") throw refusal;
      return "ok";
    }, ["gemini-4-neon", "gemini-3.1-pro-preview"]);
    expect(answered).toEqual({ value: "ok", model: "gemini-3.1-pro-preview" });
    await expect(withFrontierModel(async () => { throw { status: 403, message: "Permission denied on project" }; }, ["a", "b"])).rejects.toMatchObject({ status: 403 });
  });
});
