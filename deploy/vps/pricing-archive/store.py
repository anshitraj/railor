"""Private, create-only GCS backups. Uses the VM identity, no service account key."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import time
import uuid
from urllib.parse import quote

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

PREFIX = "pricing/v1/"
ROOT = "https://storage.googleapis.com"
KINDS = ("quotes", "raw")


def sha(data):
    return hashlib.sha256(data).hexdigest()


class Cloud:
    def __init__(self):
        self.project = Path(__file__).with_name("project-id").read_text().strip()
        if not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", self.project):
            raise ValueError("invalid archive project ID")
        self.objects = f"/storage/v1/b/{self.project}-railor-pricing-archive/o"
        self.session = requests.Session()
        self.session.trust_env = False
        self.session.mount("https://", HTTPAdapter(max_retries=Retry(
            total=4, backoff_factor=1, status_forcelist=(429, 500, 502, 503, 504),
            allowed_methods={"POST", "GET"})))
        self.expires = 0

    def request(self, method, url, **kwargs):
        if time.monotonic() >= self.expires:
            response = self.session.get(
                "http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token",
                headers={"Metadata-Flavor": "Google"}, timeout=8)
            response.raise_for_status()
            token = response.json()
            self.expires = time.monotonic() + token["expires_in"] - 120
            self.auth = "Bearer " + token["access_token"]
        return self.session.request(method, url, headers={"Authorization": self.auth},
                                    timeout=(15, 90), **kwargs)

    def put(self, name, data):
        response = self.request("POST", ROOT + "/upload" + self.objects, data=data,
                                params={"uploadType": "media", "name": name, "ifGenerationMatch": "0"})
        if response.status_code != 412:  # An earlier upload may already have committed.
            response.raise_for_status()

    def get(self, name):
        response = self.request("GET", ROOT + self.objects + "/" + quote(name, safe=""),
                                params={"alt": "media"})
        response.raise_for_status()
        return response.content

    def names(self):
        params = {"prefix": PREFIX, "fields": "items(name),nextPageToken"}
        while True:
            response = self.request("GET", ROOT + self.objects, params=params)
            response.raise_for_status()
            page = response.json()
            for obj in page.get("items", []):
                yield obj["name"]
            if not page.get("nextPageToken"):
                break
            params["pageToken"] = page["nextPageToken"]

    def log(self, event, severity="INFO", **values):
        payload = dict(event=event, **values)
        print(json.dumps(payload), flush=True)
        self.request("POST", "https://logging.googleapis.com/v2/entries:write", json={
            "logName": f"projects/{self.project}/logs/railor-pricing-archive",
            "resource": {"type": "global", "labels": {"project_id": self.project}},
            "entries": [{"severity": severity, "jsonPayload": payload}],
        }).raise_for_status()


def pack(kind, rows):
    # Preserve the exact PostgreSQL bytes including decimal precision, NULLs and JSONB.
    content = b"\n".join(rows) + b"\n"
    return PREFIX + kind + "/" + sha(content) + ".jsonl.gz", gzip.compress(content, 5, mtime=0)


def unpack(name, data):
    kind, filename = name.removeprefix(PREFIX).split("/")
    content = gzip.decompress(data)
    if kind not in KINDS or filename != sha(content) + ".jsonl.gz" or not content.endswith(b"\n"):
        raise ValueError("invalid backup digest")
    for body in content[:-1].split(b"\n"):
        row = json.loads(body)
        key = str(uuid.UUID(row["id"]))
        if kind == "raw":
            meta = row["raw_payload"]
            if meta["kind"] != "public_calculator_quote":
                raise ValueError("unrecognized snapshot")
            day = row["fetched_at"][:10]
            provider = meta["row"].get("providerSlug")
        else:
            day = row["observed_on"]
            provider = row["provider_slug"]
        yield kind, key, sha(body), day, provider, name, body
