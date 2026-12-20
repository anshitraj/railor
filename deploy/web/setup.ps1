<#
  One-time setup of Railor web on Cloud Run. Run it yourself from the repository root:

    powershell -ExecutionPolicy Bypass -File deploy\web\setup.ps1 -EnvFile .env.production.local

  -EnvFile holds the PRODUCTION values, not your local ones. Your local .env may differ:
  Use the production CREDENTIALS_ENCRYPTION_KEY. Cloud SQL credentials come from Secret Manager.

  Safe to run again. It creates a public service on its own run.app address and does NOT move
  railor.xyz (that is go-live.ps1). Secret values are never printed.
#>
param(
  [Parameter(Mandatory = $true)][string]$EnvFile,
  [string]$Project = "gen-lang-client-0617032862",
  [string]$Region = "us-east5",
  [string]$Service = "railor-web",
  [string]$Repository = "anshitraj/railor",
  [string]$AppOrigin = "https://www.railor.xyz",
  [string]$Image = ""
)

$ErrorActionPreference = "Continue"

function Invoke-Gcloud {
  & gcloud @args
  if ($LASTEXITCODE -ne 0) { throw "gcloud $($args[0]) $($args[1]) $($args[2]) failed (see the message above)." }
}
function Test-Gcloud {
  & gcloud @args *> $null
  return ($LASTEXITCODE -eq 0)
}

if (-not (Test-Path -LiteralPath $EnvFile)) { throw "No file at $EnvFile" }
if (-not (Test-Path -LiteralPath "deploy\web\Dockerfile")) { throw "Run this from the repository root." }

# --- read the env file ------------------------------------------------------
$values = @{}
foreach ($line in Get-Content -LiteralPath $EnvFile -Encoding UTF8) {
  if ($line -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
    $name = $Matches[1]; $value = $Matches[2]
    if ($value -match '^"(.*)"$' -or $value -match "^'(.*)'$") { $value = $Matches[1] }
    else { $value = ($value -replace '\s+#.*$', '') }
    if ($value -ne "") { $values[$name] = $value }
  }
}

