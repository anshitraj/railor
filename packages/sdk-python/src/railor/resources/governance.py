"""Decisions, policies, connections and webhook endpoints."""

from __future__ import annotations

from typing import Any

from .._util import drop_none


class Decisions:
    def __init__(self, transport: Any) -> None:
        self._transport = transport

    def create(
        self,
        *,
        intent: dict[str, Any],
        policy_id: str | None = None,
        mode: str | None = None,
        proposed_executor: dict[str, str] | None = None,
    ) -> Any:
        """POST /v1/decisions — evaluate a payment intent under policy. Never moves money.

        ``mode`` is ``"enforce"`` (needs ``proposed_executor={"provider": ...}``) or ``"optimize"``.
        """
        return self._transport.post(
            "/v1/decisions",
            body=drop_none({"intent": intent, "policy_id": policy_id, "mode": mode, "proposed_executor": proposed_executor}),
        )

    def retrieve(self, id: str) -> Any:
        return self._transport.get(f"/v1/decisions/{id}")

    def revalidate(self, id: str, *, detail: str | None = None) -> Any:
        """POST /v1/decisions/{id}/revalidate — re-run against current evidence and policy."""
        return self._transport.post(f"/v1/decisions/{id}/revalidate", body=drop_none({"detail": detail}))

    def events(self, id: str) -> Any:
        """GET /v1/decisions/{id}/events — the audit trail."""
        return self._transport.get(f"/v1/decisions/{id}/events")

    def evidence(self, id: str) -> Any:
        """GET /v1/decisions/{id}/evidence — the sources the decision rests on."""
        return self._transport.get(f"/v1/decisions/{id}/evidence")


class Policies:
    def __init__(self, transport: Any) -> None:
        self._transport = transport

    def list(self) -> Any:
        return self._transport.get("/v1/policies")

    def create(self, *, name: str, rules: dict[str, Any] | None = None) -> Any:
        return self._transport.post("/v1/policies", body=drop_none({"name": name, "rules": rules}))

    def retrieve(self, id: str) -> Any:
        return self._transport.get(f"/v1/policies/{id}")

    def create_version(self, id: str, *, rules: dict[str, Any]) -> Any:
        """POST /v1/policies/{id}/versions — save new rules as a draft version."""
        return self._transport.post(f"/v1/policies/{id}/versions", body={"rules": rules})

    def activate(self, id: str, *, version_id: str | None = None) -> Any:
        """POST /v1/policies/{id}/activate"""
        return self._transport.post(f"/v1/policies/{id}/activate", body=drop_none({"version_id": version_id}))

    def simulate(
        self,
        id: str,
        *,
        intent: dict[str, Any],
        version_id: str | None = None,
        version_id_b: str | None = None,
        rules_b: dict[str, Any] | None = None,
    ) -> Any:
        """POST /v1/policies/{id}/simulate — diff one intent across two versions. Read-only."""
        return self._transport.post(
            f"/v1/policies/{id}/simulate",
            body=drop_none({"intent": intent, "version_id": version_id, "version_id_b": version_id_b, "rules_b": rules_b}),
        )


class Connections:
    def __init__(self, transport: Any) -> None:
        self._transport = transport

    def list(self) -> Any:
        """GET /v1/connections — live status of every connected provider."""
        return self._transport.get("/v1/connections")


class WebhookEndpoints:
    def __init__(self, transport: Any) -> None:
        self._transport = transport

    def list(self) -> Any:
        return self._transport.get("/v1/webhook_endpoints")

    def create(self, *, url: str, events: list[str] | None = None, description: str | None = None) -> Any:
        """POST /v1/webhook_endpoints — the signing secret is in this response only."""
        return self._transport.post(
            "/v1/webhook_endpoints", body=drop_none({"url": url, "events": events, "description": description})
        )

    def delete(self, id: str) -> Any:
        return self._transport.delete(f"/v1/webhook_endpoints/{id}")
