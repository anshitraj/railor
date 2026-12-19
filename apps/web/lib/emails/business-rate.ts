import path from "node:path";
import sharp from "sharp";
import type { MailMessage } from "../mail";
import { deliverySummary } from "../delivery-window";
import logoFiles from "../provider-logo-manifest.json";
import { FREQUENCY_LABEL } from "../plans";
import { formatMoney } from "../rate-alert-rules";
import { escapeHtml as esc, unsubscribeHeaders } from "./layout";
import { CHART_CID, type OfferLine, type RateUpdateEmailInput } from "./rate-update";

const sources = { exact: "Account quote", live_public: "Live public quote", published: "Published fees", market_estimate: "Market estimate" };
const muted = "#665f59";
const rule = "#eae5df";
const accent = "#be3d18";
type Attachments = NonNullable<MailMessage["attachments"]>;

// Render only bundled artwork. No remote logos, tracking requests or hosted chart URLs.
async function artwork(offers: OfferLine[]) {
  const attachments: Attachments = [];
  async function inline(file: string, name: string, width: number, alt = "") {
    try {
      const content = await sharp(path.join(process.cwd(), "public", "brand", file), { density: 144 })
        .resize(width * 2, width * 2, { fit: "inside" }).png().toBuffer();
      const cid = name + "@mail.railor.xyz";
      attachments.push({ content, cid, filename: name + ".png", contentType: "image/png", contentDisposition: "inline" });
      return `<img src="cid:${cid}" alt="${alt}" width="${width}" style="display:block;border:0;width:${width}px;max-width:100%;height:auto">`;
    } catch {
      return "";
    }
  }
  const logo = await inline("railor-logo.png", "railor-logo", 106, "Railor");
  const plane = await inline("railor-flight.svg", "railor-flight", 196);
  const marks = await Promise.all(offers.map((offer, i) => {
    const file = (logoFiles as Record<string, string>)[offer.providerSlug];
    return typeof file === "string" && /^[\w.-]+\.(png|webp|svg)$/.test(file)
      ? inline("providers/" + file, "provider-" + i, 28) : "";
  }));
  return { attachments, logo, plane, marks };
}

const table = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-spacing:0">';
const rate = (value: number) => value.toLocaleString("en-US", { maximumSignificantDigits: 7 });
const providerName = (offer: OfferLine) => offer.product && !offer.product.toLowerCase().includes(offer.providerName.toLowerCase())
  ? offer.providerName + " · " + offer.product : offer.product || offer.providerName;

