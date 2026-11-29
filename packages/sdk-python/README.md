# railor

Python client for the [Railor](https://www.railor.xyz) API. Compare what actually arrives through each provider, check routes and eligibility, evaluate payments under your policy, and verify webhooks. Sync and asyncio, fully typed, one dependency (`httpx`). Python 3.9+.

```bash
pip install railor
```

## Quick start

```python
from railor import Railor

railor = Railor()  # reads RAILOR_API_KEY (rail_test_... or rail_live_...)

result = railor.prices.check(
    source_currency="USD",
    destination_currency="INR",
    destination_country="IN",
    amount=1000,
)
for row in result["data"]:
    print(row)
```

Responses are plain dicts, exactly as the API sent them. Use the client as a context manager (`with Railor() as railor:`) to release connections.

### asyncio

```python
from railor import AsyncRailor

async with AsyncRailor() as railor:
    result = await railor.prices.check(source_currency="USD", destination_currency="INR", amount=1000)
    async for capability in railor.capabilities.alist_all(provider="wise"):
        ...
```

Every resource method exists on both clients; on `AsyncRailor` each returns an awaitable.

## Resources

| Resource | Methods |
| --- | --- |
| `prices` | `check` |
| `providers` | `list`, `retrieve` |
| `corridors` | `search` |
| `eligibility` | `check` |
| `compare()` | 2 to 4 providers side by side |
| `capabilities` | `list`, `list_all` / `alist_all` (auto-paginating) |
| `changes` | `list` |
| `watchlists` | `list`, `create`, `retrieve`, `update`, `delete`, `alerts` |
| `search()`, `quote()` | policy preview, live ranked quotes (Pro) |
| `connections` | `list` |
| `decisions` | `create`, `retrieve`, `revalidate`, `events`, `evidence` |
| `policies` | `list`, `create`, `retrieve`, `create_version`, `simulate`, `activate` |
| `beneficiaries` | `list`, `create`, `archive` |
| `routes` | `plan` |
| `payments` | `list`, `create`, `retrieve`, `submit`, `cancel` |
| `webhook_endpoints` | `list`, `create`, `delete` |

Each method maps to one REST path, so the [API reference](https://www.railor.xyz/docs) applies unchanged. For anything not wrapped yet: `railor.request("GET", "/v1/...")`.

## Paying safely

`payments.create` decides and plans; it does not send. `payments.submit` sends, and exactly one submit wins. Pass an idempotency key so a retried create can never double up:

```python
payment = railor.payments.create(
    beneficiary_id="ben_...",
    intent={"source_entity_country": "IN", "destination_country": "AE", "destination_currency": "AED", "source_asset": "USDC", "amount": 250},
    idempotency_key="invoice-1042",
)
railor.payments.submit(payment["id"])
```

Reads and keyed writes retry on network errors, 429 and 5xx with exponential backoff (honouring `Retry-After`, `max_retries=2` by default). A write without an idempotency key, such as `submit`, is never retried automatically.

## Verifying webhooks

Verify against the raw body before parsing it.

```python
from railor import RailorSignatureError, webhooks

try:
    event = webhooks.construct_event(WEBHOOK_SECRET, request.headers.get("Railor-Signature"), request.body)
except RailorSignatureError:
    return Response(status=400)

if event["type"] == "payment.submitted":
    ...
```

Deliveries older than five minutes are rejected; change that with `tolerance_seconds=`.

## Errors

```python
from railor import RailorAPIError, RailorConnectionError

try:
    railor.providers.retrieve("nope")
except RailorAPIError as error:
    print(error.status, error.code, error.request_id)
except RailorConnectionError:
    print("could not reach Railor")
```

## Options

| Option | Default |
| --- | --- |
| `api_key` | `RAILOR_API_KEY` |
| `base_url` | `RAILOR_API_URL`, then `https://www.railor.xyz` |
| `timeout` | `30.0` seconds |
| `max_retries` | `2` |
| `http_client` | your own `httpx.Client` / `httpx.AsyncClient` (proxies, mTLS, tests) |

Test keys (`rail_test_...`) never move money. License: MIT.
