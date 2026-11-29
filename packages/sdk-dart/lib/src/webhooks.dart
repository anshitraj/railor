import 'dart:convert';

import 'package:crypto/crypto.dart';

import 'errors.dart';

/// Webhook verification.
///
/// Railor signs each delivery with
/// `Railor-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`.
/// Verify against the raw request body, before any JSON parsing.
class RailorWebhooks {
  const RailorWebhooks._();

  static const defaultTolerance = Duration(minutes: 5);

  /// The header Railor sends. Useful in tests.
  static String sign(String secret, int timestamp, String body) {
    final digest = Hmac(sha256, utf8.encode(secret))
        .convert(utf8.encode('$timestamp.$body'));
    return 't=$timestamp,v1=$digest';
  }

  /// True only for a matching signature inside the tolerance window.
  static bool verify(
    String secret,
    String header,
    String body, {
    Duration tolerance = defaultTolerance,
    DateTime? now,
  }) {
    final parts = <String, String>{};
    for (final piece in header.split(',')) {
      final index = piece.indexOf('=');
      if (index > 0) {
        parts[piece.substring(0, index).trim()] =
            piece.substring(index + 1).trim();
      }
    }
    final timestamp = int.tryParse(parts['t'] ?? '');
    final signature = parts['v1'];
    if (timestamp == null || signature == null) return false;
    final current = (now ?? DateTime.now()).millisecondsSinceEpoch / 1000;
    if ((current - timestamp).abs() > tolerance.inSeconds) return false;
    final expected = sign(secret, timestamp, body).split('v1=').last;
    return _constantTimeEquals(expected, signature);
  }

  /// Verifies a delivery and returns the parsed event, or throws [RailorSignatureException].
  static Map<String, dynamic> constructEvent(
    String secret,
    String? header,
    String body, {
    Duration tolerance = defaultTolerance,
    DateTime? now,
  }) {
    if (header == null || header.isEmpty) {
      throw RailorSignatureException('Missing Railor-Signature header.');
    }
    if (!verify(secret, header, body, tolerance: tolerance, now: now)) {
      throw RailorSignatureException(
          'Signature does not match, or the delivery is outside the allowed time window.');
    }
    try {
      return Map<String, dynamic>.from(jsonDecode(body) as Map);
    } on Object {
      throw RailorSignatureException('The signed body is not valid JSON.');
    }
  }

  static bool _constantTimeEquals(String a, String b) {
    if (a.length != b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      diff |= a.codeUnitAt(i) ^ b.codeUnitAt(i);
    }
    return diff == 0;
  }
}
