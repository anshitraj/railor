# Affiliate links for Railor: how to get them and how to add them safely

Written 2026-11-29. Programme names and contacts come from the providers' own pages and public listings found that day; commission amounts and cookie windows differ between sources, so **treat every number as unverified until it is in your own dashboard or contract**.

## 1. How affiliate programmes work

You send a visitor to a provider through a link that carries your ID. If that visitor completes the action the provider pays for (usually a **first funded transfer**, called CPA or CPL), the provider pays you a fixed amount or a share. Tracking uses a cookie or a click ID, valid for a window (often 30 days).

Three ways to get links:

1. **Direct programme.** The provider runs its own signup page, often on a network behind the scenes.
2. **An affiliate network.** One account, many programmes: Impact, CJ, Awin, Partnerize, FlexOffers, Rakuten. You apply to each programme inside the network.
3. **A partnerships deal.** For comparison sites with real traffic, the provider's partnerships team can offer better rates, direct feeds or an API. This is where the bigger money and the official price feeds both come from.

## 2. What was found for the providers you compare

| Provider | What I found | Where to apply |
|---|---|---|
| **Wise** | Runs an affiliate programme paid as a fixed amount per new paying customer who completes a qualifying cross-currency transfer. Third-party directories say it runs on Partnerize; Wise's own pages direct partners to its affiliate team. I found nothing saying Wise has a separate programme for comparison sites. | Wise's affiliate / partner page; email partnerwise@wise.com |
| **Remitly** | A partner programme that is free to join; commission when someone signs up and sends money through your link. Older listings put it on FlexOffers with a 30-day cookie. Remitly also has an Ambassador Programme, which is for individuals sharing with friends: not the one you want. | Remitly "Partner program" page; partner@remitly.com for regional questions |
| **WorldRemit** | A roundup says it pays commission for referred senders; no joining details found. | Check WorldRemit's site footer for "Affiliates", or ask partnerships |
| **Instarem, Xoom, Ria, Sendwave, Taptap Send, Revolut, Skydo, PayZoll, Airwallex, Aspora** | Nothing verified in this search. Many of them list a partner or affiliate page or work through a network. | Search "<provider> affiliate" and the footer; otherwise write to partnerships |

Not every provider will accept a comparison site, and some do not pay for comparison traffic at all. Plan for a portion of providers to stay unmonetised and say nothing about that in rankings.

## 3. The process, step by step

1. **Wait for the site to be launched and indexed.** Programmes check that you have a real, live site with original content, a privacy policy and terms (you have both). Applying before launch gets rejected or ignored.
2. **Create accounts** on the networks that carry the providers you want (start with Impact, Partnerize and FlexOffers, since those came up above). Use a company or personal payee detail you control; you will need tax details and a bank or PayPal for payout.
3. **Apply per provider** with a short, honest pitch: what Railor is, who visits (Indian freelancers and senders to India), the pages where the provider appears, and that outbound clicks carry a commission disclosure. Link the live URL.
4. **Email the partnerships team of the biggest providers directly** with traffic numbers once you have them (from the analytics added today). Ask for: a comparison-site rate, a feed or API for rates and fees, and permission to use their logo and name.
5. **Expect 1-4 weeks** per approval; some providers decline, some ask for traffic proof first.
6. **Read each programme's rules before you add links.** Common rules: no bidding on their brand name in search ads, no coupon or cashback framing, required disclosure wording, no misleading rate claims, and what counts as a qualifying customer (new, verified, minimum amount).
7. **Add the links to Railor** (below), test one real click per provider to confirm the tracking, then check the first payout threshold (often $50-100).

## 4. How to add them to the code

Railor already sends every outbound click through `/go/<provider>` (`lib/provider-go.ts`, `lib/provider-sites.ts`), so tracking tags belong in one place:

1. Store each provider's tracking template in configuration (environment or a small file), for example `https://wise.com/invite/…` or `https://track.example.com/click?id=<your-id>&url=<destination>`. Keep IDs out of the repo if they are secret.
2. Build the final URL in `goDestination()`; leave the visible provider URL alone.
3. Outbound links get `rel="sponsored noopener noreferrer"` (Google's rule for paid links).
4. Show a plain disclosure near the results and on `/go`: "Railor may earn a commission if you use a provider through its links. Commissions never change the order of prices."
5. Keep **"Promoted"** and **"Offer"** labels exactly as they are, and never let a commissioned provider be called "Cheapest" unless it is on standard terms.
6. Add a short **ranking policy** page (what orders the list: what the recipient receives; what does not: commissions) and link it from the disclosure and the footer.
7. Track clicks per provider with the analytics event already added (`provider_click`), so you can compare clicks with each network's reported conversions.

## 5. Rules to follow

- **Disclose.** In India, ASCI requires clear disclosure of paid or affiliate relationships; in the US and UK the FTC and ASA require it too. Put it where the link is, not only in the footer.
- **Financial promotion rules.** Comparison sites can be regulated differently by market. Keep the "not a bank, not advice" wording, and check the rules in the countries you target before you promote a provider's offer.
- **Don't let money change the numbers.** The product's value is that the price list is trusted. One discovered pay-to-rank scandal ends that.
- **Keep records.** Save each programme's terms and approval email.

## 6. What this is worth, honestly

Remittance CPAs are typically a few dollars to tens of dollars per funded first transfer, depending on provider and market; the sources found disagree. At 10,000 monthly visitors, 5% clicking out and 5% of those funding a transfer, that is about 25 conversions a month. Use your own analytics to replace these guesses with real click and conversion rates within the first month, then decide where to focus.
