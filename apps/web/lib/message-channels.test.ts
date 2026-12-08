import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import { createHmac, randomUUID } from "node:crypto";
import type { PriceRow } from "@railor/core";

const state = vi.hoisted(() => ({ db: null as any, rows: [] as PriceRow[], mail: [] as any[], calls: [] as Array<{ url: string; body: any }>, telegramError: null as null | { error_code: number; description: string }, whatsappDown: false }));
vi.mock("server-only", () => ({}));
vi.mock("@railor/database", async (original) => ({ ...await original<typeof import("@railor/database")>(), getDb: async () => state.db, ensureMigrated: async () => undefined }));
vi.mock("./pricing", () => ({
  runPriceCheck: vi.fn(async () => ({ rows: state.rows, reference: { rate: 93, source: "Test", observedAt: "2026-11-24T00:00:00Z" } })),
  resolvePriceInput: vi.fn(async (params: Record<string, string>) => ({ from: params.from, to: params.to, amount: Number(params.amount), market: false, context: { profile: "freelancer", country: "IN", direction: "receive", purpose: "services", paymentMethod: "local_bank" } })),
}));
vi.mock("./mail", () => ({ smtpConfigured: () => true, sendMail: vi.fn(async (message: unknown) => { state.mail.push(message); return { sent: true }; }) }));
vi.mock("./security", () => ({ appOrigin: () => "https://www.railor.xyz" }));
vi.mock("./emails/rate-chart", () => ({ renderRateChart: vi.fn(async () => Buffer.from("png")) }));
vi.mock("./rate-history", () => ({ loadRateHistory: vi.fn(async () => ({ source: "Test", points: [] })) }));

process.env.TELEGRAM_BOT_TOKEN = "123:test-token";
process.env.WHATSAPP_ACCESS_TOKEN = "test-access";
process.env.WHATSAPP_PHONE_NUMBER_ID = "1000";
process.env.WHATSAPP_APP_SECRET = "test-secret";
process.env.WHATSAPP_VERIFY_TOKEN = "test-verify";

vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
  state.calls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
  if (String(url).includes("api.telegram.org") && state.telegramError) return Response.json({ ok: false, ...state.telegramError }, { status: 403 });
  if (String(url).includes("graph.facebook.com") && state.whatsappDown) return Response.json({ error: { code: 1 } }, { status: 500 });
  return Response.json({ ok: true, result: {} });
}));

const database = await import("@railor/database");
const messaging = await import("./messaging");
const channels = await import("./message-channels");
const alerts = await import("./rate-alerts");
const wallet = await import("./wallet");
const telegramRoute = await import("../app/api/webhooks/telegram/route");
const whatsappRoute = await import("../app/api/webhooks/whatsapp/route");
const client = new PGlite();

beforeAll(async () => {
  state.db = drizzle(client, { schema: database.schema });
  await migrate(state.db, { migrationsFolder: path.resolve("../../packages/database/drizzle") });
}, 30000);
afterAll(async () => { await client.close(); vi.unstubAllGlobals(); });
beforeEach(async () => {
  state.rows = []; state.mail = []; state.calls = []; state.telegramError = null; state.whatsappDown = false;
  await state.db.update(database.rateAlerts).set({ active: false });
});

async function person(plan: "free" | "plus") {
  const [org] = await state.db.insert(database.organizations).values({ name: "Chats", slug: `chats-${randomUUID().slice(0, 8)}` }).returning();
  const [user] = await state.db.insert(database.users).values({ email: `priya.${randomUUID().slice(0, 8)}@test.invalid` }).returning();
  const [saved] = await state.db.insert(database.savedSearches).values({ organizationId: org.id, createdBy: user.id, input: "USD → INR", query: { kind: "price_pair", from: "USD", to: "INR", amount: 1000 } }).returning();
  if (plan === "plus") await state.db.insert(database.organizationEntitlements).values({ organizationId: org.id, plan, validUntil: new Date(Date.now() + 40 * 86_400_000) });
  return { workspace: { organizationId: org.id as string, userId: user.id as string }, savedId: saved.id as string };
}

