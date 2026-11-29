"""Authenticated HTTP transport over Railor's /v1 API.

Every resource method is one call into a transport, so the value returned is
exactly what the API sent. ``Transport`` is synchronous; ``AsyncTransport``
exposes the same methods as coroutines, which is how the resource classes serve
both ``Railor`` and ``AsyncRailor`` without being written twice.

Retries follow the same rule as the TypeScript SDK: reads, deletes and writes
that carry an ``Idempotency-Key`` are retried on network errors, 429 and 5xx
with exponential backoff (honouring ``Retry-After``). Any other write is sent
exactly once.
"""

from __future__ import annotations

import asyncio
import time
from typing import Any

import httpx

from .errors import RailorAPIError, RailorConnectionError

USER_AGENT = "railor-python"


def _is_idempotent(method: str, headers: dict[str, str] | None) -> bool:
    return method in ("GET", "DELETE") or bool(headers and headers.get("Idempotency-Key"))


def _backoff(attempt: int, retry_after: str | None) -> float:
    try:
        seconds = float(retry_after) if retry_after is not None else 0.0
    except ValueError:
        seconds = 0.0
    return seconds if seconds > 0 else 0.25 * (2**attempt)


def _clean(query: dict[str, Any] | None) -> dict[str, Any]:
    return {k: v for k, v in (query or {}).items() if v is not None}


def _raise_for_error(response: httpx.Response) -> Any:
    try:
        data = response.json()
    except ValueError:
        data = None
    if response.is_error:
        payload = data if isinstance(data, dict) else {}
        error = payload.get("error") if isinstance(payload.get("error"), dict) else {}
        raise RailorAPIError(
            response.status_code,
            error.get("code", f"http_{response.status_code}"),
            error.get("message", response.reason_phrase),
            request_id=payload.get("request_id") or response.headers.get("x-request-id"),
        )
    return data


def _headers(api_key: str, version: str) -> dict[str, str]:
    return {
        "authorization": f"Bearer {api_key}",
        "accept": "application/json",
        "user-agent": f"{USER_AGENT}/{version}",
    }


class Transport:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        *,
        timeout: float = 30.0,
        max_retries: int = 2,
        http_client: httpx.Client | None = None,
        version: str = "0",
    ) -> None:
        self._max_retries = max(0, max_retries)
        self._owns_client = http_client is None
        self._client = http_client or httpx.Client(timeout=timeout)
        self._client.base_url = httpx.URL(base_url.rstrip("/"))
        self._client.headers.update(_headers(api_key, version))

    def request(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, Any] | None = None,
        body: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> Any:
        idempotent = _is_idempotent(method, headers)
        attempt = 0
        while True:
            try:
                response = self._client.request(method, path, params=_clean(query), json=body, headers=headers)
            except httpx.RequestError as exc:
                if idempotent and attempt < self._max_retries:
                    time.sleep(_backoff(attempt, None))
                    attempt += 1
                    continue
                raise RailorConnectionError(f"Could not reach {self._client.base_url} ({exc}).") from exc
            if (response.status_code == 429 or response.status_code >= 500) and idempotent and attempt < self._max_retries:
                time.sleep(_backoff(attempt, response.headers.get("retry-after")))
                attempt += 1
                continue
            return _raise_for_error(response)

    def get(self, path: str, *, query: dict[str, Any] | None = None) -> Any:
        return self.request("GET", path, query=query)

    def post(self, path: str, *, body: dict[str, Any] | None = None) -> Any:
        return self.request("POST", path, body=body)

    def patch(self, path: str, *, body: dict[str, Any] | None = None) -> Any:
        return self.request("PATCH", path, body=body)

    def delete(self, path: str) -> Any:
        return self.request("DELETE", path)

    def close(self) -> None:
        if self._owns_client:
            self._client.close()


class AsyncTransport:
    """Same surface as :class:`Transport`; every method is a coroutine."""

    def __init__(
        self,
        base_url: str,
        api_key: str,
        *,
        timeout: float = 30.0,
        max_retries: int = 2,
        http_client: httpx.AsyncClient | None = None,
        version: str = "0",
    ) -> None:
        self._max_retries = max(0, max_retries)
        self._owns_client = http_client is None
        self._client = http_client or httpx.AsyncClient(timeout=timeout)
        self._client.base_url = httpx.URL(base_url.rstrip("/"))
        self._client.headers.update(_headers(api_key, version))

    async def request(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, Any] | None = None,
        body: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> Any:
        idempotent = _is_idempotent(method, headers)
        attempt = 0
        while True:
            try:
                response = await self._client.request(method, path, params=_clean(query), json=body, headers=headers)
            except httpx.RequestError as exc:
                if idempotent and attempt < self._max_retries:
                    await asyncio.sleep(_backoff(attempt, None))
                    attempt += 1
                    continue
                raise RailorConnectionError(f"Could not reach {self._client.base_url} ({exc}).") from exc
            if (response.status_code == 429 or response.status_code >= 500) and idempotent and attempt < self._max_retries:
                await asyncio.sleep(_backoff(attempt, response.headers.get("retry-after")))
                attempt += 1
                continue
            return _raise_for_error(response)

    async def get(self, path: str, *, query: dict[str, Any] | None = None) -> Any:
        return await self.request("GET", path, query=query)

    async def post(self, path: str, *, body: dict[str, Any] | None = None) -> Any:
        return await self.request("POST", path, body=body)

    async def patch(self, path: str, *, body: dict[str, Any] | None = None) -> Any:
        return await self.request("PATCH", path, body=body)

    async def delete(self, path: str) -> Any:
        return await self.request("DELETE", path)

    async def aclose(self) -> None:
        if self._owns_client:
            await self._client.aclose()
