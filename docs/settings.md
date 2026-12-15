---
layout: default
title: 'Settings and local data'
nav_order: 4
---

# Settings and local data

Open **Options** from the extended menu. The screen shows the configuration and data paths and
supports saving/reloading configurations, managing profiles, and selecting a history or cache
database. Defaults below describe the current source, not a compatibility guarantee for older
Electron settings.

## Lookup and pacing

| Group                                                                           | Common settings                                                                                                     |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `lookupGeneral`                                                                 | WHOIS by default; Public Suffix List processing on; follow depth 3; timeout 2,500 ms; delay 1,500 ms; concurrency 4 |
| `lookupRandomizeFollow`, `lookupRandomizeTimeout`, `lookupRandomizeTimeBetween` | Optional ranges; randomisation off by default                                                                       |
| `lookupConversion`                                                              | Converts internationalised names by default, using UTS #46                                                          |
| `lookupProxy`                                                                   | Disabled by default; single address or list; remember external proxy operators may see queries                      |
| `lookupAssumptions`                                                             | Fallback heuristics for registry rate limits, unparsable responses and DNS failures; not evidence of registration   |

Keep pacing conservative. Raising concurrency can get a range blocked or make results less
useful. Do not use proxies to bypass a provider's rate limits.

## Exports and appearance

- `lookupExport` controls separator, quoting, line endings, extensions, filename suggestion, and
  whether files open after exporting. Defaults are comma, double quotes and LF for CSV.
- `theme.followSystem` follows the OS theme; `theme.darkMode` controls the manual preference.
- `ui.language` defaults to English; `ui.confirmExit` is on by default.
- `lookupMisc.onlyCopy` defaults to copying a domain rather than opening it as a website.

## Local data and privacy

Open **Options → Open data folder** to find the active app data location rather than guessing
a platform-specific path. Configuration, profiles, and SQLite history/cache files can contain
private domain ideas, response data or proxy credentials. Back up or export before changing
profiles or merging databases. Disable optional request caching if you do not want a disk cache;
clearing it does not clear history. The default cache TTL setting is 3,600 seconds when enabled.

There is no hosted WhoisDigger lookup server. WHOIS, RDAP, DNS, and proxy operators can receive
the queries they handle. Optional experiments can use an external model endpoint when explicitly
configured; do not send private domain searches or raw contact information to it without
permission. AI settings are disabled by default and not required for normal lookups.

The complete [default keys](https://github.com/supermarsx/whoisdigger/blob/master/app/ts/appsettings.ts) and
[settings schema](https://github.com/supermarsx/whoisdigger/blob/master/app/ts/common/settings-base.ts) distinguish the configuration
surface from the behavior of any specific older release.
