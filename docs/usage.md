# WhoisDigger usage and development

For downloads and the shortest path to your first lookup, start with the [README](../readme.md).

## Command-line lookups

The current source includes a separate Rust binary, [`whoisdigger-cli`](../src-tauri/src/bin/whoisdigger-cli.rs). From the repository root, use the release profile and spell out the long options:

```sh
cargo run --release --manifest-path src-tauri/Cargo.toml --bin whoisdigger-cli -- lookup --domain example.com --lookup-type whois
cargo run --release --manifest-path src-tauri/Cargo.toml --bin whoisdigger-cli -- lookup --domain example.com --lookup-type rdap
```

Use `lookup --help` for wordlist, TLD, concurrency, and timeout options. The CLI also defines `history`, `cache`, `export`, and `config` subcommands.

## Build from source

Install Node.js 20 or newer, npm, Rust, and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your operating system.

```sh
git clone https://github.com/supermarsx/whoisdigger.git
cd whoisdigger
npm ci
npm start
```

Use `npm run build:app` to build a desktop bundle on your platform. For frontend development, use `npm test`, `npm run lint`, and `npm run format:check`.

## Settings

Use the settings screen for appearance and runtime preferences. The [defaults and descriptions](../app/ts/appsettings.ts) list the current keys; the [settings schema](../app/ts/common/settings-base.ts) defines their types.

- `theme.followSystem` follows your operating system's light or dark appearance.
- `ui.confirmExit` prompts before closing the desktop app.
- `lookupAssumptions` contains fallback rules for rate limits, unparsable responses, and DNS lookup failures. Changing these can change the label in the results without changing the domain's actual registration status. Leave uncertain results uncertain if you are using them to make a purchase decision.

## CLI reference

| Command   | Purpose                                                                                                     |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| `lookup`  | Query one domain with `--domain`, or supply a wordlist with `--wordlist` and choose suffixes with `--tlds`. |
| `history` | Read a history database, optionally specifying `--path` and `--limit`.                                      |
| `cache`   | Use `--path` to select a request cache database. `--clear` deletes its cached rows.                         |
| `export`  | Convert a JSON array containing `domain` and `status` fields to CSV using `--input` and `--output`.         |
| `config`  | Display a JSON settings file or read one value with `--get`. Prefer the desktop settings screen for edits.  |

For local UI development, `npm run dev` watches the frontend and launches Tauri. Locale JSON files are in [`app/locales/`](../app/locales/). The separate [AI notes](ai.md) and [training notes](ai_training.md) describe experimental work, not a way to confirm registration availability.