$secretNames = @(
  "CRON_SECRET", "CREDENTIALS_ENCRYPTION_KEY", "RESEND_API_KEY", "SMTP_URL",
  "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
  "DEEL_CLIENT_ID", "DEEL_CLIENT_SECRET", "REMOTE_CLIENT_ID", "REMOTE_CLIENT_SECRET",
  "GEMINI_API_KEY", "TAVILY_API_KEY", "FIRECRAWL_API_KEY", "EXA_API_KEY", "PARALLEL_API_KEY", "TINYFISH_API_KEY",
  "WISE_API_KEY", "WISE_PLATFORM_API_KEY", "WISE_PLATFORM_PROFILE_ID",
  "airwallex_sandbox_client_id", "airwallex_sandbox_scoped_api",
  "AIRWALLEX_SANDBOX_CLIENT_ID", "AIRWALLEX_SANDBOX_API_KEY", "AIRWALLEX_PLATFORM_CLIENT_ID", "AIRWALLEX_PLATFORM_API_KEY",
  "XFLOW_PLATFORM_API_KEY", "DLOCAL_PLATFORM_CLIENT_ID", "DLOCAL_PLATFORM_CLIENT_SECRET",
  "FLUTTERWAVE_SECRET_KEY", "FLUTTERWAVE_PLATFORM_SECRET_KEY", "TRANSAK_API_KEY", "TRANSAK_PLATFORM_API_KEY",
  "MOONPAY_API_KEY", "CIRCLE_RESEARCH_API_KEY", "DODO_PAYMENTS_API_KEY", "DODO_PAYMENTS_WEBHOOK_KEY", "CREEM_API_KEY", "CREEM_WEBHOOK_SECRET",
  "TELEGRAM_BOT_TOKEN", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN",
  "ARCPAY_API_KEY", "ARCPAY_WEBHOOK_SECRET", "SENTRY_DSN"
)
$plainNames = @(
  "AUTH_FROM", "CONTACT_EMAIL", "RAILOR_LLM_MODEL", "RAILOR_SEARCH_MODEL", "RAILOR_FRONTIER_MODEL", "RAILOR_INVOICE_MODEL",
  "RAILOR_WEB_CHECK", "RAILOR_WEB_CHECK_MODEL", "RAILOR_WEB_CHECK_DAILY_LIMIT", "RAILOR_WEB_CHECK_CONCURRENCY",
  "RAILOR_LIVE_PAYMENTS", "PARALLEL_MAX_SPEND_USD", "PARALLEL_RESERVE_USD", "PARALLEL_BUDGET_SCOPE",
  "COUNTRY_RESEARCH_LLM_MODEL", "COUNTRY_RESEARCH_MAX_QUERIES", "COUNTRY_RESEARCH_MAX_RESULTS_PER_QUERY",
  "COUNTRY_RESEARCH_MAX_SOURCE_DOCS", "COUNTRY_RESEARCH_MAX_CHARS_TO_LLM", "COUNTRY_RESEARCH_MIN_RECHECK_HOURS",
  "MARKET_DISCOVERY_LLM_MODEL", "MARKET_DISCOVERY_PARALLEL_SCOPE", "AIRWALLEX_PLATFORM_ENVIRONMENT",
  "XFLOW_PLATFORM_PUBLIC_QUOTES", "XFLOW_PLATFORM_ENVIRONMENT", "XFLOW_PLATFORM_ACCOUNT_ID",
  "DLOCAL_PLATFORM_PUBLIC_QUOTES", "DLOCAL_PLATFORM_ENVIRONMENT", "WISE_PLATFORM_PUBLIC_QUOTES", "WISE_PLATFORM_ENVIRONMENT",
  "TRANSAK_PLATFORM_PUBLIC_QUOTES", "TRANSAK_PLATFORM_ENVIRONMENT", "FLUTTERWAVE_PLATFORM_PUBLIC_QUOTES",
  "FLUTTERWAVE_PLATFORM_ENVIRONMENT", "CRYPTO_PAYMENTS", "DODO_PAYMENTS_ENVIRONMENT", "DODO_PRODUCT_PLUS", "DODO_PRODUCT_PRO",
  "DODO_PRODUCT_FREELANCER", "DODO_PRODUCT_PLUS_IN", "DODO_PRODUCT_FREELANCER_IN", "CREEM_PRODUCT_FREELANCER",
  "BILLING_COUNTRY_HEADER", "BILLING_REFERENCE_PRICES_VERIFIED",
  "DODO_PRODUCT_BUSINESS", "DODO_PRODUCT_SCALE", "DODO_PRODUCT_TOP_UP", "CREEM_PRODUCT_PLUS", "CREEM_PRODUCT_PRO",
  "CREEM_PRODUCT_BUSINESS", "CREEM_PRODUCT_SCALE", "CREEM_PRODUCT_TOP_UP", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_TEMPLATE", "WHATSAPP_TEMPLATE_LANGUAGE", "ARCPAY_BASE_URL", "GOOGLE_SITE_VERIFICATION", "BING_SITE_VERIFICATION",
  "INDEXNOW_KEY", "POSTHOG_REGION"
)

$missing = @("CRON_SECRET", "CREDENTIALS_ENCRYPTION_KEY") | Where-Object { -not $values.ContainsKey($_) }
if ($missing) { throw "These are required and empty in ${EnvFile}: $($missing -join ', ')" }
$instance = "${Project}:${Region}:railor-primary-pg18"
$values.Remove("DATABASE_URL")
if ($values["REMOTE_SANDBOX"] -eq "true") { throw "Production setup requires Remote production credentials. Use a separate environment for sandbox testing." }
if (-not ($values.ContainsKey("RESEND_API_KEY") -or $values.ContainsKey("SMTP_URL"))) { throw "Sign-in email needs RESEND_API_KEY or SMTP_URL." }
Write-Host "Found $(($secretNames | Where-Object { $values.ContainsKey($_) }).Count) secrets and $(($plainNames | Where-Object { $values.ContainsKey($_) }).Count) settings."
Write-Host "Not in the file (skipped): $(($secretNames | Where-Object { -not $values.ContainsKey($_) }) -join ', ')"

