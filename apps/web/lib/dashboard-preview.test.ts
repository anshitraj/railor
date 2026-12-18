import { afterEach, expect, it, vi } from "vitest";
import type { PriceCheckResult } from "@railor/core";
import { createDashboardPreview } from "./dashboard-preview";

const response = {} as PriceCheckResult;
afterEach(() => { vi.useRealTimers(); });

it("shares an in-flight preview and preserves the original receipt time on return", async () => {
  vi.useFakeTimers();
  const load = vi.fn(async () => response);
  const preview = createDashboardPreview();
  const first = preview.read("USD/INR", load);
  expect(preview.read("USD/INR", load)).toBe(first);
  const { fetchedAt } = await first;
  vi.advanceTimersByTime(14_999);
  expect((await preview.read("USD/INR", load)).fetchedAt).toBe(fetchedAt);
  expect(load).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  await preview.read("USD/INR", load);
  expect(load).toHaveBeenCalledTimes(2);
});

it("isolates workspaces, distinct inputs, failures and explicit refreshes", async () => {
  const first = createDashboardPreview();
  const second = createDashboardPreview();
  const load = vi.fn(async () => response);
  await first.read("A", load);
  await second.read("A", load);
  await first.read("B", load);
  first.clear();
  await first.read("B", load);
  await expect(first.read("A", async () => { throw new Error("offline"); })).rejects.toThrow("offline");
  await first.read("A", load);
  expect(load).toHaveBeenCalledTimes(5);
});
