# Railor: Claude connector directory submission

Paste-ready answers for the developer portal at https://claude.ai/directory/manage
(Submit new → MCP connector). Needs a paid Claude plan. Written 16 Dec 2026 against
Anthropic's checklist: https://claude.com/docs/connectors/building/review-criteria

## Before opening the portal

- [ ] The tool annotations change is deployed: `tools/list` on https://www.railor.xyz/api/mcp
      returns a `title` and `readOnlyHint: true` on all 14 tools.
- [ ] Added Railor as a custom connector in Claude (Settings → Connectors → Add custom connector,
      URL `https://www.railor.xyz/api/mcp`, no sign-in) and ran all 14 tools. Test 30 and 90 days of history separately with a Business or Enterprise workspace.
      The prompts below cover all 14 tools.
- [ ] A reviewer account exists (see step 8).

## 1. Connection

- Server URL: `https://www.railor.xyz/api/mcp`
- Users connect to: one URL (not multiple, not a pattern)

## 2. Tools

Syncs from the server. All 14 are read-only.

## 3. Listing

- **Server name:** Railor
- **One-liner (≤200):** Compare what arrives through banks, transfer apps and stablecoin routes for any amount, with each provider's fee, exchange rate, source and time.
- **Description (≤2,000):**

  Railor compares international money transfer prices across more than 90 providers (transfer apps, banks, payout platforms and stablecoin off-ramps) and tells you what actually arrives.

  Ask Claude things like "cheapest way to send $1,000 from the US to India", "what does Wise charge for GBP to EUR", or "how do I cash out 500 USDC on Base to INR". Railor returns each provider's amount received, fee, exchange rate and markup against the mid-market rate, with the source and the time each price was collected, so Claude can show the numbers instead of guessing from memory.

  Also covers: which providers serve a corridor and why, KYC/KYB documents and approval times a provider publishes, first-transfer offers flagged separately, and regulatory notes such as India's FEMA and TDS rules.

  Railor never moves money. Every tool works without sign-in. Business and Enterprise workspaces can also compare payouts over 30 and 90 days.

- **Categories:** Finance; Data & analytics (pick up to 5 from the portal's list)
- **Documentation URL:** https://www.railor.xyz/docs/mcp
- **Privacy policy URL:** https://www.railor.xyz/legal/privacy
- **Support contact:** anshitraj@railor.xyz
- **Icon:** https://www.railor.xyz/icon.png (upload the file `apps/web/app/icon.png`)
- **Slug (permanent):** `railor`

## 4. Use cases

- Primary use cases:
  1. Compare the total cost of an international transfer across providers for a given amount and route.
  2. Check one provider's fee and exchange rate for a transfer.
  3. Find stablecoin cash-out and swap routes and their costs.
  4. Check which providers serve a corridor, and their onboarding (KYC/KYB) requirements.
- No tool needs an account. Price history covers the last 7 days without one. 30 and 90 days require a Business or Enterprise workspace connected through OAuth or a Railor API key.
- Reads or writes: reads only.

## 5. Company

- Company: Railor
- Website: https://www.railor.xyz
- Primary contact: anshitraj@railor.xyz

## 6. Authentication

- All 14 tools support anonymous access. History beyond 7 days requires a Business or Enterprise workspace.
- For longer history use OAuth with dynamic registration or a Railor API key in private client settings.

## 7. Data handling

- Underlying API: **our own** (Railor's API at https://www.railor.xyz/v1; provider prices come from providers' public pages and calculators that Railor reads).
- Personal health data: no.
- Sponsored content: no. Ranking is by amount received; no provider pays for placement.
- Partner links (new in 0.5.0, tell Anthropic before relying on the approval above): price answers link
  every provider through `/go/<provider>`. Railor may earn a commission on some sign-ups. The answer and
  the hand-off page both say so.

## 8. Test & launch

Reviewer instructions (paste):

> For all 14 tools, add https://www.railor.xyz/api/mcp as a connector with no authentication, then try:
> - "Which payment provider delivers the most for a US business sending 1000 USD to a bank in India?" (compare_prices)
> - "Can you check how much 500 GBP is in EUR before fees?" (convert_currency)
> - "What does Wise charge to send 500 GBP to EUR?" (check_provider_price)
> - "Ways to cash out 500 USDC on base to INR" (stablecoin_offramps)
> - "Which providers can a US company use to pay contractors in India?" (search_corridors)
> - "Can Wise serve a business receiving USD in India?" (check_eligibility)
> - "List providers that support USDC" (search_providers)
> - "Compare Wise, Revolut and Skydo" (compare_providers)
> - "What can Payoneer do?" (get_provider_capabilities)
> - "What changed at Wise recently?" (get_provider_changes)
> - "What documents does Skydo need from a freelancer?" (get_kyb_requirements)
> - "Which countries does Railor cover?" (get_supported_countries)
> - "Which currencies does Railor cover?" (get_supported_currencies)
> - "Which providers have recorded prices for a personal transfer of 1,000 USD to INR in the last 7 days? Show the dates and sources for one provider." (get_price_history)
>
> For 30 or 90 days of historical pricing, sign in through OAuth with a Business or Enterprise workspace or use its API key in the client settings. Without access, check that the tool explains the required plan.
> - "Compare recorded payouts for a business sending 1,000 USD to EUR over the last 30 days, then show daily quotes and sources for one provider." (get_price_history)
>
> Without a key the server allows 10 requests a minute per address; Claude's published IP ranges
> share a larger allowance (120 a minute). If you need more, email anshitraj@railor.xyz for a key.

Confirm you ran every tool (MCP Inspector or as a custom connector in Claude).

## 9. Compliance

All seven acknowledgments apply and are true for Railor:
- directory guidelines; first-party API; **no financial transactions** (Railor only reads prices);
  no AI media generation; no prompt injection in tool descriptions; no conversation data
  collection beyond the tool arguments; public documentation exists (/docs/mcp).

## After submitting

Status and reviewer feedback: https://claude.ai/directory/manage. Escalations: mcp-review@anthropic.com.

---

# Official MCP Registry (registry.modelcontextprotocol.io)

Listing name `xyz.railor/railor`, from `server.json` at the repo root.

- Domain proof: `https://railor.xyz/.well-known/mcp-registry-auth` (served by
  `apps/web/app/.well-known/mcp-registry-auth/route.ts`, no redirect).
- Private signing key: `C:\Users\hiii\.railor\mcp-registry-key.pem`. Never commit or share it.
- Needs the `mcp-publisher` CLI (GitHub releases of modelcontextprotocol/registry).

```bash
PRIVATE_KEY="$(openssl pkey -in ~/.railor/mcp-registry-key.pem -noout -text | grep -A3 'priv:' | tail -n +2 | tr -d ' :\n')"
mcp-publisher login http --domain railor.xyz --private-key "$PRIVATE_KEY"
mcp-publisher publish        # from the repo root, reads server.json
```

Bump `version` in `server.json` and `MCP_SERVER_VERSION` (apps/web/lib/mcp-meta.ts) together
before each republish; lib/agent-discovery.test.ts keeps them in step.