const row = (recipientAmount: number): PriceRow => ({
  providerSlug: "wise", providerName: "Wise", basis: "published", recipientAmount, feeAmount: 1, feeCurrency: "USD",
  rate: 93, totalCostPct: 0.5, partial: false, delivery: null, observedAt: "2026-11-24T00:00:00Z", source: { label: "Wise" }, notes: [],
});

const telegramUpdate = (text: string, chatId: number, secret = messaging.telegramWebhookSecret()) =>
  telegramRoute.POST(new Request("https://www.railor.xyz/api/webhooks/telegram", { method: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: JSON.stringify({ message: { text, chat: { id: chatId, type: "private" } } }) }));

function whatsappUpdate(message: Record<string, unknown>, secret = "test-secret") {
  const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [message] } }] }] });
  return whatsappRoute.POST(new Request("https://www.railor.xyz/api/webhooks/whatsapp", { method: "POST", headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}` }, body }));
}

describe("connect links", () => {
  const user = "3f2b6a10-9c1d-4e57-8a42-0b6f1d9e7c33";

  it("names the account that asked, for that channel only, for half an hour", () => {
    const token = messaging.createLinkToken("telegram", user)!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{48}$/);
    expect(messaging.readLinkToken("telegram", token)).toBe(user);
    expect(messaging.readLinkToken("whatsapp", token)).toBeNull();
    expect(messaging.readLinkToken("telegram", token, Date.now() + 31 * 60_000)).toBeNull();
    expect(messaging.readLinkToken("telegram", `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`)).toBeNull();
  });
});

describe("connecting from the chat", () => {
  it("connects Telegram with the code, and /stop disconnects", async () => {
    const { workspace } = await person("plus");
    await telegramUpdate(`/start ${messaging.createLinkToken("telegram", workspace.userId)}`, 5551);
    expect(await channels.connectedChannels(workspace.userId)).toEqual([{ channel: "telegram", address: "5551" }]);
    expect(state.calls.at(-1)!.body.text).toMatch(/^Connected to Railor \(pr•••@test\.invalid\)/);
    await telegramUpdate("/stop", 5551);
    expect(await channels.connectedChannels(workspace.userId)).toEqual([]);
  });

  it("ignores calls without Telegram's secret, and codes it didn't make", async () => {
    const { workspace } = await person("plus");
    expect((await telegramUpdate(`/start ${messaging.createLinkToken("telegram", workspace.userId)}`, 5552, "guess")).status).toBe(403);
    await telegramUpdate(`/start ${"A".repeat(48)}`, 5552);
    expect(await channels.connectedChannels(workspace.userId)).toEqual([]);
  });

  it("connects WhatsApp by number or by hidden-number id, and only when Meta signed the call", async () => {
    const first = await person("plus");
    const hidden = await person("plus");
    expect((await whatsappUpdate({ from: "919800000001", text: { body: "stop" } }, "wrong")).status).toBe(403);
    await whatsappUpdate({ from: "919800000001", text: { body: `Connect Railor ${messaging.createLinkToken("whatsapp", first.workspace.userId)}` } });
    await whatsappUpdate({ from_user_id: "IN.1349120865530", text: { body: `Connect Railor ${messaging.createLinkToken("whatsapp", hidden.workspace.userId)}` } });
    expect(await channels.connectedChannels(first.workspace.userId)).toEqual([{ channel: "whatsapp", address: "919800000001" }]);
    expect(await channels.connectedChannels(hidden.workspace.userId)).toEqual([{ channel: "whatsapp", address: "IN.1349120865530" }]);
    expect(state.calls.at(-1)!.body).toMatchObject({ recipient: "IN.1349120865530", type: "text" });
  });

  it("verifies the webhook only for the right token", async () => {
    const ask = (token: string) => whatsappRoute.GET(new Request(`https://www.railor.xyz/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=42`));
    expect(await (await ask("test-verify")).text()).toBe("42");
    expect((await ask("nope")).status).toBe(403);
  });
});

