# Provider news scan on Railor's server

For historical prices, Neon retention and off-site recovery, see the
[pricing archive runbook](pricing-archive/README.md).

Every 12 hours this server calls `POST /api/internal/provider-news` on the Railor
site. The site searches the last day's news (Tavily, or Firecrawl as a fallback),
has Gemini pick out raids, investigations, outages, shutdowns, licence and fee
changes at payment providers, and saves them as **drafts**. It emails every
operator when there is something new. Nothing is shown on Railor until an
operator approves it at `/admin/alerts`.

The server only holds the URL and `CRON_SECRET`. The search and model keys stay
on the web app (Cloud Run).

## Before the first run

1. Apply migration `0040_provider_alerts` to the production database (back up
   first), from the repository root:

   ```sh
   pnpm db:migrate -- --dry-run
   pnpm db:migrate -- --confirm-remote
   ```

2. On the Cloud Run web service, set `TAVILY_API_KEY` (or `FIRECRAWL_API_KEY`),
   `GEMINI_API_KEY`, `CRON_SECRET`, and SMTP (`RESEND_API_KEY` or `SMTP_URL`, plus
   `AUTH_FROM`) for the digest email. Then deploy.

## Setting the secret without typing it into a file

`set-secret.sh` stores `CRON_SECRET` from a hidden prompt, turns the timer on and
runs one scan, so the secret never touches a command line or shell history:

```sh
sudo install -m 755 set-secret.sh /opt/railor/set-secret.sh
sudo /opt/railor/set-secret.sh
```

On Google Cloud with OS Login and IAP, open the session first:

```sh
gcloud compute ssh <vm-name> --zone <zone> --tunnel-through-iap
```

## Install (systemd)

```sh
sudo install -d -m 755 /opt/railor /etc/railor
sudo install -m 755 provider-news.sh /opt/railor/provider-news.sh
sudo install -m 600 provider-news.env.example /etc/railor/provider-news.env
sudo nano /etc/railor/provider-news.env        # RAILOR_URL and CRON_SECRET
sudo install -m 644 railor-provider-news.service railor-provider-news.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now railor-provider-news.timer
```

Run once now and read the result:

```sh
sudo systemctl start railor-provider-news.service
journalctl -u railor-provider-news.service -n 20 --no-pager
systemctl list-timers railor-provider-news.timer
```

A good run logs `HTTP 200` with counts (`newArticles`, `created`, `merged`).
`HTTP 503` with `not_configured` means a key is missing on the web app; `401`
means `CRON_SECRET` differs between the server and the web app.

## Install (cron instead of systemd)

```sh
sudo install -m 755 provider-news.sh /opt/railor/provider-news.sh
sudo install -m 600 provider-news.env.example /etc/railor/provider-news.env   # then edit it
sudo crontab -e
```

```cron
15 6,18 * * * /opt/railor/provider-news.sh >> /var/log/railor-provider-news.log 2>&1
```

## Cost

Twelve broad news searches per run, twice a day, and one Gemini call per 15 new
articles. Articles already read are skipped, so quiet days cost little. The
query list is `NEWS_QUERIES` in `packages/core/src/provider-news/search.ts`.
