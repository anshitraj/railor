# @railor/sdk

TypeScript client for the [Railor](https://www.railor.xyz) API. Compare what actually arrives through each provider, check routes and eligibility, evaluate payments under your policy, and verify webhooks. Zero runtime dependencies; works on Node 18+, Bun, Deno and edge runtimes.

```bash
npm install @railor/sdk
```

## Quick start

```ts
import { Railor } from "@railor/sdk";

const railor = new Railor({ apiKey: process.env.RAILOR_API_KEY }); // rail_test_… or rail_live_…

const result = await railor.prices.check({
  sourceCurrency: "USD",
  destinationCurrency: "INR",
  destinationCountry: "IN",
  amount: 1000,
});
for (const row of result.data as Array<Record<string, unknown>>) console.log(row);
```

Inputs are camelCase and are converted to the API's snake_case. Responses come back exactly as the API sent them (snake_case, each with an `object` field and a `request_id`).

## Resources

| Resource | Methods |
| --- | --- |
| `prices` | `check` |
| `providers` | `list`, `retrieve` |
| `corridors` | `search` |
| `eligibility` | `check` |
| `compare()` | 2 to 4 providers side by side |
| `capabilities` | `list`, `listAll` (auto-paginating) |
| `changes` | `list` |
| `watchlists` | `list`, `create`, `retrieve`, `update`, `delete`, `alerts` |
| `search()`, `quote()` | policy preview, live ranked quotes (Pro) |
| `connections` | `list` |
| `decisions` | `create`, `retrieve`, `revalidate`, `events`, `evidence` |
| `policies` | `list`, `create`, `retrieve`, `createVersion`, `simulate`, `activate` |
| `beneficiaries` | `list`, `create`, `archive` |
| `routes` | `plan` |
| `payments` | `list`, `create`, `retrieve`, `submit`, `cancel` |
| `webhookEndpoints` | `list`, `create`, `delete` |

Every method maps to one REST path, so the [API reference](https://www.railor.xyz/docs) applies unchanged. For anything not wrapped yet, `railor.request("GET", "/v1/…")` is the escape hatch.

## Paying safely

`payments.create` decides and plans; it does not send. `payments.submit` sends, and exactly one submit wins. Pass an idempotency key so a retried create can never double up:

```ts
const payment = await railor.payments.create(
  { beneficiaryId: "ben_…", intent: { sourceEntityCountry: "IN", destinationCountry: "AE", destinationCurrency: "AED", sourceAsset: "USDC", amount: 250 } },
  { idempotencyKey: "invoice-1042" },
);
await railor.payments.submit(payment.id as string);
```

Calls without an idempotency key (such as `submit`) are never retried automatically. Reads and keyed writes retry on network errors, 429 and 5xx with exponential backoff, honouring `Retry-After`.

## Verifying webhooks

Verify against the raw body before you parse it.

```ts
import { constructEvent, RailorSignatureError } from "@railor/sdk";

export async function POST(request: Request) {
  const body = await request.text();
  try {
    const event = await constructEvent(process.env.RAILOR_WEBHOOK_SECRET!, request.headers.get("railor-signature"), body);
    if (event.type === "payment.submitted") { /* … */ }
    return new Response("ok");
  } catch (error) {
    if (error instanceof RailorSignatureError) return new Response("bad signature", { status: 400 });
    throw error;
  }
}
```

Deliveries older than five minutes are rejected; change that with `{ toleranceSeconds }`.

## Errors

```ts
import { RailorAPIError, RailorConnectionError } from "@railor/sdk";

try { await railor.providers.retrieve("nope"); }
catch (error) {
  if (error instanceof RailorAPIError) console.log(error.status, error.code, error.requestId);
  else if (error instanceof RailorConnectionError) console.log("could not reach Railor");
}
```

## Options

| Option | Default |
| --- | --- |
| `apiKey` | `RAILOR_API_KEY` |
| `baseUrl` | `RAILOR_API_URL`, then `https://www.railor.xyz` |
| `timeoutMs` | `30000` |
| `maxRetries` | `2` |
| `fetch` | global `fetch` |

Test keys (`rail_test_…`) never move money. License: MIT.
