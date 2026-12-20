import unittest
from cloudsql_release import validate


class BindingTests(unittest.TestCase):
    def setUp(self):
        self.instance = "example:us-east5:railor-primary-pg18"
        self.ref = {"secret": "railor-gcp-app", "version": "latest"}
        self.container = {
            "args": ["--dry-run"],
            "env": [{"name": "DATABASE_URL", "valueSource": {"secretKeyRef": self.ref}},
                    {"name": "RAILOR_SQL_CONNECTION", "value": self.instance}],
            "volumeMounts": [{"name": "sql", "mountPath": "/cloudsql"}],
        }
        self.template = {
            "containers": [self.container],
            "serviceAccount": "railor-web@example.iam.gserviceaccount.com",
            "volumes": [{"name": "sql", "cloudSqlInstance": {"instances": [self.instance]}}],
        }

    def check(self, name="railor-schema"):
        validate(self.template, "example", "us-east5", name)

    def test_bound_job_and_service(self):
        self.check()
        self.check("railor-web")

    def test_no_legacy_secret(self):
        self.ref["secret"] = "old-connection"
        with self.assertRaises(RuntimeError):
            self.check()

    def test_missing_mount(self):
        self.container["volumeMounts"] = []
        with self.assertRaises(RuntimeError):
            self.check("railor-web")

    def test_other_instance(self):
        self.template["volumes"][0]["cloudSqlInstance"]["instances"] = ["other"]
        with self.assertRaises(RuntimeError):
            self.check()

    def test_no_implicit_migration(self):
        self.container["args"] = ["--confirm-remote"]
        with self.assertRaises(RuntimeError):
            self.check()

    def test_worker_cannot_use_application_login(self):
        self.template["serviceAccount"] = "railor-ingestion@example.iam.gserviceaccount.com"
        with self.assertRaises(RuntimeError):
            self.check("railor-ingestion")
        self.ref["secret"] = "railor-gcp-worker"
        self.check("railor-ingestion")
