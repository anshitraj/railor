"""Webhook verification.

Railor signs each delivery with ``Railor-Signature: t=<unix seconds>,v1=<hex
HMAC-SHA256(secret, "<t>.<raw body>")>``. Verify against the raw request body,
before any JSON parsing::

    event = railor.webhooks.construct_event(secret, request.headers.get("Railor-Signature"), request.body)
"""

from __future__ import annotations

import hashlib
import hmac
import json
import time
from typing import Any

from .errors import RailorSignatureError

DEFAULT_TOLERANCE_SECONDS = 300


def _as_text(body: str | bytes) -> str:
    return body.decode("utf-8") if isinstance(body, (bytes, bytearray)) else body


def sign(secret: str, timestamp: int, body: str | bytes) -> str:
    """The header Railor sends. Useful in tests."""
    digest = hmac.new(secret.encode(), f"{timestamp}.{_as_text(body)}".encode(), hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={digest}"


def verify(
    secret: str,
    header: str,
    body: str | bytes,
    *,
    tolerance_seconds: int = DEFAULT_TOLERANCE_SECONDS,
    now: float | None = None,
) -> bool:
    """True only for a matching signature inside the tolerance window."""
    parts: dict[str, str] = {}
    for piece in header.split(","):
        key, sep, value = piece.partition("=")
        if sep and key.strip():
            parts[key.strip()] = value.strip()
    try:
        timestamp = int(parts["t"])
        signature = parts["v1"]
    except (KeyError, ValueError):
        return False
    current = time.time() if now is None else now
    if abs(current - timestamp) > tolerance_seconds:
        return False
    expected = sign(secret, timestamp, body).split("v1=", 1)[1]
    return hmac.compare_digest(expected, signature)


def construct_event(
    secret: str,
    header: str | None,
    body: str | bytes,
    *,
    tolerance_seconds: int = DEFAULT_TOLERANCE_SECONDS,
    now: float | None = None,
) -> dict[str, Any]:
    """Verify a delivery and return the parsed event, or raise :class:`RailorSignatureError`."""
    if not header:
        raise RailorSignatureError("Missing Railor-Signature header.")
    if not verify(secret, header, body, tolerance_seconds=tolerance_seconds, now=now):
        raise RailorSignatureError("Signature does not match, or the delivery is outside the allowed time window.")
    try:
        event = json.loads(_as_text(body))
    except ValueError as exc:
        raise RailorSignatureError("The signed body is not valid JSON.") from exc
    return event
