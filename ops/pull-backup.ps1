param([switch]$Initialize)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$root = Join-Path $env:LOCALAPPDATA 'ChapTravel'
$folder = Join-Path $root 'Backups'
$vault = Join-Path $root 'Recovery'
$server = [IO.File]::ReadAllText((Join-Path $root 'backup-host.txt')).Trim()
if ($server -notmatch '^[a-zA-Z0-9][a-zA-Z0-9.-]*$') {throw 'Invalid backup host'}
$options = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=15','-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3')
$ssh = Join-Path $env:WINDIR 'System32\OpenSSH\ssh.exe'
$scp = Join-Path $env:WINDIR 'System32\OpenSSH\scp.exe'
foreach ($path in @($folder,$vault)) {
    [IO.Directory]::CreateDirectory($path) | Out-Null
}
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$remote = 'cd /var/backups/chap-travel && test -f last-verified && find last-verified -mmin -2160 | grep -q . && file=$(find . -maxdepth 1 -type f -name ''chap-*.dump.gpg'' ! -newer last-verified -mmin -2160 | sort | tail -1) && test -s ${file:?} && sha256sum ${file:?} /etc/chap-travel/backup.key'
$manifest = & $ssh @options $server $remote
if ($LASTEXITCODE -ne 0 -or $manifest.Count -ne 2) {throw 'No recent verified backup available'}
if ($manifest[0] -notmatch '^([a-f0-9]{64})  \./(chap-\d{8}T\d{6}Z\.dump\.gpg)$') {throw 'Unexpected backup name'}
$digest = $Matches[1]
$name = $Matches[2]
if ($manifest[1] -notmatch '^([a-f0-9]{64})  /etc/chap-travel/backup.key$') {throw 'Unexpected key metadata'}
$keyId = $Matches[1]
$protectedPath = Join-Path $vault "$keyId.dpapi"
function Test-RecoveryBytes([byte[]]$bytes) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        if ([BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-','') -ne $keyId) {throw 'Key verification failed'}
    } finally { $sha.Dispose() }
}
if (!(Test-Path -LiteralPath $protectedPath)) {
    if (!$Initialize) {throw 'New key detected. Run with -Initialize to escrow it.'}
    $encoded = & $ssh @options $server 'base64 -w0 /etc/chap-travel/backup.key'
    if ($LASTEXITCODE) {throw 'Key transfer failed'}
    $raw = [Convert]::FromBase64String($encoded)
    $encoded = $null
    try {
        Test-RecoveryBytes $raw
        [IO.File]::WriteAllBytes($protectedPath,[Security.Cryptography.ProtectedData]::Protect($raw,$null,$scope))
    } finally { [Array]::Clear($raw,0,$raw.Length) }
}
$check = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($protectedPath),$null,$scope)
try { Test-RecoveryBytes $check } finally { [Array]::Clear($check,0,$check.Length) }
$target = Join-Path $folder $name
if (!(Test-Path -LiteralPath $target)) {
    $partial = "$target.partial"
    & $scp @options -q "${server}:/var/backups/chap-travel/$name" $partial
    if ($LASTEXITCODE -or (Get-FileHash -LiteralPath $partial).Hash -ne $digest) {throw 'Backup transfer failed'}
    [IO.File]::Move($partial,$target)
}
if ((Get-FileHash -LiteralPath $target).Hash -ne $digest) {throw 'Backup integrity mismatch'}
[IO.File]::WriteAllText("$target.sha256","$digest  $name`n$keyId  backup.key`n")
Write-Output "Verified $name and Windows recovery key"
