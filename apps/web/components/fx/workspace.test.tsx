import { beforeEach, describe, expect, it, vi } from "vitest";
import { FxWorkspace } from "./workspace";
import { savePricePair } from "../../app/app/prices/actions";

const mocks = vi.hoisted(() => ({
  session: { organization: { id: "org", businessStatus: "pending" }, user: { id: "user", email: "test@example.com" }, role: "member" },
  list: vi.fn(async () => [{ id: "normal" }, { id: "watch", fxMonitor: true }]),
  save: vi.fn(async () => ({ id: "new" })),
  entitlement: vi.fn(async () => ({ plan: "free" })),
}));
vi.mock("../../lib/auth", () => ({ requirePageSession: async () => mocks.session, requireSession: async () => mocks.session }));
vi.mock("../../lib/rate-alerts", () => ({ listSavedPairsWithAlerts: mocks.list }));
vi.mock("../../lib/saved-pairs", () => ({ savePair: mocks.save }));
vi.mock("../../lib/entitlements", () => ({ getEntitlement: mocks.entitlement }));
vi.mock("./desk", () => ({ FxDesk: () => null }));
vi.mock("../app/company-gate", () => ({ CompanyGate: () => null }));

const pair = { from: "USD", to: "INR", amount: 1000 };
const watch = { ...pair, fxMonitor: true } as const;

describe("business FX workspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.organization.businessStatus = "pending";
    mocks.session.role = "member";
  });

  it("blocks direct visits and saves before approval while preserving normal transfers", async () => {
    const gate = await FxWorkspace({ mode: "monitor" });
    expect(gate?.props).toMatchObject({ feature: "FX monitor", next: "/app/fx" });
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.entitlement).not.toHaveBeenCalled();
    expect(await savePricePair(watch)).toMatchObject({ ok: false });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(await savePricePair(pair)).toMatchObject({ ok: true });
  });

  it("does not pass a private watchlist to developer pricing intelligence", async () => {
    const desk = await FxWorkspace({ mode: "intelligence" });
    expect(desk?.props).toMatchObject({ initial: [], business: false });
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("opens approved workspaces on Free and enforces viewer access on the server", async () => {
    mocks.session.organization.businessStatus = "approved";
    const desk = await FxWorkspace({ mode: "monitor" });
    expect(desk?.props).toMatchObject({ initial: [{ id: "watch" }], business: true, canEdit: true, plan: "free" });
    expect(await savePricePair(watch)).toMatchObject({ ok: true });
    mocks.session.role = "viewer";
    expect((await FxWorkspace({ mode: "monitor" }))?.props).toMatchObject({ canEdit: false });
    expect(await savePricePair(watch)).toMatchObject({ ok: false });
    expect(mocks.save).toHaveBeenCalledOnce();
  });
});
