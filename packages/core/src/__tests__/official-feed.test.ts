import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProfecoComparison, parseProfecoComparison } from "../public-pricing/official-feed.js";
import { remittanceProviderCatalog } from "../public-pricing/remittances.js";

const monday = new Date("2024-01-08T18:00:00Z");

function service(name: string, tag = "", payout = "1,200.00", fee = "2.00") {
  return `<tr><td><span class='qq-empresa'>${name}</span>${tag}<span class='qq-servicio'>Synthetic service</span></td>
  <td>&#36;${fee}</td><td>3.00</td><td><span class='qq-recibe'>&#36;${payout}</span></td></tr>`;
}

function sample(rows = service("Wise")) {
  return `<div class="qq-resumen"><div><h2>USD &#36;400 desde Chicago</h2>
    Información actualizada al <b>Lunes, 8 de Enero de 2024</b></div></div>
    <table class="qq-tabla"><tr><th>Empresa y tipo de servicio</th><th>Comisión cobrada (USD)</th>
      <th>* Tipo de cambio (MXN)</th><th>Monto a recibir (MXN)</th></tr>${rows}</table>`;
}

describe("PROFECO weekly comparison", () => {
  afterEach(() => vi.useRealTimers());

  it("preserves source dates and separates principal, commission, total and payout", () => {
    const records = parseProfecoComparison(sample(), monday);
    expect(records).toEqual([expect.objectContaining({
      observedOn: "2024-01-08", retrievedAt: monday.toISOString(), kind: "weekly_comparison",
      provider: "wise", offer: "unmarked", service: "Synthetic service",
      principal: 400, fee: 2, senderTotal: 402, exchangeRate: 3, payout: 1200,
    })]);
  });

  it("only accepts reviewed brand names in the directory and preserves the intro marker", () => {
    const intro = "<span class='qq-etiqueta'>Promo primer envío</span>";
    const rows = parseProfecoComparison(sample(
      service("Pangea Money Transfer", intro, "1200", "0") + service("Wells Fargo ExpressSend") +
      service("Ria Money Transfer") + service("Banorte uLink") + service("Other via Wise") +
      service("MoneyGram", "<span class='qq-etiqueta'>Unclear</span>"),
    ), monday);
    expect(rows.map(row => row.provider)).toEqual(["pangea", "wells-fargo", "ria"]);
    expect(rows[0]).toMatchObject({ offer: "first_send", fee: 0 });
    const slugs = new Set(remittanceProviderCatalog().map(provider => provider.slug));
    expect(rows.every(row => slugs.has(row.provider))).toBe(true);
  });

  it("discards broken services independently", () => {
    const records = parseProfecoComparison(sample(
      service("Wise", "", "1201") + service("Xoom", "", "1,2,00") +
      service("MoneyGram", "", "1200", "-5") + service("Sendwave"),
    ), monday);
    expect(records.map(row => row.provider)).toEqual(["sendwave"]);
  });

  it("rejects a changed city, principal, date or currency", () => {
    for (const [from, to] of [["Chicago", "Dallas"], ["400", "401"], ["Enero", "unknown"],
      ["8 de", "9 de"], ["(MXN)", "(USD)"]] as const) {
      expect(parseProfecoComparison(sample().replace(from, to), monday)).toEqual([]);
    }
  });

  it("uses the publication week in Mexico City, including the UTC date rollover", () => {
    expect(parseProfecoComparison(sample(), new Date("2024-01-08T03:00:00Z"))).toEqual([]);
    expect(parseProfecoComparison(sample(), new Date("2024-01-15T03:00:00Z"))).toHaveLength(1);
    expect(parseProfecoComparison(sample(), new Date("2024-01-15T06:00:00Z"))).toEqual([]);
  });

  it("requests one reference city via the public form and fails closed on stale and unavailable data", async () => {
    vi.useFakeTimers().setSystemTime(monday);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(sample()))
      .mockResolvedValueOnce(new Response(sample().replace("2024", "2023")))
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(fetchProfecoComparison(fetcher)).resolves.toHaveLength(1);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[1]?.body?.toString()).toBe("monto=400&select1=1");
    await expect(fetchProfecoComparison(fetcher)).rejects.toThrow(/stale/);
    await expect(fetchProfecoComparison(fetcher)).rejects.toThrow(/503/);
  });
});
