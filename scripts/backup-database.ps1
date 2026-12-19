<#
.SYNOPSIS
  Exports the WorkGraph database to a folder on this computer, outside the repository.

.DESCRIPTION
  Writes two files per run: the public schema (pg_restore format) and the sign-in
  accounts (auth.users and auth.identities, data only). Both hold personal data.
  Keep them private: never commit them or upload them as a GitHub artifact.
  The connection string is read from $env:WORKGRAPH_DB_URL, or asked for without
  being shown. It is not written to disk or passed on a command line.

.EXAMPLE
  .\scripts\backup-database.ps1

.EXAMPLE
  .\scripts\backup-database.ps1 -OutputDir E:\Backups\WorkGraph
#>
[CmdletBinding()]
param(
  [string]$OutputDir = (Join-Path $env:USERPROFILE 'WorkGraph-backups')
)

$ErrorActionPreference = 'Stop'

function Test-InsideGitFolder([string]$Path) {
  while ($Path) {
    if (Test-Path -LiteralPath (Join-Path $Path '.git')) { return $true }
    $Path = Split-Path -Path $Path -Parent
  }
  return $false
}

$OutputDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDir)
if (Test-InsideGitFolder $OutputDir) {
  throw "Refusing to write inside a Git folder: $OutputDir. Choose a folder outside the repository."
}

$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $pgDump) {
  throw 'pg_dump was not found. Install the PostgreSQL client tools and add their bin folder to PATH (see docs/ops/database-backup.md).'
}

$url = $env:WORKGRAPH_DB_URL
if (-not $url) {
  $secure = Read-Host 'Database connection string (postgresql://...)' -AsSecureString
  $url = [System.Net.NetworkCredential]::new('', $secure).Password
}

$uri = $null
if (-not [System.Uri]::TryCreate($url, [System.UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -notmatch '^postgres(ql)?$') {
  throw 'That is not a postgresql:// connection string.'
}
$user, $password = $uri.UserInfo.Split(':', 2)
if (-not $user -or -not $password) {
  throw 'The connection string needs a user and a password. Percent-encode characters such as @ : / # in the password.'
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$publicFile = Join-Path $OutputDir "workgraph-$stamp-public.dump"
$authFile = Join-Path $OutputDir "workgraph-$stamp-auth.sql"

$pgNames = 'PGHOST', 'PGPORT', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGSSLMODE'
$previous = @{}
foreach ($name in $pgNames) { $previous[$name] = [System.Environment]::GetEnvironmentVariable($name) }

try {
  $env:PGHOST = $uri.Host
  $env:PGPORT = if ($uri.Port -gt 0) { "$($uri.Port)" } else { '5432' }
  $env:PGUSER = [System.Uri]::UnescapeDataString($user)
  $env:PGPASSWORD = [System.Uri]::UnescapeDataString($password)
  $env:PGDATABASE = $uri.AbsolutePath.TrimStart('/')
  $env:PGSSLMODE = 'require'

  & $pgDump.Source --format=custom --schema=public --no-owner --file=$publicFile
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed for the public schema (exit $LASTEXITCODE)." }

  & $pgDump.Source --data-only --table=auth.users --table=auth.identities --file=$authFile
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed for the sign-in accounts (exit $LASTEXITCODE)." }
}
finally {
  foreach ($name in $pgNames) { [System.Environment]::SetEnvironmentVariable($name, $previous[$name]) }
}

foreach ($file in $publicFile, $authFile) {
  $item = Get-Item -LiteralPath $file
  Write-Output ('{0}  {1:N1} MB' -f $item.FullName, ($item.Length / 1MB))
}
