$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
$env:JAVA_HOME = (Get-ChildItem -LiteralPath (Join-Path $project '.tools\jdk') -Directory | Select-Object -First 1).FullName
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
$buildTools = Join-Path $project '.tools\android-sdk\build-tools\35.0.0'
$apk = Join-Path $project "release\Shadow-the-Cat-v$version.apk"
$signer = Join-Path $buildTools 'apksigner.bat'
$signature = & $signer verify --verbose --print-certs $apk
if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
$signature | Write-Output
$previous = Join-Path $project 'release\GameFun-v1.0.0.apk'
if ($version -ne '1.0.0' -and (Test-Path -LiteralPath $previous)) {
    $old = & $signer verify --print-certs $previous
    if ($LASTEXITCODE -ne 0) { throw 'Previous APK signature verification failed.' }
    $currentFingerprint = ($signature | Select-String '^Signer #1 certificate SHA-256 digest:' | Select-Object -First 1).Line
    $oldFingerprint = ($old | Select-String '^Signer #1 certificate SHA-256 digest:' | Select-Object -First 1).Line
    if (!$currentFingerprint -or $currentFingerprint -ne $oldFingerprint) { throw 'The new APK must use the version 1 signing identity.' }
    Write-Output 'Upgrade identity verified: same signing certificate as version 1.0.0.'
}
$badging = & (Join-Path $buildTools 'aapt.exe') dump badging $apk
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect APK manifest.' }
$androidBuild = Get-Content -LiteralPath (Join-Path $project 'app\build.gradle') -Raw
$versionCode = [regex]::Match($androidBuild, 'versionCode\s+(\d+)').Groups[1].Value
if (!($badging | Select-String "name='com.gamefun.shadow' versionCode='$versionCode' versionName='$version'")) { throw 'Unexpected APK version or application ID.' }
if (!($badging | Select-String "^application-label:'Shadow the Cat'")) { throw 'Unexpected Android app display name.' }
foreach ($name in @("Shadow-the-Cat-v$version.apk", "Shadow-the-Cat-v$version-source.zip")) {
    $file = Join-Path $project "release\$name"
    $recorded = (Get-Content -LiteralPath "$file.sha256" -Raw).Split(' ')[0]
    if ($recorded -ne (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()) { throw "Checksum mismatch: $name" }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead((Join-Path $project "release\Shadow-the-Cat-v$version-source.zip"))
try {
    $entries = $zip.Entries.FullName
    $forbidden = $entries | Where-Object { $_ -match '(^|/)(\.signing|\.tools|node_modules|\.gradle|build)(/|$)|signing\.properties|\.jks$|local\.properties' }
    if ($forbidden -or ($entries -match '(^|/)(\.qa|sample\.js)(/|$)|\.pdf$')) { throw 'Private or generated files were included in the public source archive.' }
    foreach ($required in @('app/src/main/java/com/gamefun/shadow/MusicLibrary.java','app/src/main/java/com/gamefun/shadow/TrackCatalog.java','app/src/main/java/com/gamefun/shadow/LocalAi.java','app/src/main/java/com/gamefun/shadow/OllamaTransport.java','tests/native/OllamaTransportTest.java','RELEASE_NOTES.md','.github/workflows/android.yml','gradle/wrapper/gradle-wrapper.jar','app/src/main/assets/utilities.js','app/src/main/assets/utilities.css','app/src/main/java/com/gamefun/shadow/AppLauncher.java','tests/ui/utilities.spec.cjs','app/src/main/assets/ask.js','app/src/main/assets/reader.js','app/src/main/assets/reader.css','app/src/main/assets/pdfjs/LICENSE','app/src/main/assets/pdfjs/pdf.min.mjs','app/src/main/assets/pdfjs/pdf.worker.min.mjs','app/src/main/java/com/gamefun/shadow/ReaderVoice.java')) {
        if ($entries -notcontains $required) { throw "Missing public source file: $required" }
    }
    Write-Output "Source archive verified: $($entries.Count) files, no signing secrets or local caches."
} finally { $zip.Dispose() }
Write-Output "Version $version release assets verified."
