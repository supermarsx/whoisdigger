---
layout: default
title: 'Install and verify'
nav_order: 1
---

# Install and verify

## Choose a build

- [GitHub Releases](https://github.com/supermarsx/whoisdigger/releases) lists published files. The 0.0.4 Windows 32-bit and Linux x64 ZIPs
  are older prerelease builds of the Electron app.
- A CI build of the current Tauri app is not a public release. To use the current code while there
  is no compatible stable package, follow [the source build guide](development.md).
- This documentation site is a guide, not a web-hosted copy of the desktop app.

## Windows x64

The release helper expects an x64 Setup EXE. It downloads it, verifies its SHA-256 digest, and
opens the normal installer (not a silent install). Windows may display a publisher warning for
unsigned releases.

```powershell
irm https://raw.githubusercontent.com/supermarsx/whoisdigger/master/scripts/install.ps1 | iex
```

To inspect the script before running it:

```powershell
Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/supermarsx/whoisdigger/master/scripts/install.ps1' -OutFile install-whoisdigger.ps1
Get-Content .\install-whoisdigger.ps1
& .\install-whoisdigger.ps1
```

Use **Installed apps** in Windows to uninstall a Setup EXE installation.

## Linux x64

The helper needs `curl` and `python3`. It verifies the AppImage and installs it to
`~/.local/bin/whoisdigger` (or `$XDG_BIN_HOME/whoisdigger` if set). It does not need `sudo`,
modify your PATH, or launch the app.

```sh
curl -fsSL https://raw.githubusercontent.com/supermarsx/whoisdigger/master/scripts/install.sh | sh
```

To inspect it first:

```sh
curl -fsSL 'https://raw.githubusercontent.com/supermarsx/whoisdigger/master/scripts/install.sh' -o install-whoisdigger.sh
less install-whoisdigger.sh
sh install-whoisdigger.sh
```

Run `~/.local/bin/whoisdigger` if that directory is not on your PATH. If your distro lacks the
AppImage's FUSE or system WebView dependencies, consult its AppImage packaging documentation or
[build from source](development.md). Uninstall by removing the executable you installed; it does
not automatically delete [your local data](settings.md#local-data-and-privacy).

## What the helper verifies

Both scripts query the repository's latest stable release and require exactly one canonical asset:

- `whoisdigger-windows-x64-setup.exe`
- `whoisdigger-linux-x64.AppImage`

Each downloaded file must match the SHA-256 digest in the GitHub release API. A missing asset,
missing digest, network failure, or mismatch stops installation. This detects a corrupted or
unexpected asset; it is not publisher signing or an independent signature on the GitHub account.
The pipe-to-shell commands execute the installer **script** from the repository before it can
verify the **package**; use the inspection option if you do not want that behavior.

You can also compare a manually downloaded file against its GitHub Release digest with
`Get-FileHash .\whoisdigger-windows-x64-setup.exe -Algorithm SHA256` on Windows or
`sha256sum whoisdigger-linux-x64.AppImage` on Linux.
