"""Worker configuration.

The worker talks to a real PostgreSQL server. The web app's zero-setup default
(embedded PGlite) is in-process and cannot accept external connections, so
running the worker means pointing DATABASE_URL at Postgres — `pnpm db:up`
starts one on 5433.
"""

from __future__ import annotations

import os
from urllib.parse import parse_qs, urlsplit
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

def _load_development_env(module_file: Path) -> None:
    # The source checkout and the Docker image have different directory depths.
    # Hosts such as Render inject variables directly; only load a file when one exists.
    for parent in module_file.resolve().parents:
        env_file = parent / ".env"
        if env_file.is_file():
            load_dotenv(env_file, override=False)
            break


_load_development_env(Path(__file__))


@dataclass(frozen=True)
class Settings:
    database_url: str
    snapshot_dir: Path
    user_agent: str
    request_timeout: float
    max_concurrency: int
    # Changes to these fields always require a human before they are published.
    review_required_fields: tuple[str, ...]

    @classmethod
    def load(cls) -> "Settings":
        url = os.getenv("DATABASE_URL")
        if not url:
            raise SystemExit(
                "DATABASE_URL is not set.\n"
                "The worker needs a real Postgres server:\n"
                "  pnpm db:up   # starts postgres on 5433 via docker compose\n"
                "  export DATABASE_URL=postgresql://railor:railor@localhost:5433/railor"
            )
        instance = os.getenv("RAILOR_SQL_CONNECTION")
        if instance or os.getenv("CLOUD_RUN_JOB"):
            target = urlsplit(url)
            if not (instance and instance.endswith(":railor-primary-pg18")
                    and target.scheme in {"postgres", "postgresql"}
                    and target.username == "railor_worker" and target.password
                    and target.hostname == "localhost" and target.port in {None, 5432}
                    and target.path == "/railor" and not target.fragment
                    and parse_qs(target.query, keep_blank_values=True) == {
                        "host": [f"/cloudsql/{instance}"], "sslmode": ["disable"]}):
                raise SystemExit("Expected the Railor worker Cloud SQL connection")
        return cls(
            database_url=url,
            snapshot_dir=Path(os.getenv("SNAPSHOT_DIR", "./storage/snapshots")),
            user_agent=os.getenv(
                "RAILOR_USER_AGENT",
                "RailorBot/0.1 (+https://railor.dev/bot; infrastructure capability mapping)",
            ),
            request_timeout=float(os.getenv("RAILOR_TIMEOUT", "20")),
            max_concurrency=int(os.getenv("RAILOR_CONCURRENCY", "4")),
            review_required_fields=(
                "entity_country",
                "requirement",
                "fee",
                "limit",
                "product",
            ),
        )


_cached: Settings | None = None


def get_settings() -> Settings:
    """Loaded on first use so importing the package never fails on a missing env."""
    global _cached
    if _cached is None:
        _cached = Settings.load()
    return _cached
