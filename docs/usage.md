---
layout: default
title: 'Desktop workflows'
nav_order: 2
---

# Desktop workflows

## Single lookups

Open **Simple whois**, enter a domain such as `example.com`, and select the magnifying glass.
The result can include the registrar, creation or expiration date, and raw WHOIS response when
the upstream server provides them. Some registries redact fields or use a format the app cannot
fully parse. Check the raw reply before treating a label as reliable.

## Bulk lookup

1. Open **Bulk whois** and choose the file input or the wordlist input.
2. Load a newline-delimited UTF-8 list or paste a few candidates. For example, try two lines:
   `example.com` and `example.org`. If you are expanding bare names, preview the TLD selection
   (for example `com,net,org`) before starting.
3. Review the file preview and estimated size. Five base names times three suffixes is up to 15
   lookups before filtering or deduplication.
4. Start with low concurrency, check the first results, and export the completed data. Keep
   uncertain results as uncertain.

The repository includes [sample input lists](https://github.com/supermarsx/whoisdigger/tree/master/sample_lists). Avoid sending large
test lists through a public registry unless you have checked its usage limits.

## Analyse or export results

Open the extended navigation and choose **Bulk Analyser** to load a results CSV, inspect the
file preview, and review the imported records without doing another lookup. Prefer a CSV
exported by WhoisDigger when troubleshooting compatibility. See
[export preferences](settings.md#exports-and-appearance) for separators and quoting.

## Monitor and history

- **Monitor** in Bulk Analyser checks the watch list while the desktop app is running. Add up to
  250 domain names, set the interval (5,000–3,600,000 milliseconds), and choose **Start**. The first
  round runs immediately and checks one name at a time; the interval starts after the round
  finishes. **Stop** lets the current request finish and discards its result. Use Punycode for
  international names. A status change isn't a guarantee of registration availability.
- **History** displays recorded lookups for the active profile. **Clear history** removes the
  records from that history database. Export or back up useful records first.
- **Options** manages settings, named profiles, and local data. The extended menu also exposes
  developer-oriented or legacy UI; not every historical control is a supported Tauri feature.

## WHOIS, RDAP, and DNS

| Method | Useful for                                             | Do not assume                                                             |
| ------ | ------------------------------------------------------ | ------------------------------------------------------------------------- |
| WHOIS  | Inspecting text from the registrar or registry server  | A redacted, unparsed, or throttled response proves availability           |
| RDAP   | Reading structured registration information over HTTPS | Every TLD has a usable endpoint or every HTTP error means no registration |
| DNS    | Checking nameserver records or delegation              | A registered domain always has nameserver records                         |

The [CLI](cli.md) offers explicit method selection for all three.
