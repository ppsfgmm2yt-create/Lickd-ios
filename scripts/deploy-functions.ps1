# Deploy Supabase Edge Functions (filters Docker warning when Docker isn't installed)
param([string[]]$Functions = @("spotify-proxy", "daily-drop", "resolve-daily-drop", "price-ticker"))
$ErrorActionPreference = "Continue"
foreach ($fn in $Functions) {
  Write-Host "`nDeploying $fn..." -ForegroundColor Cyan
  $jwtFlag = if ($fn -eq "spotify-proxy") { " --no-verify-jwt" } else { "" }
  $output = Invoke-Expression "npx supabase functions deploy $fn$jwtFlag 2>&1"
  $output | Where-Object { $_ -notmatch "WARNING: Docker is not running" } | ForEach-Object { Write-Host $_ }
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Write-Host "`nDone." -ForegroundColor Green
