import "server-only";
import { z } from "zod";
import { PAYROLL_MAX_ROWS } from "./payroll";
import { PayrollError, type PayrollConnection } from "./payroll-oauth";
import type { PayrollImport, PayrollPlatform } from "./payroll-platform";

export const importRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("close") }),
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("runs"), entity: z.string().min(1).max(1024) }),
  z.object({ action: z.literal("import"), run: z.string().min(1).max(1024), currency: z.string().regex(/^[A-Z]{3}$/).optional() }),
]);

const id = z.string().regex(/^[\w-]{1,128}$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/).transform(s => s.slice(0, 10));
const countryCode = z.string().regex(/^[A-Z]{2}$/).nullish().catch(null);
const remoteRun = z.object({
  id, status: z.string(), type: z.string(), period_start: date, period_end: date,
  country: z.object({ alpha_2_code: countryCode }).nullish(),
});
const remoteList = z.object({ payroll_runs: z.array(remoteRun) });
const remoteDetails = z.object({
  employee_details: z.array(z.object({ net_pay: z.object({ amount: z.number().int(), currency: z.string() }) })),
  total_count: z.number().optional(),
});
const entities = z.object({
  data: z.array(z.object({ id, name: z.string().nullish(), country: countryCode })),
  page: z.object({ cursor: z.string().nullish() }).nullish(),
});
const events = z.object({ data: z.array(z.object({ id, status: z.string(), start_date: date, end_date: date })) });
const report = z.object({
  data: z.array(z.record(z.string(), z.object({ label: z.string(), currentValue: z.unknown().optional() }))),
  page: z.object({ total_rows: z.number().int(), offset: z.number().int() }),
});

function checkSize(count: number, total: number) {
  if (total > PAYROLL_MAX_ROWS || count > PAYROLL_MAX_ROWS) {
    throw new PayrollError("This run exceeds " + PAYROLL_MAX_ROWS + " payouts. Split the export into smaller sheets and upload them.");
  }
  if (count !== total) throw new PayrollError("The provider returned an incomplete report. Upload the full sheet instead.");
  if (!count) throw new PayrollError("No net pay is available for this run. Choose another pay run.");
}
const currencies = new Set(Intl.supportedValuesOf("currency"));
function validatePay(amount: number, currency: string, country: string | null) {
  if (!Number.isFinite(amount) || amount < 0.000001 || amount > 1e12 || !currencies.has(currency)) {
    throw new PayrollError("Some payouts lack a positive net amount or valid currency. Review the export and upload a corrected sheet.");
  }
  return { amount, currency, country };
}

// Deel's report keys vary. Only use the current raw value and exact net-pay labels.
function readDeelRow(row: z.infer<typeof report>["data"][number]) {
  const cells = Object.entries(row);
  const field = (...names: string[]) => {
    const matches = cells.filter(([key, cell]) => [key, cell.label].some(s => names.includes(s.toLowerCase().replace(/[^a-z]/g, ""))));
    if (matches.length > 1) throw new PayrollError("Several payroll columns match. Upload a sheet with a single net pay and currency column.");
    return matches[0]?.[1].currentValue;
  };
  const net = field("netpay", "netsalary", "netamount", "totalnetpay");
  const amount = typeof net === "number" ? net : typeof net === "string" && /^\d+(\.\d+)?$/.test(net.trim()) ? Number(net) : NaN;
  const currency = field("currency", "currencycode", "paycurrency", "payrollcurrency", "localcurrency", "netpaycurrency");
  return { amount, currency: String(currency ?? "").trim().toUpperCase() };
}

