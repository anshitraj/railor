#!/usr/bin/env bash
# Stores CRON_SECRET for the provider news scan, turns the 12-hour timer on and
# runs the scan once. The secret is read from standard input, so it is never on
# a command line or in shell history. On the server, run it and type or paste the
# secret at the hidden prompt:
#   sudo /opt/railor/set-secret.sh
# (it also accepts the secret on standard input from another program).
set -euo pipefail

if [[ -t 0 ]]; then
  # Typed at a terminal: the characters are not shown.
  IFS= read -rsp "Paste Railor's CRON_SECRET (same value as on the web app), then Enter: " secret || true
  echo
else
  IFS= read -r secret || true
fi
secret="${secret%$'\r'}"
if [[ -z "$secret" || "$secret" =~ [[:space:]] ]]; then
  echo "No usable CRON_SECRET received (empty, or it contains spaces)." >&2
  exit 2
fi

env_file=/etc/railor/provider-news.env
url="https://www.railor.xyz"
[[ -r "$env_file" ]] && existing="$(grep -m1 '^RAILOR_URL=' "$env_file" || true)" && [[ -n "${existing:-}" ]] && url="${existing#RAILOR_URL=}"

umask 077
tmp="$(mktemp /etc/railor/.env.XXXXXX)"
printf 'RAILOR_URL=%s\nCRON_SECRET=%s\n' "$url" "$secret" >"$tmp"
chmod 600 "$tmp"
mv "$tmp" "$env_file"
echo "Saved ${#secret} characters to $env_file (mode 600)."

systemctl daemon-reload
systemctl enable --now railor-provider-news.timer
echo "Timer on:"; systemctl list-timers railor-provider-news.timer --no-pager | head -3

echo "Running the scan once (up to 5 minutes)..."
if systemctl start railor-provider-news.service; then ok=yes; else ok=no; fi
journalctl -u railor-provider-news.service -n 8 --no-pager -o cat | cut -c1-400
[[ "$ok" == yes ]] && echo "RESULT: ok" || { echo "RESULT: failed. 401 = this secret differs from the CRON_SECRET on the web app; 503 not_configured = a key is missing on the web app."; exit 1; }
