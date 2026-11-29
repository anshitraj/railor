/// Everything this client throws: the request never reached Railor, Railor
/// answered with an error, or a webhook delivery failed verification.
class RailorException implements Exception {
  RailorException(this.message);

  final String message;

  @override
  String toString() => '$runtimeType: $message';
}

/// The request never reached Railor: network, DNS or timeout failure.
class RailorConnectionException extends RailorException {
  RailorConnectionException(super.message);
}

/// Railor received the request and answered with an error.
class RailorApiException extends RailorException {
  RailorApiException({
    required this.status,
    required this.code,
    required String message,
    this.requestId,
  }) : super('$code: $message');

  final int status;
  final String code;
  final String? requestId;
}

/// A webhook delivery is not authentic, is too old, or is not valid JSON.
class RailorSignatureException extends RailorException {
  RailorSignatureException(super.message);
}
