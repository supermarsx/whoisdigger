---
layout: default
title: 'CLI reference'
nav_order: 3
---

# CLI reference

`whoisdigger-cli` is separate from the desktop app. These commands assume you built the binary
and put it on your PATH. If not, replace `whoisdigger-cli` with
`cargo run --release --manifest-path src-tauri/Cargo.toml --bin whoisdigger-cli --` from the repo
root.

## Lookup

```sh
whoisdigger-cli lookup --domain example.com --lookup-type whois
whoisdigger-cli lookup --domain example.com --lookup-type rdap
whoisdigger-cli lookup --domain example.com --lookup-type dns
whoisdigger-cli lookup --wordlist words.txt --tlds com,org --concurrency 1 --timeout 5000
```

Use one bare label per line for the CLI wordlist: the CLI appends each selected TLD. Supply one
full domain with `--domain` when you do not want suffix expansion.

| Flag            | Default       | Meaning                                                                          |
| --------------- | ------------- | -------------------------------------------------------------------------------- |
| `--domain`      | None          | One complete domain; takes priority over a supplied wordlist                     |
| `--wordlist`    | None          | Path to newline-delimited bare labels                                            |
| `--tlds`        | `com,net,org` | Comma-separated suffixes; do not include spaces                                  |
| `--lookup-type` | `whois`       | `whois`, `dns`, or `rdap`                                                        |
| `--concurrency` | `5`           | Bulk workers; use a positive number                                              |
| `--timeout`     | `5000`        | Requested WHOIS timeout in milliseconds; DNS and RDAP use their backend behavior |

The Rust CLI prints lookup errors and does not guarantee a nonzero exit status for every failed
network lookup. Do not equate exit code zero with verified availability.

## Other commands

| Command                                                | What it does                                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `history --path history-default.sqlite --limit 20`     | Read a local history database; point at your profile database explicitly if needed                                                 |
| `cache --path request-cache.sqlite --clear`            | Delete all rows from that cache database; not a history clear                                                                      |
| `export --input results.json --output results.csv`     | Convert a JSON array with `domain` and `status` strings into a CSV; use normal domain/status values without delimiters or newlines |
| `config --path settings.json`                          | Print settings JSON; may include secrets                                                                                           |
| `config --path settings.json --get lookupGeneral.type` | Read a nested value by dotted path                                                                                                 |

CLI paths default to the current directory, not the desktop app's settings folder. Use
`--help` or `lookup --help` for current flags. Prefer the desktop Options screen for edits:
the CLI `--set` implementation writes top-level string values and is not a typed dotted-path
editor.
