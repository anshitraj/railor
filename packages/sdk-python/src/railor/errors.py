"""Everything this client raises. Three failure modes only: the request never
reached Railor, Railor answered with an error, or a webhook delivery failed
verification — never a bare httpx/JSON exception leaking through to caller code.
"""

from __future__ import annotations


class RailorError(Exception):
    """Base class for every error raised by this client."""


class RailorConnectionError(RailorError):
    """The request never reached Railor — network, DNS or timeout failure."""


class RailorAPIError(RailorError):
    """Railor received the request and answered with an error."""

    def __init__(self, status: int, code: str, message: str, request_id: str | None = None) -> None:
        super().__init__(f"{code}: {message}")
        self.status = status
        self.code = code
        self.message = message
        self.request_id = request_id


class RailorSignatureError(RailorError):
    """A webhook delivery is not authentic, is too old, or is not valid JSON."""
