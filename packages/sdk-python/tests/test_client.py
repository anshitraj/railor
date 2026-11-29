"""Client behaviour against httpx.MockTransport; nothing touches the network."""

from __future__ import annotations

import asyncio
import json
from typing import Any
from unittest.mock import patch

import httpx
import pytest

from railor import AsyncRailor, Railor, RailorAPIError, RailorConnectionError, RailorSignatureError, webhooks

BASE = "http://railor.test"


def make(handler: Any, **kwargs: Any) -> tuple[Railor, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request, len(seen))

    client = Railor("rail_test_fixture", base_url=BASE, http_client=httpx.Client(transport=httpx.MockTransport(wrapped)), **kwargs)
    return client, seen


def ok(payload: Any = None, status: int = 200) -> httpx.Response:
    return httpx.Response(status, json=payload if payload is not None else {"object": "list", "data": [], "has_more": False})


def test_requires_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("RAILOR_API_KEY", raising=False)
    with pytest.raises(ValueError, match="No API key"):
        Railor()


def test_sends_bearer_auth_and_user_agent() -> None:
    client, seen = make(lambda r, n: ok())
    client.providers.list(country="IN")
    request = seen[0]
    assert request.headers["authorization"] == "Bearer rail_test_fixture"
    assert request.headers["user-agent"].startswith("railor-python/")
    assert str(request.url) == f"{BASE}/v1/providers?country=IN"


def test_drops_none_and_posts_snake_case_prices() -> None:
    client, seen = make(lambda r, n: ok({"object": "price_check"}))
    client.prices.check(source_currency="USD", destination_currency="INR", amount=1000, include_market=True)
    assert json.loads(seen[0].content) == {"source_currency": "USD", "destination_currency": "INR", "amount": 1000, "include_market": True}


def test_new_endpoints_hit_the_right_paths() -> None:
    client, seen = make(lambda r, n: ok({"object": "x"}))
    intent = {"sourceEntityCountry": "IN", "destinationCountry": "AE", "amount": 10}
    client.search(intent=intent, policy_id="pol_1")
    client.quote(source_asset="USDC", destination_currency="AED", amount=5)
    client.connections.list()
    client.policies.simulate("pol_1", intent=intent, version_id_b="v2", rules_b={"a": 1})
    client.decisions.create(intent=intent, mode="optimize")
    client.webhook_endpoints.create(url="https://example.com/hook", events=["payment.*"])
    assert [f"{r.method} {r.url.path}" for r in seen] == [
        "POST /v1/search", "POST /v1/quote", "GET /v1/connections",
        "POST /v1/policies/pol_1/simulate", "POST /v1/decisions", "POST /v1/webhook_endpoints",
    ]
    assert json.loads(seen[3].content) == {"intent": intent, "version_id_b": "v2", "rules_b": {"a": 1}}


def test_api_errors_carry_status_code_and_request_id() -> None:
    client, _ = make(lambda r, n: httpx.Response(404, json={"error": {"code": "provider_not_found", "message": "No such provider."}, "request_id": "req_9"}))
    with pytest.raises(RailorAPIError) as info:
        client.providers.retrieve("nope")
    assert (info.value.status, info.value.code, info.value.request_id) == (404, "provider_not_found", "req_9")
    assert "No such provider." in str(info.value)


def test_non_json_error_bodies_do_not_leak_decode_errors() -> None:
    client, _ = make(lambda r, n: httpx.Response(502, text="<html>bad gateway</html>"), max_retries=0)
    with pytest.raises(RailorAPIError) as info:
        client.providers.list()
    assert info.value.code == "http_502"


@patch("railor._http.time.sleep")
def test_reads_retry_on_5xx_and_429_then_succeed(sleep: Any) -> None:
    responses = [httpx.Response(503, json={}), httpx.Response(429, json={}, headers={"retry-after": "2"}), ok()]
    client, seen = make(lambda r, n: responses[n - 1])
    client.providers.list()
    assert len(seen) == 3
    assert [c.args[0] for c in sleep.call_args_list] == [0.25, 2.0]


