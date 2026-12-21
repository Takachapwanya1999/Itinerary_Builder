param([Parameter(Mandatory)][string]$ConfigPath)
$ErrorActionPreference = 'Stop'
& "$env:ProgramFiles\nodejs\node.exe" --use-system-ca "$PSScriptRoot\external-check.mjs" $ConfigPath
exit $LASTEXITCODE
