from __future__ import annotations

import os
from typing import Any

import httpx

from . import webhooks
from ._http import AsyncTransport, Transport
from ._util import drop_none
from ._version import __version__
from .resources.capabilities import Capabilities
from .resources.changes import Changes
from .resources.corridors import Corridors
from .resources.eligibility import Eligibility
from .resources.governance import Connections, Decisions, Policies, WebhookEndpoints
from .resources.payments import Beneficiaries, Payments, Prices, Routes
from .resources.providers import Providers
from .resources.watchlists import Watchlists

DEFAULT_BASE_URL = "https://www.railor.xyz"


def _resolve(api_key: str | None, base_url: str | None) -> tuple[str, str]:
    key = api_key or os.environ.get("RAILOR_API_KEY")
    if not key:
        raise ValueError(
            "No API key. Pass api_key=... or set the RAILOR_API_KEY environment "
            "variable. Find your test key in the dashboard under Developers."
        )
    return key, (base_url or os.environ.get("RAILOR_API_URL") or DEFAULT_BASE_URL).strip().rstrip("/")


class _Resources:
    """Resource wiring shared by the sync and async clients."""

    _transport: Any

    def _attach(self, transport: Any) -> None:
        self._transport = transport
        self.providers = Providers(transport)
        self.corridors = Corridors(transport)
        self.eligibility = Eligibility(transport)
        self.changes = Changes(transport)
        self.watchlists = Watchlists(transport)
        self.capabilities = Capabilities(transport)
        self.connections = Connections(transport)
        self.decisions = Decisions(transport)
        self.policies = Policies(transport)
        self.beneficiaries = Beneficiaries(transport)
        self.routes = Routes(transport)
        self.prices = Prices(transport)
        self.payments = Payments(transport)
        self.webhook_endpoints = WebhookEndpoints(transport)
        self.webhooks = webhooks

    def compare(self, providers: list[str], *, only_differences: bool = False) -> Any:
        """POST /v1/compare — 2–4 providers on the same dimensions."""
        return self._transport.post("/v1/compare", body={"providers": providers, "only_differences": only_differences})

    def search(self, *, intent: dict[str, Any], policy_id: str | None = None, preference: str | None = None) -> Any:
        """POST /v1/search — preview a payment intent against policy and providers. Persists nothing."""
        return self._transport.post("/v1/search", body=drop_none({"intent": intent, "policy_id": policy_id, "preference": preference}))

    def quote(
        self,
        *,
        source_asset: str,
        destination_currency: str,
        amount: float,
        source_network: str | None = None,
        destination_country: str | None = None,
        preset: str | None = None,
    ) -> Any:
        """POST /v1/quote — live quotes from every connected provider, ranked. Needs the Pro plan."""
        return self._transport.post(
            "/v1/quote",
            body=drop_none(
                {
                    "source_asset": source_asset,
                    "source_network": source_network,
                    "destination_currency": destination_currency,
                    "destination_country": destination_country,
                    "amount": amount,
                    "preset": preset,
                }
            ),
        )

    def request(self, method: str, path: str, **kwargs: Any) -> Any:
        """Escape hatch for any /v1 endpoint not wrapped yet."""
        return self._transport.request(method, path, **kwargs)


class Railor(_Resources):
    """
        from railor import Railor

        railor = Railor()  # reads RAILOR_API_KEY
        railor.prices.check(source_currency="USD", destination_currency="INR", amount=1000)

    Use it as a context manager (or call ``close()``) to release connections.
    """

    def __init__(
        self,
        api_key: str | None = None,
        *,
        base_url: str | None = None,
        timeout: float = 30.0,
        max_retries: int = 2,
        http_client: httpx.Client | None = None,
    ) -> None:
        key, url = _resolve(api_key, base_url)
        self._attach(Transport(url, key, timeout=timeout, max_retries=max_retries, http_client=http_client, version=__version__))

    def close(self) -> None:
        self._transport.close()

    def __enter__(self) -> "Railor":
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()


class AsyncRailor(_Resources):
    """The same client for asyncio: every resource method returns an awaitable.

        async with AsyncRailor() as railor:
            result = await railor.prices.check(source_currency="USD", destination_currency="INR", amount=1000)
    """

    def __init__(
        self,
        api_key: str | None = None,
        *,
        base_url: str | None = None,
        timeout: float = 30.0,
        max_retries: int = 2,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        key, url = _resolve(api_key, base_url)
        self._attach(AsyncTransport(url, key, timeout=timeout, max_retries=max_retries, http_client=http_client, version=__version__))

    async def aclose(self) -> None:
        await self._transport.aclose()

    async def __aenter__(self) -> "AsyncRailor":
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self.aclose()