describe("telling someone their rate arrived", () => {
  const whatsappCalls = () => state.calls.filter((call) => call.url.includes("graph.facebook.com"));
  const charges = async (organizationId: string) => (await wallet.listWalletEntries(organizationId, "all")).filter((entry) => entry.kind === "usage").map((entry) => [entry.label, entry.amountCents]);

  async function targetMet(plan: "free" | "plus", funded = true) {
    const { workspace, savedId } = await person(plan);
    if (funded) await wallet.ensureWallet(workspace.organizationId, workspace.userId);
    await channels.connectChannel(workspace.userId, "telegram", `t-${workspace.userId}`);
    await channels.connectChannel(workspace.userId, "whatsapp", "919800000002");
    state.rows = [row(93_000)];
    expect(await alerts.setRateAlert(workspace, savedId, { frequency: null, targetRate: 95 })).toMatchObject({ ok: true });
    state.rows = [row(95_200)];
    state.calls = []; state.mail = [];
    return workspace;
  }

  it("sends a Personal workspace the email, a Telegram message and the WhatsApp template, once", async () => {
    const workspace = await targetMet("plus");
    expect(await alerts.checkRateAlerts()).toMatchObject({ updates: 1, messages: 2, failedMessages: 0 });
    const telegram = state.calls.find((call) => call.url.includes("api.telegram.org"))!.body;
    expect(telegram.text).toContain("USD to INR is now 95.2");
    expect(telegram.reply_markup.inline_keyboard[0][0].url).toBe("https://www.railor.xyz/go/wise?from=USD&to=INR&amount=1000");
    const whatsapp = state.calls.find((call) => call.url.includes("graph.facebook.com"))!.body;
    expect(whatsapp).toMatchObject({ to: "919800000002", type: "template", template: { name: "rate_target_reached", language: { code: "en" } } });
    expect(whatsapp.template.components[0].parameters).toHaveLength(6);
    expect(await alerts.checkRateAlerts()).toMatchObject({ updates: 0, messages: 0 });
    // Only the WhatsApp message is paid for, and only once.
    expect(await charges(workspace.organizationId)).toEqual([["WhatsApp alert", -1]]);
  });

  it("holds WhatsApp back when the wallet is empty, and still sends the email and Telegram", async () => {
    const workspace = await targetMet("plus", false);
    expect(await alerts.checkRateAlerts()).toMatchObject({ updates: 1, messages: 1, failedMessages: 0, unpaid: 1 });
    expect(whatsappCalls()).toHaveLength(0);
    expect(await charges(workspace.organizationId)).toEqual([]);
  });

  it("doesn’t charge for a WhatsApp message that didn’t go out", async () => {
    const workspace = await targetMet("plus");
    state.whatsappDown = true;
    expect(await alerts.checkRateAlerts()).toMatchObject({ messages: 1, failedMessages: 1, unpaid: 0 });
    expect(whatsappCalls()).toHaveLength(1);
    expect(await charges(workspace.organizationId)).toEqual([]);
  });

  it("sends a free workspace the email only", async () => {
    await targetMet("free");
    expect(await alerts.checkRateAlerts()).toMatchObject({ updates: 1, messages: 0 });
    expect(state.calls).toHaveLength(0);
  });

  it("drops a chat that blocked the bot", async () => {
    const workspace = await targetMet("plus");
    state.telegramError = { error_code: 403, description: "Forbidden: bot was blocked by the user" };
    expect(await alerts.checkRateAlerts()).toMatchObject({ messages: 1, failedMessages: 1 });
    expect((await channels.connectedChannels(workspace.userId)).map((item) => item.channel)).toEqual(["whatsapp"]);
  });
});
