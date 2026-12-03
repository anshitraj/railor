<#
  The whole first setup in one command. Run it yourself from the repository root:

    powershell -ExecutionPolicy Bypass -File deploy\web\start.ps1

  1. Signs you in to Vercel and downloads the production values to .env.production.local.
  2. Opens that file so you can fill whatever Vercel left empty, and checks the required ones.
  3. Runs setup.ps1 (secrets, Cloud Run service, GitHub auto-deploy).
  4. Deletes the downloaded file once setup succeeds.

  It does not move railor.xyz. That is go-live.ps1.
#>
param([string]$EnvFile = ".env.production.local")

$ErrorActionPreference = "Continue"
if (-not (Test-Path -LiteralPath "deploy\web\setup.ps1")) { throw "Run this from the repository root." }

# The file holds secrets: never continue if git would pick it up.
& git check-ignore -q $EnvFile
if ($LASTEXITCODE -ne 0) { throw "$EnvFile is not ignored by git. Stop." }

if (-not (Test-Path -LiteralPath $EnvFile)) {
  Write-Host "== Vercel (sign in if asked, and choose the project railor-web)"
  & npx --yes vercel link --project railor-web
  if ($LASTEXITCODE -ne 0) { throw "vercel link failed." }
  & npx --yes vercel env pull $EnvFile --environment=production
  if ($LASTEXITCODE -ne 0) { throw "vercel env pull failed." }
} else {
  Write-Host "Using the existing $EnvFile"
}

function Get-EmptyRequired {
  $filled = @{}
  foreach ($line in Get-Content -LiteralPath $EnvFile -Encoding UTF8) {
    if ($line -match '^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
      $name = $Matches[1]
      if ($Matches[2].Trim('"', "'") -ne "") { $filled[$name] = $true }
    }
  }
  $missing = @("DATABASE_URL", "CRON_SECRET", "CREDENTIALS_ENCRYPTION_KEY") | Where-Object { -not $filled[$_] }
  if (-not ($filled["RESEND_API_KEY"] -or $filled["SMTP_URL"])) { $missing = @($missing) + "RESEND_API_KEY" }
  return @($missing | Where-Object { $_ })
}

Write-Host "`nNotepad opens the file now. Check these before you close it:"
Write-Host "  - any value Vercel left empty (copy it from where you first got it)"
Write-Host "  - EXA_API_KEY and WISE_API_KEY (they were never added to Vercel)"
Write-Host "  - NEXT_PUBLIC_POSTHOG_KEY=  for analytics (free account at posthog.com; leave out to skip)"
while ($true) {
  $empty = Get-EmptyRequired
  if ($empty.Count) { Write-Host "Still empty and required: $($empty -join ', ')" }
  Start-Process notepad.exe -ArgumentList "`"$EnvFile`"" -Wait
  $empty = Get-EmptyRequired
  if (-not $empty.Count) { break }
  $answer = Read-Host "Still empty: $($empty -join ', '). Press Enter to edit again, or type q to stop"
  if ($answer -eq "q") { throw "Stopped. $EnvFile is kept; run this again when you have the values. Delete it if you give up." }
}

$go = Read-Host "`nCreate the Google Cloud service and secrets now? (y/n)"
if ($go -ne "y") { Write-Host "Nothing changed on Google Cloud. $EnvFile is kept."; return }

try {
  & "$PSScriptRoot\setup.ps1" -EnvFile $EnvFile
} catch {
  Write-Host "`nSetup failed: $($_.Exception.Message)"
  Write-Host "$EnvFile is kept so you can run this again."
  exit 1
}

Remove-Item -LiteralPath $EnvFile -Force
Write-Host "`nDeleted $EnvFile (the values are now in Google Secret Manager)."
