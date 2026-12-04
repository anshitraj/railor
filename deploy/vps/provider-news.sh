#!/usr/bin/env bash
# Calls Railor's provider news scan. Run by railor-provider-news.timer (or cron)
# every 12 hours on Railor's own server. Reads RAILOR_URL and CRON_SECRET from
# /etc/railor/provider-news.env (mode 600), so the secret is never on a command line.
set -euo pipefail

ENV_FILE="${RAILOR_ENV_FILE:-/etc/railor/provider-news.env}"
if [[ -r "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a; source "$ENV_FILE"; set +a
fi
: "${RAILOR_URL:?Set RAILOR_URL, e.g. https://www.railor.xyz}"
: "${CRON_SECRET:?Set CRON_SECRET (the same value as on the web app)}"

endpoint="${RAILOR_URL%/}/api/internal/provider-news"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT

# The scan searches, reads and saves; give it up to 5 minutes. Retry once on a network error or 5xx.
status="$(curl --silent --show-error --output "$body" --write-out '%{http_code}' \
  --max-time 300 --retry 1 --retry-delay 30 --retry-all-errors \
  --request POST --header @- "$endpoint" <<<"Authorization: Bearer ${CRON_SECRET}")" || status="000"

echo "$(date -u +%FT%TZ) provider-news HTTP ${status}: $(head -c 600 "$body")"
[[ "$status" == "200" ]]
