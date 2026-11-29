# Changelog

## 0.2.0

- `AsyncRailor` for asyncio; every resource method is awaitable (`alist_all` for pagination).
- Retries with backoff on reads and idempotency-keyed writes; `max_retries`, `http_client` options.
- Webhook verification: `railor.webhooks.verify`, `construct_event`, `sign`, and `RailorSignatureError`.
- New resources: `decisions`, `policies` (incl. `simulate`), `connections`, `webhook_endpoints`; new methods `search` and `quote`; `request` escape hatch.
- `RailorAPIError.request_id`; `User-Agent: railor-python/<version>`.
- Package ready to publish: license, README, typed, sdist and wheel metadata.

## 0.1.0

- Initial client: providers, corridors, eligibility, compare, capabilities, changes, watchlists, beneficiaries, routes, prices, payments.
