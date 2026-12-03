<#
  Move railor.xyz to Cloud Run. Run after setup.ps1, in two steps:

    1. powershell -ExecutionPolicy Bypass -File deploy\web\go-live.ps1
       Creates the load balancer and certificate and prints the DNS records to add.
       The site keeps running on Vercel. Costs about 18 US dollars a month from now on.

    2. After the certificate is ACTIVE and railor.xyz points at the new address:
       powershell -ExecutionPolicy Bypass -File deploy\web\go-live.ps1 -Finish
       Closes the run.app address, turns on the one-address redirect and the daily jobs.
       Then remove the crons from Vercel (or pause the Vercel project) so jobs don't run twice.

  Safe to run again.
#>
param(
  [switch]$Finish,
  [string]$Project = "gen-lang-client-0617032862",
  [string]$Region = "us-east5",
  [string]$SchedulerRegion = "us-east4",
  [string]$Service = "railor-web",
  [string]$Repository = "anshitraj/railor",
  [string]$Apex = "railor.xyz",
  [int]$MinInstances = 1
)

$ErrorActionPreference = "Continue"
$www = "www.$Apex"

function Invoke-Gcloud {
  & gcloud @args
  if ($LASTEXITCODE -ne 0) { throw "gcloud $($args[0]) $($args[1]) $($args[2]) failed (see the message above)." }
}
function Test-Gcloud {
  & gcloud @args *> $null
  return ($LASTEXITCODE -eq 0)
}

