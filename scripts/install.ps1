# Install the verified, canonical Windows package for $assetArch from the latest stable release.
& {
  $ErrorActionPreference = 'Stop'
  $architecture = if ($env:PROCESSOR_ARCHITEW6432) {
    $env:PROCESSOR_ARCHITEW6432
  } else {
    $env:PROCESSOR_ARCHITECTURE
  }
  if ($env:OS -ne 'Windows_NT') {
    throw 'This helper supports Windows only.'
  }
  $assetArch = switch ($architecture) {
    'AMD64' { 'x64' }
    'ARM64' { 'arm64' }
    default { throw 'This helper supports Windows x64 and ARM64 only.' }
  }

  # Windows PowerShell may otherwise use an obsolete default on older hosts.
  $oldProtocols = [Net.ServicePointManager]::SecurityProtocol
  $tempDirectory = $null
  try {
    [Net.ServicePointManager]::SecurityProtocol = $oldProtocols -bor [Net.SecurityProtocolType]::Tls12
    $repo = 'https://github.com/supermarsx/whoisdigger'
    $assetName = "whoisdigger-windows-$assetArch-setup.exe"
    $headers = @{ 'User-Agent' = 'WhoisDigger-Windows-Installer'; Accept = 'application/vnd.github+json' }
    try {
      $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/supermarsx/whoisdigger/releases/latest' -Headers $headers -TimeoutSec 30
    } catch {
      throw "Cannot read the latest stable release. See $repo/releases. $($_.Exception.Message)"
    }
    if ($release.draft -ne $false -or $release.prerelease -ne $false -or
      $release.tag_name -cnotmatch '\Av?[0-9]+(?:\.[0-9]+){1,2}\z') {
      throw "Expected a published stable release. See $repo/releases."
    }
    $assets = @($release.assets | Where-Object { $_.name -ceq $assetName })
    if ($assets.Count -ne 1 -or $assets[0].digest -cnotmatch '\Asha256:[0-9a-fA-F]{64}\z') {
      throw "No verifiable Windows package for $assetArch is available. See $repo/releases."
    }

    $tempDirectory = Join-Path ([System.IO.Path]::GetTempPath()) "whoisdigger-$([Guid]::NewGuid().ToString('N'))"
    New-Item -ItemType Directory -Path $tempDirectory | Out-Null
    $installer = Join-Path $tempDirectory $assetName
    $url = "$repo/releases/download/$($release.tag_name)/$assetName"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $installer -TimeoutSec 600
    $expected = $assets[0].digest.Substring(7)
    $actual = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash
    if ($actual -ine $expected) {
      throw 'SHA-256 mismatch; nothing installed.'
    }

    Write-Host "SHA-256 verified. Opening the WhoisDigger $($release.tag_name) installer."
    $process = Start-Process -FilePath $installer -Wait -PassThru
    if ($process.ExitCode -ne 0) {
      throw "The installer exited with code $($process.ExitCode)."
    }
  } finally {
    [Net.ServicePointManager]::SecurityProtocol = $oldProtocols
    if ($tempDirectory -and (Test-Path -LiteralPath $tempDirectory)) {
      Remove-Item -LiteralPath $tempDirectory -Recurse -Force
    }
  }
}
