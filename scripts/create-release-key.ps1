$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$keyDir = Join-Path $project '.signing'
$keyPath = Join-Path $keyDir 'gamefun-release.jks'
$configPath = Join-Path $project 'signing.properties'
if ((Test-Path -LiteralPath $keyPath) -or (Test-Path -LiteralPath $configPath)) {
    throw 'Signing files already exist. Keep using your existing key; do not overwrite it.'
}
if (Test-Path -LiteralPath (Join-Path $project '.tools\jdk')) {
    $jdk = (Get-ChildItem (Join-Path $project '.tools\jdk') -Directory | Select-Object -First 1).FullName
} else { $jdk = $env:JAVA_HOME }
if (!$jdk) { throw 'Install JDK 17 first.' }
New-Item -ItemType Directory -Force -Path $keyDir | Out-Null
$randomBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Fill($randomBytes)
$password = [Convert]::ToBase64String($randomBytes)
# Pass passwords through an environment variable so they never appear in process arguments or logs.
$env:GAMEFUN_KEY_PASSWORD = $password
try {
    & (Join-Path $jdk 'bin\keytool.exe') -genkeypair -keystore $keyPath -storetype JKS -alias gamefun -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=GameFun, OU=Android, O=GameFun' -storepass:env GAMEFUN_KEY_PASSWORD -keypass:env GAMEFUN_KEY_PASSWORD -noprompt
    if ($LASTEXITCODE -ne 0) { throw 'Could not create signing key.' }
    $config = "storeFile=.signing/gamefun-release.jks`nstorePassword=$password`nkeyAlias=gamefun`nkeyPassword=$password`n"
    [IO.File]::WriteAllText($configPath, $config)
} finally { Remove-Item Env:GAMEFUN_KEY_PASSWORD -ErrorAction SilentlyContinue }
Write-Host 'Created local release signing key. Back up .signing and signing.properties privately; never upload them to GitHub.'
