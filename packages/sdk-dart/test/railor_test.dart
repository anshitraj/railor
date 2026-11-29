import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:railor/railor.dart';
import 'package:test/test.dart';

const base = 'http://railor.test';

http.Response ok([Object? body]) => http.Response(
    jsonEncode(body ?? {'object': 'list', 'data': [], 'has_more': false}), 200);

Railor make(
  http.Response Function(http.Request request, int call) handler, {
  List<http.Request>? seen,
  int maxRetries = 2,
  List<Duration>? sleeps,
}) {
  var calls = 0;
  return Railor(
    apiKey: 'rail_test_fixture',
    baseUrl: base,
    maxRetries: maxRetries,
    sleep: (d) async => sleeps?.add(d),
    httpClient: MockClient((request) async {
      seen?.add(request);
      return handler(request, ++calls);
    }),
  );
}

void main() {
  test('sends bearer auth, a user agent and drops null query params', () async {
    final seen = <http.Request>[];
    final railor = make((r, n) => ok(), seen: seen);
    await railor.providers.list(country: 'IN');
    expect(seen.single.headers['authorization'], 'Bearer rail_test_fixture');
    expect(seen.single.headers['user-agent'], startsWith('railor-dart/'));
    expect(seen.single.url.toString(), '$base/v1/providers?country=IN');
  });

  test('posts snake_case prices and omits missing context', () async {
    final seen = <http.Request>[];
    final railor = make((r, n) => ok({'object': 'price_check'}), seen: seen);
    await railor.prices.check(
        sourceCurrency: 'USD',
        destinationCurrency: 'INR',
        amount: 1000,
        includeMarket: true);
    expect(jsonDecode(seen.single.body), {
      'source_currency': 'USD',
      'destination_currency': 'INR',
      'amount': 1000,
      'include_market': true,
    });
  });

  test('new endpoints hit the right paths', () async {
    final seen = <http.Request>[];
    final railor = make((r, n) => ok({'object': 'x'}), seen: seen);
    final intent = {
      'sourceEntityCountry': 'IN',
      'destinationCountry': 'AE',
      'amount': 10
    };
    await railor.search(intent: intent, policyId: 'pol_1');
    await railor.quote(
        sourceAsset: 'USDC', destinationCurrency: 'AED', amount: 5);
    await railor.connections.list();
    await railor.policies.simulate('pol_1', intent: intent, versionIdB: 'v2');
    await railor.decisions.create(intent: intent, mode: 'optimize');
    expect(seen.map((r) => '${r.method} ${r.url.path}').toList(), [
      'POST /v1/search',
      'POST /v1/quote',
      'GET /v1/connections',
      'POST /v1/policies/pol_1/simulate',
      'POST /v1/decisions',
    ]);
  });

  test('API errors carry status, code and request id', () async {
    final railor = make((r, n) => http.Response(
        jsonEncode({
          'error': {
            'code': 'provider_not_found',
            'message': 'No such provider.'
          },
          'request_id': 'req_9',
        }),
        404));
    await expectLater(
      railor.providers.retrieve('nope'),
      throwsA(isA<RailorApiException>()
          .having((e) => e.status, 'status', 404)
          .having((e) => e.code, 'code', 'provider_not_found')
          .having((e) => e.requestId, 'requestId', 'req_9')),
    );
  });

  test('non-JSON error bodies do not leak decode errors', () async {
    final railor = make(
        (r, n) => http.Response('<html>bad gateway</html>', 502),
        maxRetries: 0);
    await expectLater(
        railor.providers.list(),
        throwsA(isA<RailorApiException>()
            .having((e) => e.code, 'code', 'http_502')));
  });

  test('reads retry on 503 and 429 (honouring Retry-After), then succeed',
      () async {
    final seen = <http.Request>[];
    final sleeps = <Duration>[];
    final responses = [
      http.Response('{}', 503),
      http.Response('{}', 429, headers: {'retry-after': '2'}),
      ok(),
    ];
    final railor = make((r, n) => responses[n - 1], seen: seen, sleeps: sleeps);
    await railor.providers.list();
    expect(seen, hasLength(3));
    expect(sleeps,
        [const Duration(milliseconds: 250), const Duration(seconds: 2)]);
  });

  test('submit is never retried but a keyed create is', () async {
    final seen = <http.Request>[];
    final railor = make(
      (r, n) => http.Response(
          jsonEncode({
            'error': {'code': 'unavailable', 'message': 'x'}
          }),
          503),
      seen: seen,
      maxRetries: 3,
    );
    await expectLater(
        railor.payments.submit('pay_1'), throwsA(isA<RailorApiException>()));
    expect(seen, hasLength(1));

    final seen2 = <http.Request>[];
    final responses = [
      http.Response('{}', 503),
      ok({'object': 'payment', 'id': 'pay_1'})
    ];
    final keyed = make((r, n) => responses[n - 1], seen: seen2, maxRetries: 1);
    final payment = await keyed.payments.create(
        beneficiaryId: 'ben',
        intent: {'amount': 1},
        idempotencyKey: 'invoice-1');
    expect(payment['id'], 'pay_1');
    expect(seen2, hasLength(2));
    expect(seen2[1].headers['Idempotency-Key'], 'invoice-1');
  });

  test('connection failures become RailorConnectionException', () async {
    final railor = Railor(
      apiKey: 'k',
      baseUrl: base,
      maxRetries: 1,
      sleep: (_) async {},
      httpClient:
          MockClient((request) async => throw http.ClientException('refused')),
    );
    await expectLater(
        railor.providers.list(), throwsA(isA<RailorConnectionException>()));
  });

  test('listAll follows cursors', () async {
    final seen = <http.Request>[];
    final pages = [
      ok({
        'object': 'list',
        'data': [
          {'id': 'a'},
          {'id': 'b'}
        ],
        'has_more': true
      }),
      ok({
        'object': 'list',
        'data': [
          {'id': 'c'}
        ],
        'has_more': false
      }),
    ];
    final railor = make((r, n) => pages[n - 1], seen: seen);
    final ids = await railor.capabilities
        .listAll(limit: 2)
        .map((row) => row['id'])
        .toList();
    expect(ids, ['a', 'b', 'c']);
    expect(seen[1].url.queryParameters['starting_after'], 'b');
  });

  group('webhooks', () {
    const secret = 'whsec_fixture';
    const body =
        '{"id":"evt_1","type":"payment.submitted","data":{"id":"pay_1"}}';
    const t = 1800000000;
    final now = DateTime.fromMillisecondsSinceEpoch(t * 1000, isUtc: true);

    test('signature matches the server format', () {
      final expected =
          Hmac(sha256, utf8.encode(secret)).convert(utf8.encode('$t.$body'));
      expect(RailorWebhooks.sign(secret, t, body), 't=$t,v1=$expected');
    });

    test('verify rejects tampering, wrong secret, stale and malformed headers',
        () {
      final header = RailorWebhooks.sign(secret, t, body);
      expect(RailorWebhooks.verify(secret, header, body, now: now), isTrue);
      expect(
          RailorWebhooks.verify(secret, header, '$body ', now: now), isFalse);
      expect(RailorWebhooks.verify('other', header, body, now: now), isFalse);
      expect(
          RailorWebhooks.verify(secret, header, body,
              now: now.add(const Duration(seconds: 301))),
          isFalse);
      expect(
        RailorWebhooks.verify(secret, header, body,
            now: now.add(const Duration(seconds: 301)),
            tolerance: const Duration(minutes: 10)),
        isTrue,
      );
      expect(RailorWebhooks.verify(secret, 'garbage', body, now: now), isFalse);
    });

    test('constructEvent returns the event or throws', () {
      final header = RailorWebhooks.sign(secret, t, body);
      expect(
          RailorWebhooks.constructEvent(secret, header, body, now: now)['type'],
          'payment.submitted');
      expect(() => RailorWebhooks.constructEvent(secret, null, body, now: now),
          throwsA(isA<RailorSignatureException>()));
      expect(
          () => RailorWebhooks.constructEvent(secret, header, '{}', now: now),
          throwsA(isA<RailorSignatureException>()));
    });
  });
}
