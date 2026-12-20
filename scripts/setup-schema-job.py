"""Create the on-demand Cloud SQL migration job with a dry-run default."""
import argparse
import re
import subprocess
import shutil
import time
from urllib.error import HTTPError

from cloudsql_release import api, check_resource, resource_url


def setup(project, region, image):
    prefix = f"{region}-docker.pkg.dev/{project}/railor/schema@sha256:"
    if not re.fullmatch(re.escape(prefix) + "[0-9a-f]{64}", image):
        raise ValueError("Use a pinned schema image from the project registry")
    instance = f"{project}:{region}:railor-primary-pg18"
    url = resource_url(project, region, "railor-schema")
    try:
        api(url)
    except HTTPError as error:
        if error.code != 404:
            raise
        task = {
            "serviceAccount": f"railor-web@{project}.iam.gserviceaccount.com",
            "timeout": "600s", "maxRetries": 0,
            "volumes": [{"name": "cloudsql", "cloudSqlInstance": {"instances": [instance]}}],
            "containers": [{
                "image": image, "args": ["--dry-run"],
                "env": [{"name": "RAILOR_SQL_CONNECTION", "value": instance},
                        {"name": "DATABASE_URL", "valueSource": {"secretKeyRef": {
                            "secret": "railor-gcp-app", "version": "latest"}}}],
                "volumeMounts": [{"name": "cloudsql", "mountPath": "/cloudsql"}],
            }],
        }
        op = api(url.rsplit("/", 1)[0] + "?jobId=railor-schema", "POST",
                 {"template": {"taskCount": 1, "parallelism": 1, "template": task}})
        for _ in range(40):
            if op.get("done"):
                break
            time.sleep(2)
            op = api("https://run.googleapis.com/v2/" + op["name"])
        if not op.get("done") or op.get("error"):
            raise RuntimeError("Schema job creation failed")
    check_resource(project, region, "railor-schema")
    subprocess.run([shutil.which("gcloud.cmd") or "gcloud", "run", "jobs", "add-iam-policy-binding",
                    "railor-schema", "--project", project, "--region", region, "--quiet",
                    "--member", f"serviceAccount:railor-web-deploy@{project}.iam.gserviceaccount.com",
                    "--role", "roles/run.developer", "--format=none"], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project")
    parser.add_argument("region")
    parser.add_argument("image")
    args = parser.parse_args()
    setup(args.project, args.region, args.image)
