import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'errors.dart';

const sdkVersion = '0.1.0';
const defaultBaseUrl = 'https://www.railor.xyz';

typedef Json = Map<String, dynamic>;

Json _drop(Map<String, Object?> values) => {
      for (final entry in values.entries)
        if (entry.value != null) entry.key: entry.value,
    };

String _id(String id) => Uri.encodeComponent(id);

/// The Railor client.
///
/// ```dart
/// final railor = Railor(apiKey: 'rail_test_...');
/// final result = await railor.prices.check(
///   sourceCurrency: 'USD', destinationCurrency: 'INR', amount: 1000);
/// railor.close();
/// ```
///
/// Responses are decoded JSON, exactly as the API sent them. Never put a
/// `rail_live_` key in a shipped mobile app: call Railor from your own server.
class Railor {
  Railor({
    required String apiKey,
    String baseUrl = defaultBaseUrl,
    this.timeout = const Duration(seconds: 30),
    this.maxRetries = 2,
    http.Client? httpClient,
    Future<void> Function(Duration)? sleep,
  })  : assert(apiKey != '',
            'No API key. Find your test key in the dashboard under Developers.'),
        _apiKey = apiKey,
        baseUrl = baseUrl.replaceAll(RegExp(r'/+$'), ''),
        _http = httpClient ?? http.Client(),
        _ownsClient = httpClient == null,
        _sleep = sleep ?? Future<void>.delayed {
    providers = Providers._(this);
    corridors = Corridors._(this);
    eligibility = Eligibility._(this);
    capabilities = Capabilities._(this);
    changes = Changes._(this);
    watchlists = Watchlists._(this);
    connections = Connections._(this);
    decisions = Decisions._(this);
    policies = Policies._(this);
    beneficiaries = Beneficiaries._(this);
    routes = Routes._(this);
    prices = Prices._(this);
    payments = Payments._(this);
    webhookEndpoints = WebhookEndpoints._(this);
  }

  final String baseUrl;
  final Duration timeout;
  final int maxRetries;
  final String _apiKey;
  final http.Client _http;
  final bool _ownsClient;
  final Future<void> Function(Duration) _sleep;

  late final Providers providers;
  late final Corridors corridors;
  late final Eligibility eligibility;
  late final Capabilities capabilities;
  late final Changes changes;
  late final Watchlists watchlists;
  late final Connections connections;
  late final Decisions decisions;
  late final Policies policies;
  late final Beneficiaries beneficiaries;
  late final Routes routes;
  late final Prices prices;
  late final Payments payments;
  late final WebhookEndpoints webhookEndpoints;

  /// POST /v1/compare: 2 to 4 providers on the same dimensions.
  Future<Json> compare(List<String> providers,
          {bool onlyDifferences = false}) =>
      request('POST', '/v1/compare',
          body: {'providers': providers, 'only_differences': onlyDifferences});

  /// POST /v1/search: preview a payment intent against policy and providers. Persists nothing.
  Future<Json> search(
          {required Json intent, String? policyId, String? preference}) =>
      request('POST', '/v1/search',
          body: _drop({
            'intent': intent,
            'policy_id': policyId,
            'preference': preference
          }));

  /// POST /v1/quote: live quotes from every connected provider, ranked. Needs the Pro plan.
  Future<Json> quote({
    required String sourceAsset,
    required String destinationCurrency,
    required num amount,
    String? sourceNetwork,
    String? destinationCountry,
    String? preset,
  }) =>
      request('POST', '/v1/quote',
          body: _drop({
            'source_asset': sourceAsset,
            'source_network': sourceNetwork,
            'destination_currency': destinationCurrency,
            'destination_country': destinationCountry,
            'amount': amount,
            'preset': preset,
          }));

