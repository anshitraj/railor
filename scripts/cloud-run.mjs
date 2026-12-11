/**
 * Adds settings to the live Cloud Run service without touching its other variables: secrets go to
 * Secret Manager, the rest become plain environment variables. Used by the setup scripts beside it.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const PROJECT = "gen-lang-client-0617032862";
const REGION = "us-east5";
const SERVICE = "railor-web";

export function readEnvFile(file) {
  const values = {};
  if (!existsSync(file)) return values;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    values[match[1]] = match[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return values;
}

function gcloud(args, input) {
  // gcloud is a .cmd on Windows, so it needs the shell. Quote the arguments but not the name:
  // a quoted .cmd found on PATH resolves its own folder as the current one and cannot start.
  const command = ["gcloud", ...args.map((part) => `"${part}"`)].join(" ");
  const result = spawnSync(command, { shell: true, input, encoding: "utf8" });
  return { ok: result.status === 0, error: (result.stderr ?? "").trim() };
}

export function publish({ secrets = {}, plain = {} }) {
  const runtime = `${SERVICE}@${PROJECT}.iam.gserviceaccount.com`;
  const must = (args, input) => {
    const result = gcloud(args, input);
    if (!result.ok) throw new Error(`gcloud ${args.slice(0, 3).join(" ")} failed: ${result.error.slice(0, 400)}`);
  };
  for (const [name, value] of Object.entries(plain)) if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error(`Unexpected characters in ${name}.`);
  const refs = [];
  for (const [name, value] of Object.entries(secrets)) {
    const secret = `${SERVICE}-${name}`;
    if (!gcloud(["secrets", "describe", secret, `--project=${PROJECT}`]).ok) {
      must(["secrets", "create", secret, "--replication-policy=automatic", `--project=${PROJECT}`]);
    }
    must(["secrets", "versions", "add", secret, "--data-file=-", `--project=${PROJECT}`], value);
    must(["secrets", "add-iam-policy-binding", secret, `--member=serviceAccount:${runtime}`, "--role=roles/secretmanager.secretAccessor", `--project=${PROJECT}`, "--format=none"]);
    refs.push(`${name}=${secret}:latest`);
  }
  const update = ["run", "services", "update", SERVICE, `--region=${REGION}`, `--project=${PROJECT}`];
  if (refs.length) update.push(`--update-secrets=${refs.join(",")}`);
  const pairs = Object.entries(plain).map(([name, value]) => `${name}=${value}`);
  if (pairs.length) update.push(`--update-env-vars=${pairs.join(",")}`);
  must(update);
}
