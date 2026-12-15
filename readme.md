# WhoisDigger

**Look up one domain or work through a whole shortlist.** WhoisDigger is a desktop app for bulk WHOIS and DNS lookups, with a Rust backend and a Tauri 2 interface.

[![Download preview](https://img.shields.io/badge/Download-legacy%20preview-2563eb?style=for-the-badge)](https://github.com/supermarsx/whoisdigger/releases/tag/0.0.4)
[![Get the source](https://img.shields.io/badge/Get%20the-source-334155?style=for-the-badge)](https://github.com/supermarsx/whoisdigger/archive/refs/heads/master.zip)

[![CI](https://github.com/supermarsx/whoisdigger/actions/workflows/node.js.yml/badge.svg?branch=master)](https://github.com/supermarsx/whoisdigger/actions/workflows/node.js.yml)
[![Release downloads](https://img.shields.io/github/downloads/supermarsx/whoisdigger/total)](https://github.com/supermarsx/whoisdigger/releases)
[![Stars](https://img.shields.io/github/stars/supermarsx/whoisdigger)](https://github.com/supermarsx/whoisdigger/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](license.md)

![Screenshot of the WhoisDigger desktop app](https://github.com/user-attachments/assets/4879093d-73a6-4bc8-b1d3-87b0f1bbc007)

## Quick start

- **Try the published preview.** [Windows (32-bit ZIP)](https://github.com/supermarsx/whoisdigger/releases/download/0.0.4/whoisdigger-win32-ia32.zip) and [Linux (x64 ZIP)](https://github.com/supermarsx/whoisdigger/releases/download/0.0.4/whoisdigger-linux-x64.zip) are available. These are older prerelease builds, not packages of the current Tauri code.
- **Try the current code.** [Build from source](docs/usage.md#build-from-source). The Releases page does not currently have a packaged Tauri build.

In the app, start with a single domain to see the raw WHOIS response. For a shortlist, use bulk lookup: enter candidates manually or load a wordlist, then review and export the results. The [sample lists](sample_lists/) are useful for checking the import format; start with a tiny list for live lookups.

## What it does

| Task                              | Use                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| Inspect a domain                  | Single WHOIS lookup with the raw response alongside the interpreted result.                         |
| Work through a shortlist          | Bulk WHOIS with wordlist import and configurable request settings.                                  |
| Check DNS delegation              | DNS sweep looks for nameserver records. Useful for triage, not proof that a name can be registered. |
| Review previous results           | Import CSV into the bulk results analyser.                                                          |
| Work with internationalised names | IDNA/Punycode handling and Public Suffix List filtering.                                            |

### Availability and privacy

No nameserver records does **not** mean a domain is available. Registration data can also be redacted, rate-limited, or inconclusive. Confirm availability with a registrar before relying on a result, and keep bulk requests within the provider's limits.

Lookups run from your machine rather than through a hosted WhoisDigger service. The WHOIS servers, RDAP services, DNS resolvers, and any proxy you configure can still see the queries they handle. Optional local caching can retain results on disk.

## More documentation

- [Command-line reference, settings, and source builds](docs/usage.md)
- [Contributing](contributing.md)

## Contribute

See [contributing.md](contributing.md) or [open an issue](https://github.com/supermarsx/whoisdigger/issues) with your platform, app version, and a small example. Remove private search terms or personal information from any logs or raw responses you share.

If WhoisDigger helped, [star the repo](https://github.com/supermarsx/whoisdigger/stargazers) or [send it to a friend](https://github.com/supermarsx/whoisdigger).

## License

[MIT](license.md).
