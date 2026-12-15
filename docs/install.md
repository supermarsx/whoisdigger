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

## Manual downloads

Open [latest release assets](https://github.com/supermarsx/whoisdigger/releases/latest) and match your operating system and
CPU to the package filename. The planned Tauri formats are:

| Platform | Architectures                         | Packages                                                                    |
| -------- | ------------------------------------- | --------------------------------------------------------------------------- |
| Windows  | x64 and ARM64                         | Setup EXE for interactive install or MSI for standard Windows Installer use |
| macOS    | Intel (x64) and Apple Silicon (ARM64) | DMG; open it and copy the app to Applications                               |
| Linux    | x64 and ARM64                         | DEB for compatible Debian-based distributions, or a runnable AppImage       |

These are target formats. Use only a file actually listed on the stable release page,
and verify its digest before opening it. If that release or architecture is missing,
use the [source build guide](development.md) rather than installing a package for a
different CPU.

## Windows (x64 or ARM64)

The release helper selects the Setup EXE for your CPU. It downloads it, verifies its SHA-256 digest, and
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

## Linux (x64 or ARM64)

The helper needs `curl` and `python3`. It selects and verifies the AppImage for your CPU and installs it to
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

## What the helpers verify

Both scripts query the repository's latest stable release and select the single matching asset for your operating system and CPU:

- Windows: `whoisdigger-windows-x64-setup.exe` or `whoisdigger-windows-arm64-setup.exe`
- Linux: `whoisdigger-linux-x64.AppImage` or `whoisdigger-linux-arm64.AppImage`

Each downloaded file must match the SHA-256 digest in the GitHub release API. A missing asset,
missing digest, network failure, or mismatch stops installation. This detects a corrupted or
unexpected asset; it is not publisher signing or an independent signature on the GitHub account.
The pipe-to-shell commands execute the installer **script** from the repository before it can
verify the **package**; use the inspection option if you do not want that behavior.

Compare manual downloads against `SHA256SUMS.txt` from the same release. For example, use
`Get-FileHash .\whoisdigger-windows-x64-setup.exe -Algorithm SHA256` on Windows or
`sha256sum whoisdigger-linux-x64.AppImage` on Linux.
