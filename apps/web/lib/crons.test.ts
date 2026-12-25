import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const { crons } = JSON.parse(readFileSync(file("../../../deploy/web/crons.json"), "utf8")) as { crons: Array<{ name?: string; path: string; schedule: string }> };
const jobName = (cron: (typeof crons)[number]) => cron.name ?? cron.path.split("/").at(-1)!;

describe("scheduled jobs", () => {
  it("have their own names, so one never replaces another", () => {
    expect(new Set(crons.map(jobName)).size).toBe(crons.length);
  });

  // go-live.ps1 creates every job with GET: a route without it would answer 405 on schedule, unnoticed.
  it.each(crons.map((cron) => [jobName(cron), cron]))("%s has a route that answers GET and checks the secret", (_name, cron) => {
    const route = file(`../app${cron.path.split("?")[0]}/route.ts`);
    expect(existsSync(route), route).toBe(true);
    const source = readFileSync(route, "utf8");
    expect(source).toMatch(/export (const GET\b|async function GET\b|\{[^}]*\bGET\b[^}]*\})/);
    expect(source).toContain("cronGuard(");
    expect(cron.schedule.split(" ")).toHaveLength(5);
  });
});