async function remoteRuns(api: PayrollConnection): Promise<PayrollImport> {
  const runs: z.infer<typeof remoteRun>[] = [];
  for (let page = 1; page <= 10; page++) {
    const result = await api.get("/v1/payroll-runs?page_size=100&page=" + page);
    const { payroll_runs } = z.union([remoteList, z.object({ data: remoteList }).transform(x => x.data)]).parse(result);
    runs.push(...payroll_runs);
    if (payroll_runs.length < 100) break;
    if (page === 10) throw new PayrollError("Too many pay runs. Upload an export for the period you want.");
  }
  const options = runs.filter(run => ["completed", "finalized"].includes(run.status) && ["main", "one_off"].includes(run.type))
    .sort((a, b) => b.period_end.localeCompare(a.period_end))
    .map(run => {
      const country = run.country?.alpha_2_code ?? "";
      const label = [country, run.period_start + " – " + run.period_end, run.type === "main" ? "Regular" : "One-off", run.id.slice(-6)].filter(Boolean).join(" · ");
      return api.choice("run", run.id, country, label);
    });
  return { step: "runs", options };
}

async function deelEntities(api: PayrollConnection): Promise<PayrollImport> {
  const options = [];
  let cursor = "";
  for (let page = 1; page <= 10; page++) {
    const result = entities.parse(await api.get("/legal-entities?global_payroll=true&include_archived=false&limit=100" +
      (cursor ? "&cursor=" + encodeURIComponent(cursor) : "")));
    for (const item of result.data) {
      options.push(api.choice("entity", item.id, item.country ?? "", [item.name || item.id, item.country].filter(Boolean).join(" · ")));
    }
    if (!result.page?.cursor) return { step: "entities", options };
    cursor = result.page.cursor;
  }
  throw new PayrollError("Too many legal entities. Upload an export for the company you want.");
}

export async function importPayroll(provider: PayrollPlatform, api: PayrollConnection, input: z.infer<typeof importRequest>): Promise<PayrollImport> {
  if (input.action === "list") return provider === "remote" ? remoteRuns(api) : deelEntities(api);
  if (input.action === "runs" && provider === "deel") {
    const entity = api.resolve("entity", input.entity);
    const result = events.parse(await api.get("/gp/legal-entities/" + entity.id + "/reports"));
    const options = result.data.filter(run => run.status.toUpperCase() === "CLOSED")
      .sort((a, b) => b.end_date.localeCompare(a.end_date))
      .map(run => api.choice("run", run.id, entity.country ?? "", run.start_date + " – " + run.end_date + " · " + run.id.slice(-6)));
    return { step: "runs", options };
  }
  if (input.action !== "import") throw new PayrollError("Invalid payroll selection.", 400);
  const run = api.resolve("run", input.run);
  if (provider === "remote") {
    const result = await api.get("/v1/payroll-runs/" + run.id + "/employee-details?page_size=100&page=1");
    const { data, total_count, meta } = z.object({
      data: remoteDetails, total_count: z.number().optional(), meta: z.object({ total_count: z.number().optional() }).optional(),
    }).parse(result);
    const { employee_details } = data;
    checkSize(employee_details.length, total_count ?? meta?.total_count ?? data.total_count ?? employee_details.length);
    return { step: "ready", rows: employee_details.map(({ net_pay }) => validatePay(net_pay.amount / 100, net_pay.currency, run.country)) };
  }

  const result = report.parse(await api.get("/gp/reports/" + run.id + "/gross_to_net?limit=" + PAYROLL_MAX_ROWS + "&offset=0"));
  checkSize(result.data.length, result.page.total_rows);
  if (result.page.offset !== 0) throw new PayrollError("Incomplete report. Upload the full sheet instead.");
  const rows = result.data.map(readDeelRow);
  const missingCurrency = rows.every(row => !row.currency);
  if (missingCurrency && !input.currency && rows.every(row => row.amount > 0)) return { step: "currency" };
  const fallback = missingCurrency ? input.currency : undefined;
  if (fallback && !currencies.has(fallback)) throw new PayrollError("Enter a valid three-letter currency.");
  return { step: "ready", rows: rows.map(row => validatePay(row.amount, row.currency || fallback || "", run.country)) };
}
