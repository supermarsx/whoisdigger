---
layout: default
title: 'Troubleshooting'
nav_order: 5
---

# Troubleshooting

| What you see                                      | Check next                                                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Timeout, rate limit, or incomplete response       | Retry a single known domain, slow the bulk queue, and check the provider's limits                                                               |
| A blank field in the WHOIS table                  | Inspect the raw reply; the value may be redacted, absent, or not parsed                                                                         |
| DNS says no nameserver records                    | Check WHOIS or RDAP independently; no delegation does not prove availability                                                                    |
| RDAP returns an error                             | Try a known registered domain and check whether your provider supports that suffix                                                              |
| A bulk file fails to import                       | Try a tiny UTF-8 file with one entry per line and check the preview                                                                             |
| The analyser rejects a CSV                        | Retry with an unmodified WhoisDigger export and check separators/quotes                                                                         |
| History or cache appears empty                    | Confirm the active profile and file path; cache and history are separate                                                                        |
| Installer reports no compatible release or digest | Use [Releases](https://github.com/supermarsx/whoisdigger/releases) or [build from source](development.md); don't substitute an unverified asset |
| Desktop bundle does not start                     | Check [Tauri's platform prerequisites](https://v2.tauri.app/start/prerequisites/), then report the OS and exact error                           |

If you are deciding whether to purchase a domain, compare uncertain findings with a registrar.
When filing a [GitHub issue](https://github.com/supermarsx/whoisdigger/issues), include the version, OS/architecture, lookup method,
expected outcome and a minimal example. Remove personal data, private candidate lists, proxy
credentials, and API keys from logs and settings before sharing.