@patch("railor._http.time.sleep")
def test_submit_is_never_retried_but_keyed_create_is(sleep: Any) -> None:
    client, seen = make(lambda r, n: httpx.Response(503, json={"error": {"code": "unavailable", "message": "x"}}), max_retries=3)
    with pytest.raises(RailorAPIError):
        client.payments.submit("pay_1")
    assert len(seen) == 1

    responses = [httpx.Response(503, json={}), ok({"object": "payment", "id": "pay_1"}, 201)]
    client2, seen2 = make(lambda r, n: responses[n - 1], max_retries=1)
    payment = client2.payments.create(beneficiary_id="ben", intent={"amount": 1}, idempotency_key="invoice-1")
    assert payment["id"] == "pay_1"
    assert len(seen2) == 2 and seen2[1].headers["idempotency-key"] == "invoice-1"


@patch("railor._http.time.sleep")
def test_connection_failures_become_railor_connection_error(sleep: Any) -> None:
    def boom(request: httpx.Request, n: int) -> httpx.Response:
        raise httpx.ConnectError("refused", request=request)

    client, seen = make(boom, max_retries=1)
    with pytest.raises(RailorConnectionError):
        client.providers.list()
    assert len(seen) == 2


def test_list_all_follows_cursors() -> None:
    pages = [
        ok({"object": "list", "data": [{"id": "a"}, {"id": "b"}], "has_more": True}),
        ok({"object": "list", "data": [{"id": "c"}], "has_more": False}),
    ]
    client, seen = make(lambda r, n: pages[n - 1])
    assert [row["id"] for row in client.capabilities.list_all(limit=2)] == ["a", "b", "c"]
    assert seen[1].url.params["starting_after"] == "b"


def test_async_client_shares_the_resources() -> None:
    async def run() -> list[str]:
        pages = [ok({"object": "list", "data": [{"id": "a"}], "has_more": True}), ok({"object": "list", "data": [{"id": "b"}], "has_more": False})]
        count = 0

        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal count
            count += 1
            return pages[count - 1]

        async with AsyncRailor("k", base_url=BASE, http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler))) as railor:
            return [row["id"] async for row in railor.capabilities.alist_all()]

    assert asyncio.run(run()) == ["a", "b"]


def test_async_errors_match_sync_errors() -> None:
    async def run() -> None:
        handler = lambda request: httpx.Response(401, json={"error": {"code": "invalid_api_key", "message": "no"}})  # noqa: E731
        async with AsyncRailor("k", base_url=BASE, http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler))) as railor:
            await railor.providers.list()

    with pytest.raises(RailorAPIError) as info:
        asyncio.run(run())
    assert info.value.code == "invalid_api_key"


class TestWebhooks:
    secret = "whsec_fixture"
    body = '{"id":"evt_1","type":"payment.submitted","data":{"id":"pay_1"}}'
    now = 1_800_000_000

    def test_signature_matches_the_server_format(self) -> None:
        import hashlib, hmac

        expected = hmac.new(self.secret.encode(), f"{self.now}.{self.body}".encode(), hashlib.sha256).hexdigest()
        assert webhooks.sign(self.secret, self.now, self.body) == f"t={self.now},v1={expected}"

    def test_verify_rejects_tampering_wrong_secret_stale_and_malformed(self) -> None:
        header = webhooks.sign(self.secret, self.now, self.body)
        assert webhooks.verify(self.secret, header, self.body, now=self.now)
        assert webhooks.verify(self.secret, header, self.body.encode(), now=self.now)
        assert not webhooks.verify(self.secret, header, self.body + " ", now=self.now)
        assert not webhooks.verify("other", header, self.body, now=self.now)
        assert not webhooks.verify(self.secret, header, self.body, now=self.now + 301)
        assert webhooks.verify(self.secret, header, self.body, now=self.now + 301, tolerance_seconds=600)
        assert not webhooks.verify(self.secret, "garbage", self.body, now=self.now)
        assert not webhooks.verify(self.secret, f"t={self.now}", self.body, now=self.now)

    def test_construct_event(self) -> None:
        header = webhooks.sign(self.secret, self.now, self.body)
        event = webhooks.construct_event(self.secret, header, self.body, now=self.now)
        assert event["type"] == "payment.submitted"
        with pytest.raises(RailorSignatureError):
            webhooks.construct_event(self.secret, None, self.body, now=self.now)
        with pytest.raises(RailorSignatureError):
            webhooks.construct_event(self.secret, header, "{}", now=self.now)