# --- Google Cloud -------------------------------------------------------------
Write-Host "`n== APIs"
Invoke-Gcloud services enable sqladmin.googleapis.com run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com secretmanager.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com "--project=$Project"
$number = (& gcloud projects describe $Project "--format=value(projectNumber)")
if (-not $number) { throw "Could not read the project number." }

if (-not (Test-Gcloud artifacts repositories describe railor "--location=$Region" "--project=$Project")) {
  Invoke-Gcloud artifacts repositories create railor --repository-format=docker "--location=$Region" "--project=$Project"
}

Write-Host "`n== Service accounts"
$runtime = "railor-web@$Project.iam.gserviceaccount.com"
$deployer = "railor-web-deploy@$Project.iam.gserviceaccount.com"
foreach ($account in @("railor-web", "railor-web-deploy")) {
  if (-not (Test-Gcloud iam service-accounts describe "$account@$Project.iam.gserviceaccount.com" "--project=$Project")) {
    Invoke-Gcloud iam service-accounts create $account "--display-name=$account" "--project=$Project"
    Start-Sleep -Seconds 10
  }
}

Write-Host "`n== Secrets"
$state = (& gcloud secrets versions describe latest --secret=railor-gcp-app "--project=$Project" "--format=value(state)")
if ($LASTEXITCODE -ne 0 -or $state -ne "ENABLED") { throw "Cloud SQL application secret unavailable" }
$secretRefs = @("DATABASE_URL=railor-gcp-app:latest")
foreach ($name in $secretNames) {
  if (-not $values.ContainsKey($name)) { continue }
  $secret = "railor-web-$name"
  if (-not (Test-Gcloud secrets describe $secret "--project=$Project")) {
    Invoke-Gcloud secrets create $secret --replication-policy=automatic "--project=$Project"
  }
  $current = (& gcloud secrets versions access latest "--secret=$secret" "--project=$Project" 2>$null)
  if ($current -cne $values[$name]) {
    $temp = [System.IO.Path]::GetTempFileName()
    try {
      [System.IO.File]::WriteAllText($temp, $values[$name])
      Invoke-Gcloud secrets versions add $secret "--data-file=$temp" "--project=$Project"
    } finally { Remove-Item -LiteralPath $temp -Force }
  }
  Invoke-Gcloud secrets add-iam-policy-binding $secret "--member=serviceAccount:$runtime" --role=roles/secretmanager.secretAccessor "--project=$Project" "--format=none"
  $secretRefs += "$name=${secret}:latest"
}

# --- image ---------------------------------------------------------------------
if (-not $Image) {
  $Image = "$Region-docker.pkg.dev/$Project/railor/web:setup-$(Get-Date -Format yyyyMMddHHmm)"
  Write-Host "`n== Building the image (about 5-10 minutes)"
  $substitutions = "_IMAGE=$Image,_APP_URL=$AppOrigin"
  foreach ($pair in @(@("_POSTHOG_KEY", "NEXT_PUBLIC_POSTHOG_KEY"), @("_POSTHOG_UI_HOST", "NEXT_PUBLIC_POSTHOG_UI_HOST"), @("_POSTHOG_REGION", "POSTHOG_REGION"), @("_SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN"))) {
    if ($values.ContainsKey($pair[1])) { $substitutions += ",$($pair[0])=$($values[$pair[1]])" }
  }
  Invoke-Gcloud builds submit "--project=$Project" --config deploy/web/cloudbuild.yaml "--substitutions=$substitutions" .
}

# --- service -------------------------------------------------------------------
Write-Host "`n== Cloud Run service"
$plain = [ordered]@{}
foreach ($name in $plainNames) { if ($values.ContainsKey($name)) { $plain[$name] = $values[$name] } }
# Production values, whatever the file says.
$plain["APP_ORIGIN"] = $AppOrigin
$plain["NEXT_PUBLIC_APP_URL"] = $AppOrigin
$plain["AUTH_EMAIL_TRANSPORT"] = "smtp"
$plain["RAILOR_SQL_CONNECTION"] = $instance
$plain["RAILOR_AUTO_MIGRATE"] = "false"
$plain["RAILOR_SHOW_SANDBOX_QUOTES"] = "false"
$plain["REMOTE_SANDBOX"] = "false"
if (-not $plain.Contains("RAILOR_LIVE_PAYMENTS")) { $plain["RAILOR_LIVE_PAYMENTS"] = "disabled" }

