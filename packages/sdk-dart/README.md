# railor

Dart and Flutter client for the [Railor](https://www.railor.xyz) API. Compare what actually arrives through each provider, check routes and eligibility, decide payments under your policy, and verify webhooks. Pure Dart (works in Flutter, server-side Dart and the web), with `http` and `crypto` as the only dependencies.

```yaml
dependencies:
  railor: ^0.1.0
```

## Quick start

```dart
import 'package:railor/railor.dart';

Future<void> main() async {
  final railor = Railor(apiKey: 'rail_test_...');

  final result = await railor.prices.check(
    sourceCurrency: 'USD',
    destinationCurrency: 'INR',
    destinationCountry: 'IN',
    amount: 1000,
  );
  for (final row in result['data'] as List<dynamic>) {
    print(row);
  }

  railor.close();
}
```

Responses are decoded JSON (`Map<String, dynamic>`), exactly as the API sent them.

## Keep live keys off devices

A key shipped inside a mobile app can be extracted. Use `rail_test_` keys in development, and in production call Railor from your own backend (or a thin proxy that adds the key) and have the app talk to that. Read-only comparisons for display are the only thing that should ever run from a device, and even then through your server.

## Resources

`prices.check`, `providers.list/retrieve`, `corridors.search`, `eligibility.check`, `compare`, `capabilities.list/listAll` (a `Stream`), `changes.list`, `watchlists.*`, `search`, `quote`, `connections.list`, `decisions.*`, `policies.*` (including `simulate`), `beneficiaries.*`, `routes.plan`, `payments.*`, `webhookEndpoints.*`. Each maps to one REST path, so the [API reference](https://www.railor.xyz/docs) applies unchanged. For anything not wrapped yet: `railor.request('GET', '/v1/...')`.

## Paying safely

`payments.create` decides and plans; it does not send. `payments.submit` sends, and exactly one submit wins. Pass an idempotency key so a retried create can never double up. Reads and keyed writes retry on network errors, 429 and 5xx with backoff; a write without a key, such as `submit`, is never retried automatically.

## Verifying webhooks (server-side Dart)

```dart
try {
  final event = RailorWebhooks.constructEvent(secret, request.headers['railor-signature'], rawBody);
  if (event['type'] == 'payment.submitted') { /* ... */ }
} on RailorSignatureException {
  // respond 400
}
```

## Errors

`RailorApiException` (`status`, `code`, `requestId`), `RailorConnectionException`, `RailorSignatureException`, all extending `RailorException`.

## Options

`baseUrl` (default `https://www.railor.xyz`), `timeout` (30 s), `maxRetries` (2), `httpClient` (bring your own `http.Client`).

License: MIT.
