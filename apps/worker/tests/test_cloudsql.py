from urllib.parse import urlencode

import pytest

from railor_worker.config import Settings


def test_cloud_run_requires_the_worker_socket(monkeypatch):
    instance = "example:us-east5:railor-primary-pg18"
    url = "postgresql://railor_worker:example@localhost/railor?" + urlencode(
        {"host": "/cloudsql/" + instance, "sslmode": "disable"}
    )
    monkeypatch.setenv("CLOUD_RUN_JOB", "railor-ingestion")
    monkeypatch.setenv("RAILOR_SQL_CONNECTION", instance)
    monkeypatch.setenv("DATABASE_URL", url)
    assert Settings.load().database_url == url
    for bad in (url.replace("railor_worker", "railor_app"), url.replace("us-east5", "us-west1"),
                url + "&host=test", "postgresql://localhost/test"):
        monkeypatch.setenv("DATABASE_URL", bad)
        with pytest.raises(SystemExit, match="Cloud SQL"):
            Settings.load()