if (-not $Finish) {
  Invoke-Gcloud services enable compute.googleapis.com certificatemanager.googleapis.com "--project=$Project"

  if (-not (Test-Gcloud compute addresses describe railor-web-ip --global "--project=$Project")) {
    Invoke-Gcloud compute addresses create railor-web-ip --global "--project=$Project"
  }

  # The certificate is proven through DNS, so it is ready BEFORE the domain moves: no downtime.
  foreach ($pair in @(@("railor-apex", $Apex), @("railor-www", $www))) {
    if (-not (Test-Gcloud certificate-manager dns-authorizations describe $pair[0] "--project=$Project")) {
      Invoke-Gcloud certificate-manager dns-authorizations create $pair[0] "--domain=$($pair[1])" "--project=$Project"
    }
  }
  if (-not (Test-Gcloud certificate-manager certificates describe railor-web "--project=$Project")) {
    Invoke-Gcloud certificate-manager certificates create railor-web "--domains=$Apex,$www" "--dns-authorizations=railor-apex,railor-www" "--project=$Project"
  }
  if (-not (Test-Gcloud certificate-manager maps describe railor-web "--project=$Project")) {
    Invoke-Gcloud certificate-manager maps create railor-web "--project=$Project"
  }
  foreach ($pair in @(@("apex", $Apex), @("www", $www))) {
    if (-not (Test-Gcloud certificate-manager maps entries describe $pair[0] --map=railor-web "--project=$Project")) {
      Invoke-Gcloud certificate-manager maps entries create $pair[0] --map=railor-web "--hostname=$($pair[1])" --certificates=railor-web "--project=$Project"
    }
  }

  if (-not (Test-Gcloud compute network-endpoint-groups describe railor-web-neg "--region=$Region" "--project=$Project")) {
    Invoke-Gcloud compute network-endpoint-groups create railor-web-neg "--region=$Region" --network-endpoint-type=serverless "--cloud-run-service=$Service" "--project=$Project"
  }
  if (-not (Test-Gcloud compute backend-services describe railor-web-backend --global "--project=$Project")) {
    # CDN keeps only what the app marks public; the country header drives "Sending from".
    Invoke-Gcloud compute backend-services create railor-web-backend --global --load-balancing-scheme=EXTERNAL_MANAGED --enable-cdn --cache-mode=USE_ORIGIN_HEADERS "--custom-request-header=x-country-code:{client_region}" "--project=$Project"
    Invoke-Gcloud compute backend-services add-backend railor-web-backend --global --network-endpoint-group=railor-web-neg "--network-endpoint-group-region=$Region" "--project=$Project"
  }
  if (-not (Test-Gcloud compute url-maps describe railor-web-map --global "--project=$Project")) {
    Invoke-Gcloud compute url-maps create railor-web-map --default-service=railor-web-backend --global "--project=$Project"
  }
  if (-not (Test-Gcloud compute target-https-proxies describe railor-web-https --global "--project=$Project")) {
    Invoke-Gcloud compute target-https-proxies create railor-web-https --url-map=railor-web-map --certificate-map=railor-web --global "--project=$Project"
  }
  if (-not (Test-Gcloud compute forwarding-rules describe railor-web-443 --global "--project=$Project")) {
    Invoke-Gcloud compute forwarding-rules create railor-web-443 --global --load-balancing-scheme=EXTERNAL_MANAGED --address=railor-web-ip --target-https-proxy=railor-web-https --ports=443 "--project=$Project"
  }

  # http:// only redirects to https://
  if (-not (Test-Gcloud compute url-maps describe railor-web-redirect --global "--project=$Project")) {
    $temp = [System.IO.Path]::GetTempFileName()
    try {
      [System.IO.File]::WriteAllText($temp, "name: railor-web-redirect`ndefaultUrlRedirect:`n  httpsRedirect: true`n  redirectResponseCode: MOVED_PERMANENTLY_DEFAULT`n")
      Invoke-Gcloud compute url-maps import railor-web-redirect "--source=$temp" --global --quiet "--project=$Project"
    } finally { Remove-Item -LiteralPath $temp -Force }
  }
  if (-not (Test-Gcloud compute target-http-proxies describe railor-web-http --global "--project=$Project")) {
    Invoke-Gcloud compute target-http-proxies create railor-web-http --url-map=railor-web-redirect --global "--project=$Project"
  }
  if (-not (Test-Gcloud compute forwarding-rules describe railor-web-80 --global "--project=$Project")) {
    Invoke-Gcloud compute forwarding-rules create railor-web-80 --global --load-balancing-scheme=EXTERNAL_MANAGED --address=railor-web-ip --target-http-proxy=railor-web-http --ports=80 "--project=$Project"
  }

  $ip = (& gcloud compute addresses describe railor-web-ip --global "--project=$Project" "--format=value(address)")
  Write-Host "`nSTEP A - add these two records at your DNS provider now (the site is not affected):"
  foreach ($name in @("railor-apex", "railor-www")) {
    & gcloud certificate-manager dns-authorizations describe $name "--project=$Project" "--format=value[separator='  '](dnsResourceRecord.type,dnsResourceRecord.name,dnsResourceRecord.data)"
  }
  Write-Host "`nSTEP B - wait until this says ACTIVE (minutes, sometimes an hour):"
  Write-Host "  gcloud certificate-manager certificates describe railor-web --project=$Project --format=`"value(managed.state)`""
  Write-Host "`nSTEP C - then point the domain here (replace Vercel's records):"
  Write-Host "  A  $Apex  $ip"
  Write-Host "  A  www     $ip"
  Write-Host "`nSTEP D - run: deploy\web\go-live.ps1 -Finish"
  return
}

# --- finish ---------------------------------------------------------------------
$state = (& gcloud certificate-manager certificates describe railor-web "--project=$Project" "--format=value(managed.state)")
if ($state -ne "ACTIVE") { throw "The certificate is '$state', not ACTIVE yet." }
$ip = (& gcloud compute addresses describe railor-web-ip --global "--project=$Project" "--format=value(address)")
foreach ($name in @($Apex, $www)) {
  $found = (Resolve-DnsName -Name $name -Type A -ErrorAction SilentlyContinue | Where-Object { $_.Type -eq "A" }).IPAddress
  if ($found -notcontains $ip) { throw "$name does not point at $ip yet (it shows: $($found -join ', '))." }
}
$response = try { (Invoke-WebRequest -Uri "https://$www/pricing" -UseBasicParsing -TimeoutSec 30).StatusCode } catch { 0 }
if ($response -ne 200) { throw "https://$www/pricing did not answer 200. Nothing was changed." }

Invoke-Gcloud run services update $Service "--project=$Project" "--region=$Region" --ingress=internal-and-cloud-load-balancing "--update-env-vars=RAILOR_CANONICAL_REDIRECT=enabled,RAILOR_PROXY_HOPS=1" "--min-instances=$MinInstances"

Write-Host "`n== Daily jobs (same times as on Vercel, UTC)"
Invoke-Gcloud services enable cloudscheduler.googleapis.com "--project=$Project"
$secret = (& gcloud secrets versions access latest --secret=railor-web-CRON_SECRET "--project=$Project")
if (-not $secret) { throw "Could not read the CRON_SECRET secret." }
$crons = (Get-Content -LiteralPath "apps\web\vercel.json" -Raw | ConvertFrom-Json).crons
foreach ($cron in $crons) {
  $job = "railor-" + ($cron.path -split "/")[-1]
  $verb = if (Test-Gcloud scheduler jobs describe $job "--location=$SchedulerRegion" "--project=$Project") { "update" } else { "create" }
  $headerFlag = if ($verb -eq "create") { "--headers" } else { "--update-headers" }
  Invoke-Gcloud scheduler jobs $verb http $job "--location=$SchedulerRegion" "--project=$Project" "--schedule=$($cron.schedule)" --time-zone=Etc/UTC "--uri=https://$www$($cron.path)" --http-method=GET "$headerFlag=Authorization=Bearer $secret" --attempt-deadline=320s "--format=none"
}

if (Get-Command gh -ErrorAction SilentlyContinue) {
  & gh variable set SMOKE_URL --body "https://$www" --repo $Repository
}

Write-Host "`nDone. railor.xyz is on Cloud Run."
Write-Host "Now stop the Vercel crons (pause the Vercel project) so jobs don't run twice."