  /// One authenticated call; the escape hatch for any /v1 endpoint not wrapped yet.
  ///
  /// Reads, deletes and writes that carry an `Idempotency-Key` retry on network
  /// errors, 429 and 5xx with exponential backoff. Other writes are sent once.
  Future<Json> request(
    String method,
    String path, {
    Map<String, Object?>? query,
    Json? body,
    Map<String, String>? headers,
  }) async {
    final params = {
      for (final entry in (query ?? const <String, Object?>{}).entries)
        if (entry.value != null) entry.key: '${entry.value}',
    };
    final uri = Uri.parse('$baseUrl$path')
        .replace(queryParameters: params.isEmpty ? null : params);
    final idempotent = method == 'GET' ||
        method == 'DELETE' ||
        (headers?.containsKey('Idempotency-Key') ?? false);
    var attempt = 0;
    while (true) {
      final request = http.Request(method, uri)
        ..headers.addAll({
          'authorization': 'Bearer $_apiKey',
          'accept': 'application/json',
          'user-agent': 'railor-dart/$sdkVersion',
          if (body != null) 'content-type': 'application/json',
          ...?headers,
        });
      if (body != null) request.body = jsonEncode(body);
      http.Response response;
      try {
        response = await http.Response.fromStream(
            await _http.send(request).timeout(timeout));
      } on Object catch (error) {
        if (idempotent && attempt < maxRetries) {
          await _sleep(Duration(milliseconds: 250 * (1 << attempt++)));
          continue;
        }
        throw RailorConnectionException('Could not reach $baseUrl ($error).');
      }
      final retryable =
          response.statusCode == 429 || response.statusCode >= 500;
      if (retryable && idempotent && attempt < maxRetries) {
        final retryAfter =
            double.tryParse(response.headers['retry-after'] ?? '');
        await _sleep(retryAfter != null && retryAfter > 0
            ? Duration(milliseconds: (retryAfter * 1000).round())
            : Duration(milliseconds: 250 * (1 << attempt)));
        attempt++;
        continue;
      }
      Object? decoded;
      try {
        decoded = response.body.isEmpty ? null : jsonDecode(response.body);
      } on FormatException {
        decoded = null;
      }
      final payload = decoded is Map ? Json.from(decoded) : <String, dynamic>{};
      if (response.statusCode >= 400) {
        final error = payload['error'] is Map
            ? Json.from(payload['error'] as Map)
            : <String, dynamic>{};
        throw RailorApiException(
          status: response.statusCode,
          code: (error['code'] as String?) ?? 'http_${response.statusCode}',
          message: (error['message'] as String?) ??
              response.reasonPhrase ??
              'Request failed',
          requestId: (payload['request_id'] as String?) ??
              response.headers['x-request-id'],
        );
      }
      return payload;
    }
  }

  /// Releases the underlying connection pool if this client created it.
  void close() {
    if (_ownsClient) _http.close();
  }
}

class Providers {
  Providers._(this._c);
  final Railor _c;

  /// GET /v1/providers
  Future<Json> list({String? product, String? country}) =>
      _c.request('GET', '/v1/providers',
          query: {'product': product, 'country': country});

  /// GET /v1/providers/{id}
  Future<Json> retrieve(String id) =>
      _c.request('GET', '/v1/providers/${_id(id)}');
}

class Corridors {
  Corridors._(this._c);
  final Railor _c;

  /// POST /v1/corridors/search: every provider checked against a corridor, each verdict with its evidence.
  Future<Json> search({
    String? entityCountry,
    String customerType = 'business',
    String? sourceCountry,
    String? sourceCurrency,
    String? destinationCountry,
    String? sourceAsset,
    String? sourceNetwork,
    String? destinationCurrency,
    String? paymentMethod,
    String? product,
    num? amount,
    String? amountCurrency,
    String? preset,
  }) =>
      _c.request('POST', '/v1/corridors/search',
          body: _drop({
            'entity_country': entityCountry,
            'customer_type': customerType,
            'source_country': sourceCountry,
            'source_currency': sourceCurrency,
            'destination_country': destinationCountry,
            'source_asset': sourceAsset,
            'source_network': sourceNetwork,
            'destination_currency': destinationCurrency,
            'payment_method': paymentMethod,
            'product': product,
            'amount': amount,
            'amount_currency': amountCurrency,
            'preset': preset,
          }));
}

class Eligibility {
  Eligibility._(this._c);
  final Railor _c;

  /// POST /v1/eligibility: could your organization clear onboarding, per provider.
  Future<Json> check({
    String? entityCountry,
    String customerType = 'business',
    String? destinationCountry,
    String? destinationCurrency,
    String? sourceAsset,
    String? product,
    String? provider,
    List<String>? satisfiedRequirements,
  }) =>
      _c.request('POST', '/v1/eligibility',
          body: _drop({
            'entity_country': entityCountry,
            'customer_type': customerType,
            'destination_country': destinationCountry,
            'destination_currency': destinationCurrency,
            'source_asset': sourceAsset,
            'product': product,
            'provider': provider,
            'satisfied_requirements': satisfiedRequirements,
          }));
}

class Capabilities {
  Capabilities._(this._c);
  final Railor _c;