$envYaml = [System.IO.Path]::GetTempFileName()
try {
  $yaml = ($plain.Keys | ForEach-Object { "${_}: '$($plain[$_] -replace "'", "''")'" }) -join "`n"
  [System.IO.File]::WriteAllText($envYaml, $yaml)
  Invoke-Gcloud run deploy $Service "--project=$Project" "--region=$Region" "--image=$Image" "--service-account=$runtime" "--env-vars-file=$envYaml" "--set-cloudsql-instances=$instance" "--set-secrets=$($secretRefs -join ',')" --cpu=1 --memory=1Gi --concurrency=40 --min-instances=0 --max-instances=4 --no-cpu-throttling --cpu-boost --timeout=300 --allow-unauthenticated
} finally { Remove-Item -LiteralPath $envYaml -Force }

# --- let GitHub deploy, without a key file -------------------------------------
Write-Host "`n== GitHub deploy access"
if (-not (Test-Gcloud iam workload-identity-pools describe github --location=global "--project=$Project")) {
  Invoke-Gcloud iam workload-identity-pools create github --location=global "--display-name=GitHub Actions" "--project=$Project"
}
if (-not (Test-Gcloud iam workload-identity-pools providers describe railor --workload-identity-pool=github --location=global "--project=$Project")) {
  Invoke-Gcloud iam workload-identity-pools providers create-oidc railor --workload-identity-pool=github --location=global "--project=$Project" --issuer-uri=https://token.actions.githubusercontent.com "--attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository" "--attribute-condition=assertion.repository=='$Repository' && assertion.ref=='refs/heads/main'"
}
# Only this repository's main branch can act as the deployer, and the deployer can only release this one service.
Invoke-Gcloud iam service-accounts add-iam-policy-binding $deployer --role=roles/iam.workloadIdentityUser "--member=principalSet://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/github/attribute.repository/$Repository" "--project=$Project" "--format=none"
Invoke-Gcloud run services add-iam-policy-binding $Service "--region=$Region" "--member=serviceAccount:$deployer" --role=roles/run.developer "--project=$Project" "--format=none"
Invoke-Gcloud artifacts repositories add-iam-policy-binding railor "--location=$Region" "--member=serviceAccount:$deployer" --role=roles/artifactregistry.writer "--project=$Project" "--format=none"
Invoke-Gcloud iam service-accounts add-iam-policy-binding $runtime "--member=serviceAccount:$deployer" --role=roles/iam.serviceAccountUser "--project=$Project" "--format=none"

$url = (& gcloud run services describe $Service "--region=$Region" "--project=$Project" "--format=value(status.url)")

if (Get-Command gh -ErrorAction SilentlyContinue) {
  $variables = [ordered]@{
    GCP_PROJECT = $Project; GCP_REGION = $Region; CLOUD_RUN_SERVICE = $Service
    GCP_WIF_PROVIDER = "projects/$number/locations/global/workloadIdentityPools/github/providers/railor"
    GCP_DEPLOY_SERVICE_ACCOUNT = $deployer; NEXT_PUBLIC_APP_URL = $AppOrigin; SMOKE_URL = $url
  }
  # Public values that are compiled into the browser code.
  foreach ($name in @("NEXT_PUBLIC_POSTHOG_KEY", "NEXT_PUBLIC_POSTHOG_UI_HOST", "NEXT_PUBLIC_SENTRY_DSN", "POSTHOG_REGION")) {
    if ($values.ContainsKey($name)) { $variables[$name] = $values[$name] }
  }
  foreach ($name in $variables.Keys) {
    & gh variable set $name --body $variables[$name] --repo $Repository
    if ($LASTEXITCODE -ne 0) { Write-Warning "Could not set the GitHub variable $name" }
  }
} else {
  Write-Warning "GitHub CLI (gh) not found: add the repository variables by hand."
}

Write-Host "`nDone. Test it here (go-live.ps1 is what moves railor.xyz):"
Write-Host "  $url"
Write-Host "When it looks right: deploy\web\go-live.ps1"
