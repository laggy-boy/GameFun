$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$toolRoot = Join-Path $project '.tools'
New-Item -ItemType Directory -Force -Path $toolRoot | Out-Null
function Fetch-Zip($Url, $Destination, $Archive) {
    if (!(Test-Path -LiteralPath $Destination)) {
        $archivePath = Join-Path $toolRoot $Archive
        if (!(Test-Path -LiteralPath $archivePath)) {
            Write-Host "Downloading $Archive..."
            Invoke-WebRequest -Uri $Url -OutFile $archivePath
        }
        Expand-Archive -LiteralPath $archivePath -DestinationPath $Destination -Force
    }
}
Fetch-Zip 'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse' (Join-Path $toolRoot 'jdk') 'jdk17.zip'
$env:JAVA_HOME = (Get-ChildItem (Join-Path $toolRoot 'jdk') -Directory | Select-Object -First 1).FullName
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
Fetch-Zip 'https://services.gradle.org/distributions/gradle-8.13-bin.zip' (Join-Path $toolRoot 'gradle') 'gradle-8.13.zip'
Fetch-Zip 'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip' (Join-Path $toolRoot 'android-cli') 'android-cli.zip'
$env:ANDROID_HOME = Join-Path $toolRoot 'android-sdk'
$env:GRADLE_USER_HOME = Join-Path $toolRoot 'gradle-cache'
$manager = Join-Path $toolRoot 'android-cli\cmdline-tools\bin\sdkmanager.bat'
New-Item -ItemType Directory -Force -Path $env:ANDROID_HOME | Out-Null
# Accept the Android SDK terms only for the local build environment.
1..40 | ForEach-Object { 'y' } | & $manager "--sdk_root=$env:ANDROID_HOME" --licenses
if ($LASTEXITCODE -ne 0) { throw 'SDK license setup failed' }
& $manager "--sdk_root=$env:ANDROID_HOME" 'platforms;android-36' 'build-tools;35.0.0' 'platform-tools'
if ($LASTEXITCODE -ne 0) { throw 'SDK installation failed' }
$sdkPath = $env:ANDROID_HOME.Replace('\', '/').Replace(':', '\:')
[IO.File]::WriteAllText((Join-Path $project 'local.properties'), "sdk.dir=$sdkPath`n")
& (Join-Path $toolRoot 'gradle\gradle-8.13\bin\gradle.bat') --project-dir $project wrapper --gradle-version 8.13 --distribution-type bin
if ($LASTEXITCODE -ne 0) { throw 'Gradle wrapper setup failed' }
Write-Host 'Android build tools ready.'
