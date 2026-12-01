$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
$out = Join-Path $project "release\Shadow-the-Cat-v$version-source.zip"
New-Item -ItemType Directory -Force -Path (Join-Path $project 'release') | Out-Null
# Explicit public source allowlist: never bundle signing files or build caches.
$directories = @('app\src', 'scripts', 'tests', 'reference', '.github', 'gradle\wrapper')
$files = @('README.md', 'RELEASE.md', 'RELEASE_NOTES.md', 'CHANGELOG.md', 'VALIDATION.md', '.gitignore', 'app\build.gradle', 'build.gradle', 'settings.gradle', 'gradle.properties', 'gradlew', 'gradlew.bat', 'package.json', 'package-lock.json', 'playwright.config.cjs')
$sourceFiles = @()
foreach ($directory in $directories) { $sourceFiles += Get-ChildItem -LiteralPath (Join-Path $project $directory) -File -Recurse }
foreach ($file in $files) {
    $path = Join-Path $project $file
    if (Test-Path -LiteralPath $path) { $sourceFiles += Get-Item -LiteralPath $path }
}
Add-Type -AssemblyName System.IO.Compression
$stream = [IO.File]::Open($out, [IO.FileMode]::Create)
$zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $sourceFiles) {
        $relative = [IO.Path]::GetRelativePath($project, $file.FullName).Replace('\', '/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $relative, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $zip.Dispose(); $stream.Dispose() }
$hash = (Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$out.sha256", "$hash  Shadow-the-Cat-v$version-source.zip`n")
Write-Host "Created public source archive: $out"
