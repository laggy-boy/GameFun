param([switch]$Release, [switch]$Demo)
if ($Release -and $Demo) { throw 'Choose one build type.' }
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
$toolRoot = Join-Path $project '.tools'
if (Test-Path -LiteralPath (Join-Path $toolRoot 'jdk')) {
    $env:JAVA_HOME = (Get-ChildItem (Join-Path $toolRoot 'jdk') -Directory | Select-Object -First 1).FullName
    $env:ANDROID_HOME = Join-Path $toolRoot 'android-sdk'
    $env:GRADLE_USER_HOME = Join-Path $toolRoot 'gradle-cache'
    $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
}
if (!$env:JAVA_HOME) { throw 'JDK 17+ is required. Run scripts/bootstrap.ps1 first, or configure JAVA_HOME and ANDROID_HOME.' }
$gradle = Join-Path $project 'gradlew.bat'
$localGradle = Join-Path $toolRoot 'gradle\gradle-8.13\bin\gradle.bat'
if (Test-Path -LiteralPath $localGradle) { $gradle = $localGradle }
$tasks = @('assembleDebug', 'lintDebug')
if ($Release -or $Demo) {
    if (!(Test-Path -LiteralPath (Join-Path $project 'signing.properties')) -and !$env:GAMEFUN_KEYSTORE) { throw 'Run scripts/create-release-key.ps1 first, or supply signing.properties as described in RELEASE.md.' }
    $tasks = @('assembleRelease', 'lintRelease')
    if ($Demo) { $tasks = @('assembleDemo','lintDemo') }
}
& $gradle --project-dir $project @tasks
if ($LASTEXITCODE -ne 0) { throw 'Android build or lint failed.' }
$out = Join-Path $project 'release'
New-Item -ItemType Directory -Force -Path $out | Out-Null
if ($Demo) {
    $apk = Join-Path $project 'app\build\outputs\apk\demo\app-demo.apk'
    $name = "Shadow-Demo-v$version.apk"
} elseif ($Release) {
    $apk = Join-Path $project 'app\build\outputs\apk\release\app-release.apk'
    $name = "Shadow-the-Cat-v$version.apk"
} else {
    $apk = Join-Path $project 'app\build\outputs\apk\debug\app-debug.apk'
    $name = "Shadow-the-Cat-v$version-debug.apk"
}
$destination = Join-Path $out $name
Copy-Item -LiteralPath $apk -Destination $destination -Force
$hash = (Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText((Join-Path $out "$name.sha256"), "$hash  $name`n")
Write-Host "Built $destination"
