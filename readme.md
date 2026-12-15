# WhoisDigger

**One domain or a whole shortlist.** WhoisDigger is a desktop toolkit for domain research, bulk
lookups, and working with results. The current app uses a Tauri 2 interface and a Rust backend.

[![Docs](https://img.shields.io/badge/docs-read%20the%20guide-2563eb?style=flat-square)](https://supermarsx.github.io/whoisdigger/)
[![CI](https://img.shields.io/github/actions/workflow/status/supermarsx/whoisdigger/node.js.yml?branch=master&style=flat-square)](https://github.com/supermarsx/whoisdigger/actions/workflows/node.js.yml)
[![Downloads](https://img.shields.io/github/downloads/supermarsx/whoisdigger/total?style=flat-square)](https://github.com/supermarsx/whoisdigger/releases)
[![Stars](https://img.shields.io/github/stars/supermarsx/whoisdigger?style=flat-square)](https://github.com/supermarsx/whoisdigger/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-334155?style=flat-square)](license.md)

![Screenshot of the WhoisDigger desktop app](https://github.com/user-attachments/assets/4879093d-73a6-4bc8-b1d3-87b0f1bbc007)

## Quick start

[![Releases](https://img.shields.io/badge/releases-view%20downloads-2563eb?style=flat-square)](https://github.com/supermarsx/whoisdigger/releases)
[![Source ZIP](https://img.shields.io/badge/source-download%20ZIP-334155?style=flat-square)](https://github.com/supermarsx/whoisdigger/archive/refs/heads/master.zip)

The public **0.0.4 preview is the older Electron app**, not the current Tauri build. To run the
current app before a stable Tauri package is published, [build from source](docs/development.md). Once the
[build prerequisites](docs/development.md#prerequisites) are installed, this starts the current app:

```sh
git clone https://github.com/supermarsx/whoisdigger.git && cd whoisdigger && npm ci && npm start
```

**Windows x64 (PowerShell)** and **Linux x64 (shell)** release installers:

```powershell
irm https://raw.githubusercontent.com/supermarsx/whoisdigger/master/scripts/install.ps1 | iex
```

```sh
curl -fsSL https://raw.githubusercontent.com/supermarsx/whoisdigger/master/scripts/install.sh | sh
```

These helpers require a compatible stable release with an asset SHA-256 digest. If there isn't
one, they stop without running anything. Prefer to review scripts before piping them to a shell?
See [installation and verification](docs/install.md).

## First lookup

1. Open **Simple whois** and enter `example.com`. Compare the displayed status with the raw reply.
2. Open **Bulk whois** and paste a few candidates or load a small [sample list](sample_lists/).
3. Review, then export the results. Reopen a results CSV with **Bulk Analyser** in the extended menu.

## What you can do

- Inspect WHOIS responses and compare registration clues.
- Check candidate names from a short list or combine words with TLDs.
- Use DNS delegation as a signal, not as evidence that you can register a domain.
- Revisit saved history, analyse an export, or keep separate local profiles.
- Run WHOIS, DNS, or RDAP [from the Rust CLI](docs/cli.md).

## Docs

[Desktop workflows](docs/usage.md) · [Settings and privacy](docs/settings.md) ·
[Troubleshooting](docs/troubleshooting.md) · [Build and development](docs/development.md)

## Share or contribute

Found it useful? [Star the repo](https://github.com/supermarsx/whoisdigger/stargazers) or [share it with a friend](https://github.com/supermarsx/whoisdigger).
For a bug report, include your app version, platform, and a small example with private names and
credentials removed. See [Contributing](contributing.md) and [Issues](https://github.com/supermarsx/whoisdigger/issues).

## License

[MIT](license.md).