  /// GET /v1/capabilities: one page of raw capability rows with evidence.
  Future<Json> list({
    String? provider,
    String? product,
    String? entityCountry,
    String? destinationCountry,
    String? destinationCurrency,
    String? asset,
    String? network,
    String? availability,
    int? limit,
    String? startingAfter,
  }) =>
      _c.request('GET', '/v1/capabilities', query: {
        'provider': provider,
        'product': product,
        'entity_country': entityCountry,
        'destination_country': destinationCountry,
        'destination_currency': destinationCurrency,
        'asset': asset,
        'network': network,
        'availability': availability,
        'limit': limit,
        'starting_after': startingAfter,
      });

  /// Every matching capability, following `has_more` cursors for you.
  Stream<Json> listAll({
    String? provider,
    String? product,
    String? entityCountry,
    String? destinationCountry,
    String? destinationCurrency,
    String? asset,
    String? network,
    String? availability,
    int? limit,
  }) async* {
    String? cursor;
    while (true) {
      final page = await list(
        provider: provider,
        product: product,
        entityCountry: entityCountry,
        destinationCountry: destinationCountry,
        destinationCurrency: destinationCurrency,
        asset: asset,
        network: network,
        availability: availability,
        limit: limit,
        startingAfter: cursor,
      );
      final data = (page['data'] as List<dynamic>? ?? const [])
          .cast<Map<String, dynamic>>();
      for (final row in data) {
        yield row;
      }
      if (page['has_more'] != true || data.isEmpty) return;
      cursor = data.last['id'] as String?;
      if (cursor == null) return;
    }
  }
}

class Changes {
  Changes._(this._c);
  final Railor _c;

  /// GET /v1/changes: detected provider changes, newest first. `since` is "7d", "24h" or an ISO date.
  Future<Json> list({int? limit, String? provider, String? since}) =>
      _c.request('GET', '/v1/changes',
          query: {'limit': limit, 'provider': provider, 'since': since});
}

class Watchlists {
  Watchlists._(this._c);
  final Railor _c;

  Future<Json> list() => _c.request('GET', '/v1/watchlists');

  /// POST /v1/watchlists: arm a monitor. Idempotent per target.
  Future<Json> create({
    required String targetType,
    required String targetId,
    String? label,
    List<String>? kinds,
    bool? channelEmail,
    String? digest,
  }) =>
      _c.request('POST', '/v1/watchlists',
          body: _drop({
            'target_type': targetType,
            'target_id': targetId,
            'label': label,
            'kinds': kinds,
            'channel_email': channelEmail,
            'digest': digest,
          }));

  Future<Json> retrieve(String id) =>
      _c.request('GET', '/v1/watchlists/${_id(id)}');

  Future<Json> update(String id,
          {String? label,
          List<String>? kinds,
          bool? channelEmail,
          String? digest}) =>
      _c.request('PATCH', '/v1/watchlists/${_id(id)}',
          body: _drop({
            'label': label,
            'kinds': kinds,
            'channel_email': channelEmail,
            'digest': digest
          }));

  Future<Json> delete(String id) =>
      _c.request('DELETE', '/v1/watchlists/${_id(id)}');

  Future<Json> alerts(String id, {int limit = 25}) =>
      _c.request('GET', '/v1/watchlists/${_id(id)}/alerts',
          query: {'limit': limit});
}

class Connections {
  Connections._(this._c);
  final Railor _c;

  /// GET /v1/connections: live status of every connected provider.
  Future<Json> list() => _c.request('GET', '/v1/connections');
}

class Decisions {
  Decisions._(this._c);
  final Railor _c;

  /// POST /v1/decisions: evaluate a payment intent under policy. Never moves money.
  Future<Json> create(
          {required Json intent,
          String? policyId,
          String? mode,
          Json? proposedExecutor}) =>
      _c.request('POST', '/v1/decisions',
          body: _drop({
            'intent': intent,
            'policy_id': policyId,
            'mode': mode,
            'proposed_executor': proposedExecutor
          }));

  Future<Json> retrieve(String id) =>
      _c.request('GET', '/v1/decisions/${_id(id)}');

  Future<Json> revalidate(String id, {String? detail}) =>
      _c.request('POST', '/v1/decisions/${_id(id)}/revalidate',
          body: _drop({'detail': detail}));

  /// The audit trail.
  Future<Json> events(String id) =>
      _c.request('GET', '/v1/decisions/${_id(id)}/events');

  /// The sources the decision rests on.
  Future<Json> evidence(String id) =>
      _c.request('GET', '/v1/decisions/${_id(id)}/evidence');
}

class Policies {
  Policies._(this._c);
  final Railor _c;

  Future<Json> list() => _c.request('GET', '/v1/policies');

  Future<Json> create({required String name, Json? rules}) =>
      _c.request('POST', '/v1/policies',
          body: _drop({'name': name, 'rules': rules}));

