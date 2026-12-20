"""Verify Cloud Run bindings without retrieving passwords or printing service config."""
import argparse
import json
import shutil
import subprocess
import urllib.request


def resource_url(project, region, resource):
    kind = "services" if resource == "railor-web" else "jobs"
    return f"https://run.googleapis.com/v2/projects/{project}/locations/{region}/{kind}/{resource}"


def api(url, method="GET", data=None):
    cli = shutil.which("gcloud.cmd") or shutil.which("gcloud")
    token = subprocess.check_output([cli, "auth", "print-access-token"], text=True).strip()
    request = urllib.request.Request(url, method=method, headers={
        "Authorization": "Bearer " + token, "Content-Type": "application/json",
    }, data=json.dumps(data).encode() if data is not None else None)
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def validate(template, project, region, resource):
    instance = f"{project}:{region}:railor-primary-pg18"
    worker = resource == "railor-ingestion"
    identity = "railor-ingestion" if worker else "railor-web"
    secret = "railor-gcp-worker" if worker else "railor-gcp-app"
    container = template["containers"][0]
    env = {item["name"]: item for item in container["env"]}
    ref = env["DATABASE_URL"]["valueSource"]["secretKeyRef"]
    volumes = {v["name"] for v in template.get("volumes", [])
               if v.get("cloudSqlInstance", {}).get("instances") == [instance]}
    if (template["serviceAccount"] != f"{identity}@{project}.iam.gserviceaccount.com"
            or ref["secret"] != secret or ref.get("version") != "latest"
            or env.get("RAILOR_SQL_CONNECTION", {}).get("value", instance) != instance
            or env.get("RAILOR_AUTO_MIGRATE", {}).get("value", "false") != "false"
            or not any(v["name"] in volumes and v["mountPath"] == "/cloudsql"
                       for v in container.get("volumeMounts", []))):
        raise RuntimeError("Cloud SQL binding mismatch")
    if resource == "railor-schema" and (
            env["RAILOR_SQL_CONNECTION"]["value"] != instance or container.get("command")
            or container.get("args") != ["--dry-run"] or template.get("maxRetries", 0) != 0):
        raise RuntimeError("Unsafe schema job defaults")


def check_resource(project, region, resource):
    doc = api(resource_url(project, region, resource))
    task = doc["template"] if resource == "railor-web" else doc["template"]["template"]
    validate(task, project, region, resource)
    if resource == "railor-schema" and doc["template"].get("taskCount") != 1:
        raise RuntimeError("Expected exactly one migration task")
    if doc.get("reconciling") or doc["terminalCondition"]["state"] != "CONDITION_SUCCEEDED":
        raise RuntimeError("Cloud Run configuration is not ready")
    print(f"Verified {resource} Cloud SQL configuration")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("resource", choices=["railor-web", "railor-ingestion", "railor-schema"])
    parser.add_argument("project")
    parser.add_argument("region")
    args = parser.parse_args()
    check_resource(args.project, args.region, args.resource)
