param([switch]$Inspect, [switch]$Publish)
$ErrorActionPreference = 'Stop'
if (!$Inspect -and !$Publish) { throw 'Use -Inspect or -Publish.' }
$project = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
$tag = "v$version"
$repo = 'laggy-boy/GameFun'
$env:GCM_INTERACTIVE = 'Never'
$query = "protocol=https`nhost=github.com`nusername=laggy-boy`n`n"
$credentialLines = $query | git credential fill 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Sign in to Git Credential Manager as laggy-boy first.' }
$credentialFields = @{}
foreach ($line in $credentialLines) { $parts = $line -split '=',2; if ($parts.Length -eq 2) { $credentialFields[$parts[0]] = $parts[1] } }
if (!$credentialFields['password']) { throw 'No GitHub credential was returned.' }
$headers = @{Authorization='Bearer ' + $credentialFields['password']; Accept='application/vnd.github+json'; 'User-Agent'='GameFun-Release'; 'X-GitHub-Api-Version'='2022-11-28'}
try {
    $account = Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers $headers
    if ($account.login -ne 'laggy-boy') { throw 'The saved account does not match laggy-boy.' }
    $metadata = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo" -Headers $headers
    $releases = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases" -Headers $headers
    if ($Inspect) {
        Write-Output "Verified account: $($account.login)"
        Write-Output "Repository: $($metadata.html_url)"
        foreach ($release in $releases) {
            Write-Output "Release: $($release.tag_name) · draft=$($release.draft)"
            foreach ($asset in $release.assets) { Write-Output "Asset: $($asset.name) ($($asset.size) bytes)" }
        }
        $runs = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/actions/runs?per_page=5" -Headers $headers
        $localHead = (git -C $project rev-parse HEAD).Trim()
        foreach ($run in ($runs.workflow_runs | Where-Object { $_.head_sha -eq $localHead })) {
            Write-Output "Workflow: $($run.name) · $($run.head_sha.Substring(0,7)) · $($run.status)/$($run.conclusion) · $($run.html_url)"
            if ($run.conclusion -eq 'failure') {
                $jobs = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/actions/runs/$([long]$run.id)/jobs" -Headers $headers
                foreach ($job in $jobs.jobs) {
                    if ($job.conclusion -ne 'failure') { continue }
                    foreach ($step in $job.steps) { if ($step.conclusion -eq 'failure') { Write-Output "Failed step: $($step.name)" } }
                    $checkId = [long]($job.check_run_url -split '/')[-1]
                    $annotations = @(Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/check-runs/$checkId/annotations" -Headers $headers)
                    foreach ($annotation in $annotations) { Write-Output "Build diagnostic: $($annotation.message)" }
                    $logResponse = Invoke-WebRequest -Uri "https://api.github.com/repos/$repo/actions/jobs/$([long]$job.id)/logs" -Headers $headers
                    $logText = if ($logResponse.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($logResponse.Content) } else { [string]$logResponse.Content }
                    $logText -split "`n" | Select-String -Pattern 'Error:|failed|Exception|Could not|Unsupported|sdkmanager' -Context 1,2 | Select-Object -Last 7 | ForEach-Object { Write-Output $_.ToString() }
                }
            }
        }
    }
    if ($Publish) {
        & (Join-Path $PSScriptRoot 'verify-release.ps1')
        $assets = @("Shadow-the-Cat-$tag.apk", "Shadow-the-Cat-$tag.apk.sha256", "Shadow-the-Cat-$tag-source.zip", "Shadow-the-Cat-$tag-source.zip.sha256")
        foreach ($name in $assets) { if (!(Test-Path -LiteralPath (Join-Path $project "release\$name"))) { throw "Missing release asset: $name" } }
        $head = (git -C $project rev-parse HEAD).Trim()
        if (git -C $project status --porcelain) { throw 'Commit the reviewed source changes before publishing.' }
        $remote = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/commits/main" -Headers $headers
        if ($remote.sha -ne $head) { throw 'Push the reviewed commit to GitHub main before publishing.' }
        if ($releases | Where-Object { $_.tag_name -eq $tag }) { throw 'This release already exists; refusing to overwrite it.' }
        $body = @{tag_name=$tag; target_commitish=$head; name="Shadow the Cat $version"; body=[IO.File]::ReadAllText((Join-Path $project 'RELEASE_NOTES.md')); draft=$true; prerelease=$false} | ConvertTo-Json
        $release = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$repo/releases" -Headers $headers -Body $body -ContentType 'application/json'
        foreach ($name in $assets) {
            $file = Join-Path $project "release\$name"
            $upload = "https://uploads.github.com/repos/$repo/releases/$($release.id)/assets?name=$([Uri]::EscapeDataString($name))"
            $asset = Invoke-RestMethod -Method Post -Uri $upload -Headers $headers -InFile $file -ContentType 'application/octet-stream'
            if ($asset.size -ne (Get-Item -LiteralPath $file).Length) { throw "Uploaded asset size mismatch: $name" }
        }
        $published = Invoke-RestMethod -Method Patch -Uri "https://api.github.com/repos/$repo/releases/$($release.id)" -Headers $headers -Body (@{draft=$false;make_latest='true'} | ConvertTo-Json) -ContentType 'application/json'
        Write-Output "Published release: $($published.html_url)"
    }
} finally {
    $credentialLines = $null; $credentialFields.Clear(); $headers.Clear()
}