/** Business rate notifications only. The quote and all controls remain readable with images off. */
export async function createBusinessRateEmail(input: RateUpdateEmailInput): Promise<MailMessage> {
  const { from, toCurrency: to, chart, previousAmount, reason, compared } = input;
  const offers = input.offers.slice(0, 3);
  const best = offers[0]!;
  const { attachments, logo, plane, marks } = await artwork(offers);
  const pair = from + " → " + to;
  const sent = formatMoney(input.amount, from);
  const payout = formatMoney(best.amount, to);
  const delta = previousAmount == null ? null : best.amount - previousAmount;
  const moved = delta == null ? "" : formatMoney(Math.abs(delta), to) === formatMoney(0, to)
    ? "Unchanged since your last update"
    : formatMoney(Math.abs(delta), to) + (delta > 0 ? " more" : " less") + " than your last update";
  const target = reason === "target" && input.targetRate ? "Target reached · 1 " + from + " = " + rate(input.targetRate) + " " + to : "";
  const label = reason === "target" ? "Target reached" : reason === "change" ? "Payout changed" : FREQUENCY_LABEL[input.frequency] + " rate update";
  const comparison = compared > 1 ? "Compare all " + compared + " providers" : "View transfer details";
  const reference = input.reference ? "1 " + from + " = " + rate(input.reference) + " " + to : "";
  const why = "You’re receiving this because you track this business transfer on Railor.";
  const timing = (o: OfferLine) => deliverySummary(o.delivery);
  const subject = `${pair} · ${label} · ${payout} with ${best.providerName}`;
  const text = [
    label + " · " + pair, "Sending " + sent, target, moved,
    ...offers.map((o, i) => "\n" + (i+1) + ". " + providerName(o) + " · " + formatMoney(o.amount, to) +
      "\n" + sources[o.basis] + " · " + timing(o) + (o.href ? "\nGo to " + o.providerName + " · " + o.href : "")),
    "\n" + comparison + " · " + input.compareUrl,
    reference && "Mid-market rate · " + reference,
    "Check the final quote with the provider before sending.", why,
    "Manage alerts · " + input.manageUrl, "Unsubscribe · " + input.unsubscribeUrl,
  ].filter(Boolean).join("\n");
  if (chart) attachments.push({ filename: "rate-chart.png", content: chart.png, cid: CHART_CID, contentType: "image/png", contentDisposition: "inline" });
  const mark = (i: number) => marks[i] ? `<td width="38" valign="middle">${marks[i]}</td>` : "";
  const link = (url: string, title: string) => `<a style="color:${accent};font-weight:bold;text-decoration:none" href="${esc(url)}">${esc(title)} ↗</a>`;
  const otherRows = offers.slice(1).map((o, i) => `<tr><td style="padding:16px 0;border-top:1px solid ${rule}">
    ${table}<tr>${mark(i+1)}<td style="font-size:15px;line-height:21px;font-weight:bold">${o.href ? link(o.href, providerName(o)) : esc(providerName(o))}</td>
    <td align="right" style="font-size:16px;font-weight:bold;padding-left:6px">${esc(formatMoney(o.amount, to))}</td></tr></table>
    <div style="margin-top:6px;font-size:13px;color:${muted};line-height:19px">${esc(sources[o.basis])} · ${esc(timing(o))}</div>
  </td></tr>`).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(subject)}</title><style>@media only screen and (max-width:480px){.pad{padding-left:16px!important;padding-right:16px!important}.price{font-size:30px!important}.sheet{padding:0!important}.flight{width:34%!important}.route{font-size:22px!important}}</style></head>
  <body style="margin:0;background:#f6f4f1;color:#1d1917;font:15px Arial,Helvetica,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">${esc([sent, moved, target].filter(Boolean).join(" · "))}</div>
  ${table}<tr><td align="center" class="sheet" style="padding:24px 8px">
  <table role="presentation" width="600" bgcolor="#ffffff" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;border-radius:20px;overflow:hidden;border:1px solid ${rule};font-family:Arial,Helvetica,sans-serif;color:#1d1917">
    <tr><td class="pad" style="padding:21px 30px">${table}<tr><td>${logo || "<b>Railor</b>"}</td><td align="right" style="font-size:13px;color:${muted}">Business · ${esc(label)}</td></tr></table></td></tr>
    <tr><td bgcolor="#fff3e8" style="padding:0 0 0 30px" class="pad">
      ${table}<tr><td style="padding:23px 0"><div class="route" style="font-size:29px;letter-spacing:-1px;font-weight:bold">${esc(pair)}</div>
      <div style="font-size:15px;color:#694532;margin-top:6px">Sending ${esc(sent)}</div></td>
      ${plane ? '<td width="40%" class="flight" align="right" valign="bottom">'+plane+'</td>' : ""}</tr></table>
    </td></tr>
    <tr><td class="pad" style="padding:26px 30px 22px">
      <div style="font-size:14px;color:${muted}">${compared > 1 ? "Highest estimated payout" : "Estimated payout"}</div>
      <div class="price" style="font-weight:bold;letter-spacing:-1.4px;font-size:41px;line-height:1.2;margin-top:5px;overflow-wrap:anywhere">${esc(payout)}</div>
      ${target || moved ? `<div style="margin-top:7px;font-size:14px;line-height:20px;color:${target || (delta ?? 0) > 0 ? "#096a40" : (delta ?? 0) < 0 ? "#a33b21" : muted}">${esc(target || moved)}</div>` : ""}
      <div style="margin:21px 0 15px">${table}<tr>${mark(0)}<td style="font-size:18px;font-weight:bold">${esc(providerName(best))}</td></tr></table>
      <div style="font-size:14px;line-height:20px;color:${muted};margin-top:7px">${esc(sources[best.basis])} · ${esc(timing(best))}</div></div>
      ${table}<tr><td bgcolor="${accent}" align="center" style="border-radius:10px">
      <a style="display:block;color:#fff;padding:15px 12px;text-decoration:none;font-weight:bold;font-size:16px" href="${esc(best.href || input.compareUrl)}">${best.href ? "Go to " + esc(best.providerName) + " ↗" : comparison}</a>
      </td></tr></table>
      ${otherRows ? `<div style="font-weight:bold;margin:26px 0 12px;font-size:16px">Other payouts</div>${table}${otherRows}</table>` : ""}
      ${best.href ? `<div style="text-align:center;font-size:15px;padding:15px 0 0">${link(input.compareUrl, comparison)}</div>` : ""}
    </td></tr>
    ${reference || chart ? `<tr><td class="pad" style="padding:22px 30px 0;border-top:1px solid ${rule}">
      <div style="color:${muted};font-size:14px">Mid-market rate${chart ? " · Last 30 days" : ""}</div>
      ${reference ? `<div style="font-size:21px;font-weight:bold;margin-top:6px">${esc(reference)}</div>` : ""}
      ${chart ? `<img src="cid:${CHART_CID}" alt="${esc(chart.caption)}" width="540" style="width:100%;height:auto;margin-top:8px;display:block">
      <p style="font-size:12px;line-height:17px;color:${muted};margin:6px 0 0">${esc(chart.caption)}</p>` : ""}
    </td></tr>` : ""}
    <tr><td class="pad" style="padding:20px 30px;font-size:13px;color:${muted};line-height:19px">Check the final quote with the provider before sending.</td></tr>
    <tr><td bgcolor="#fbfaf8" class="pad" style="padding:18px 30px 22px;border-top:1px solid ${rule};font-size:12px;line-height:19px;color:${muted}">
      ${why}<br><a href="${esc(input.manageUrl)}" style="color:#49372e">Manage alerts</a> &nbsp;·&nbsp; <a href="${esc(input.unsubscribeUrl)}" style="color:#49372e">Unsubscribe</a>
    </td></tr>
  </table></td></tr></table></body></html>`;
  return { to: input.to, subject, headers: unsubscribeHeaders(input.unsubscribeUrl), html, text, attachments };
}