  Future<Json> retrieve(String id) =>
      _c.request('GET', '/v1/policies/${_id(id)}');

  /// Saves new rules as a draft version.
  Future<Json> createVersion(String id, {required Json rules}) =>
      _c.request('POST', '/v1/policies/${_id(id)}/versions',
          body: {'rules': rules});

  Future<Json> activate(String id, {String? versionId}) =>
      _c.request('POST', '/v1/policies/${_id(id)}/activate',
          body: _drop({'version_id': versionId}));

  /// Diffs one intent across two versions. Read-only.
  Future<Json> simulate(String id,
          {required Json intent,
          String? versionId,
          String? versionIdB,
          Json? rulesB}) =>
      _c.request('POST', '/v1/policies/${_id(id)}/simulate',
          body: _drop({
            'intent': intent,
            'version_id': versionId,
            'version_id_b': versionIdB,
            'rules_b': rulesB
          }));
}

class Beneficiaries {
  Beneficiaries._(this._c);
  final Railor _c;

  /// Masked hints only; account details never leave Railor.
  Future<Json> list() => _c.request('GET', '/v1/beneficiaries');

  Future<Json> create({
    required String holderType,
    required String holderName,
    required String country,
    required String currency,
    required String method,
    required Map<String, String> details,
    String? network,
    String? label,
  }) =>
      _c.request('POST', '/v1/beneficiaries',
          body: _drop({
            'holder_type': holderType,
            'holder_name': holderName,
            'country': country,
            'currency': currency,
            'method': method,
            'network': network,
            'label': label,
            'details': details,
          }));

  Future<Json> archive(String id) =>
      _c.request('DELETE', '/v1/beneficiaries/${_id(id)}');
}

class Routes {
  Routes._(this._c);
  final Railor _c;

  /// POST /v1/routes: policy verdict, ranked providers and exclusions, nothing created.
  Future<Json> plan({required Json intent, String? provider}) =>
      _c.request('POST', '/v1/routes',
          body: _drop({'intent': intent, 'provider': provider}));
}

class Prices {
  Prices._(this._c);
  final Railor _c;

  /// POST /v1/prices: what arrives through each provider; every row carries its `basis`.
  ///
  /// [context] is `{profile, country, direction, purpose}` for a profile-specific comparison.
  Future<Json> check({
    required String sourceCurrency,
    required String destinationCurrency,
    required num amount,
    String? destinationCountry,
    bool includeMarket = false,
    Map<String, String>? context,
  }) =>
      _c.request('POST', '/v1/prices',
          body: _drop({
            'source_currency': sourceCurrency,
            'destination_currency': destinationCurrency,
            'amount': amount,
            'destination_country': destinationCountry,
            'include_market': includeMarket,
            'context': context,
          }));
}

class Payments {
  Payments._(this._c);
  final Railor _c;

  Future<Json> list({String? status, int? limit}) =>
      _c.request('GET', '/v1/payments',
          query: {'status': status, 'limit': limit});

  /// POST /v1/payments: policy decision and route plan. Does not send; call [submit].
  Future<Json> create({
    required String beneficiaryId,
    required Json intent,
    String? provider,
    String? reference,
    String? idempotencyKey,
  }) =>
      _c.request('POST', '/v1/payments',
          body: _drop({
            'beneficiary_id': beneficiaryId,
            'intent': intent,
            'provider': provider,
            'reference': reference
          }),
          headers: idempotencyKey == null
              ? null
              : {'Idempotency-Key': idempotencyKey});

  Future<Json> retrieve(String id) =>
      _c.request('GET', '/v1/payments/${_id(id)}');

  /// Sends it. Exactly one submit wins, and it is never retried automatically.
  Future<Json> submit(String id) =>
      _c.request('POST', '/v1/payments/${_id(id)}/submit');

  /// Only before a provider has it.
  Future<Json> cancel(String id) =>
      _c.request('POST', '/v1/payments/${_id(id)}/cancel');
}

class WebhookEndpoints {
  WebhookEndpoints._(this._c);
  final Railor _c;

  Future<Json> list() => _c.request('GET', '/v1/webhook_endpoints');

  /// The signing secret is in this response only.
  Future<Json> create(
          {required String url, List<String>? events, String? description}) =>
      _c.request('POST', '/v1/webhook_endpoints',
          body: _drop(
              {'url': url, 'events': events, 'description': description}));

  Future<Json> delete(String id) =>
      _c.request('DELETE', '/v1/webhook_endpoints/${_id(id)}');
}
