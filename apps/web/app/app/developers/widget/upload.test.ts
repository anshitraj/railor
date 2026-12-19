import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import WidgetRequests from "../../../admin/widgets/page";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import sharp from "sharp";
import { organizations, savedSearches, users } from "@railor/database";
import { DEFAULT_ADMIN_CONTACT_EMAIL } from "../../../../lib/business-rules";
import { listWidgets, readWidget } from "../../../../lib/published-widgets";
import { uploadWidgetLogo } from "./upload";

const mocks = vi.hoisted(() => ({ send: vi.fn(), limit: vi.fn(), session: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../../../../components/admin/admin-shell", () => ({ AdminHeader: () => null }));
vi.mock("../../../../lib/auth", () => ({ requireSession: mocks.session, getSession: mocks.session }));
vi.mock("../../../../lib/mail", () => ({ sendMail: mocks.send }));
vi.mock("../../../../lib/rate-limit", () => ({ consumeLimit: mocks.limit }));
vi.mock("../../../../lib/entitlements", () => ({ getEntitlement: vi.fn() }));
vi.mock("@railor/database", async original => ({
  ...await original<typeof import("@railor/database")>(), getDb: async () => db, ensureMigrated: async () => {},
}));

const client = new PGlite();
const db = drizzle(client);
const brand = { name: "Orbit", label: "View payouts", link: "https://example.org/compare", accent: "#2357C6", logo: "" };
const config = { brand, layout: "tape", amount: 1000, from: "USD", to: "EUR", theme: "dark", email: "ignored@example.org" };

beforeAll(async () => {
  await migrate(db, { migrationsFolder: path.resolve("../../packages/database/drizzle") });
  const [user] = await db.insert(users).values({ name: "Alex", email: "alex@example.org" }).returning();
  const [organization] = await db.insert(organizations).values({ name: "Orbit Ltd", slug: "orbit", companyDomain: "example.org" }).returning();
  mocks.session.mockResolvedValue({ user, organization });
  const image = await sharp({ create: { width: 24, height: 24, channels: 3, background: "#225577" } }).webp().toBuffer();
  brand.logo = "data:image/webp;base64," + image.toString("base64");
}, 30000);
beforeEach(async () => {
  vi.clearAllMocks();
  mocks.limit.mockResolvedValue(true);
  mocks.send.mockResolvedValue({ sent: true });
  await db.delete(savedSearches);
});
afterAll(() => client.close());

it("records one private request and sends one normalized logo with the signed-in reply address", async () => {
  await Promise.all([uploadWidgetLogo(config), uploadWidgetLogo(config)]);
  const rows = await db.select().from(savedSearches);
  expect(rows).toHaveLength(1);
  const row = rows[0]!;
  expect(row.query).toMatchObject({ delivery: "sent", email: "alex@example.org", name: "Orbit", kind: "white_label_request" });
  expect(await listWidgets(row.organizationId)).toEqual([]);
  expect(await readWidget(row.id)).toBeNull();
  const params = { searchParams: Promise.resolve({}) };
  expect(await WidgetRequests(params)).toBeNull();
  mocks.session.mockResolvedValueOnce({ user: { isAdmin: true } });
  const inbox = renderToStaticMarkup(await WidgetRequests(params));
  expect(inbox).toContain("mailto:alex@example.org");
  expect(inbox).toContain("data:image/png;base64," + row.query.logo);
  expect(inbox).toContain("Email sent");
  expect(mocks.send).toHaveBeenCalledTimes(1);
  const message = mocks.send.mock.calls[0]![0];
  expect(message).toMatchObject({ to: DEFAULT_ADMIN_CONTACT_EMAIL, replyTo: "alex@example.org" });
  for (const detail of ["Alex", "Orbit Ltd", brand.link, brand.label, brand.accent, "Payout ticker", "1000 USD → EUR"]) {
    expect(message.text).toContain(detail);
  }
  expect((await sharp(message.attachments[0].content).metadata()).format).toBe("png");
  expect(message.attachments[0].content.toString("base64")).toBe(row.query.logo);
});

it("keeps the lead after a failed notification and retries without a duplicate", async () => {
  mocks.send.mockResolvedValueOnce({ sent: false });
  expect(await uploadWidgetLogo(config)).toHaveProperty("error");
  expect((await db.select().from(savedSearches))[0]?.query.delivery).toBe("failed");
  expect(await uploadWidgetLogo(config)).toEqual({ received: true });
  const rows = await db.select().from(savedSearches);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.query.delivery).toBe("sent");
});

it("rejects missing or invalid images, invalid destinations and excessive uploads", async () => {
  for (const patch of [{ logo: undefined }, { logo: "data:image/png;base64,YWJj" }, { link: "http://example.org" }]) {
    expect(await uploadWidgetLogo({ ...config, brand: { ...brand, ...patch } })).toHaveProperty("error");
  }
  mocks.limit.mockResolvedValueOnce(false);
  expect(await uploadWidgetLogo(config)).toHaveProperty("error");
  expect(await db.select().from(savedSearches)).toHaveLength(0);
  expect(mocks.send).not.toHaveBeenCalled();
});
