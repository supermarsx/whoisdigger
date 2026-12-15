---
layout: default
title: 'Build and development'
nav_order: 6
---

# Build and development

## Prerequisites

Install Node.js 24.15 or newer in the 24.x LTS series, npm, Rust, Git, and the
[Tauri 2 system prerequisites](https://v2.tauri.app/start/prerequisites/). These include the
platform webview and native compiler tooling. CI pins Rust 1.100.1 on all six native runners.
Build on the target operating system when possible.

```sh
git clone https://github.com/supermarsx/whoisdigger.git
cd whoisdigger
npm ci
npm start
```

To clone and launch from a shell in one line after installing the prerequisites:

```sh
git clone https://github.com/supermarsx/whoisdigger.git && cd whoisdigger && npm ci && npm start
```

You can also [download a repository snapshot](https://github.com/supermarsx/whoisdigger/archive/refs/heads/master.zip)
instead of cloning.

## Build and test

```sh
npm run build:app
npm run lint
npm run format:check
npm test
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Tauri writes native bundles beneath the Cargo release target directory (normally
`src-tauri/target/release/bundle/`). Exact files depend on the target platform. A frontend
build alone does not produce an installer. The CLI can be built separately:

```sh
cargo build --locked --release --manifest-path src-tauri/Cargo.toml --bin whoisdigger-cli
```

For frontend changes, `npm run dev` starts the watcher and Tauri. Templates live under
`app/html/templates`, UI source under `app/ts`, locale JSON under `app/locales`, and
Tauri commands under `src-tauri/src/tauri_app/commands`.

## Companion UI

The Next.js project in `ui/` is separate from the Bulma renderer shipped with Tauri.
Use its own lockfile and check it separately:

```sh
cd ui
npm ci
npm run lint
npm run build
```

The production export goes to `ui/out/`. The Tauri installer continues to use the renderer
built from the repository root.

## CI and release lifecycle

The [CI workflow](https://github.com/supermarsx/whoisdigger/actions/workflows/node.js.yml) runs the app checks and native Tauri
packaging across six targets. The matrix and bundle formats below describe what CI is
configured to produce, not what is already downloadable:

| Platform | Architectures                         | Bundles                      |
| -------- | ------------------------------------- | ---------------------------- |
| Windows  | x64 and ARM64                         | Setup EXE, MSI, portable ZIP |
| macOS    | Intel (x64) and Apple Silicon (ARM64) | DMG                          |
| Linux    | x64 and ARM64                         | DEB, AppImage, portable ZIP  |

Treat the workflow as the source of truth for successful jobs and artifacts. Check the
native jobs and smoke results separately from frontend checks and the Pages deployment.

The [automatic release workflow](https://github.com/supermarsx/whoisdigger/actions/workflows/release.yml)
uses versions in the form `1.YY.N` (Git tag `v1.YY.N`): `YY` is the two-digit UTC calendar year and `N` is
the release sequence for that year. The package version is applied at build time, rather
than committed back to the source files. A release must come from a green commit that is still
the tip of `master`. New pushes supersede stale candidates. The workflow stages assets
as a draft, verifies the complete package set, then publishes one stable release for the
eligible commit. CI artifacts and drafts are not published releases.

For release verification, check that GitHub shows a published stable tag and the expected
assets for all six targets. Compare each file's SHA-256 with the release's `SHA256SUMS.txt`
before using it. See [installation and verification](install.md) for user-facing instructions.

## Preview the website

GitHub Pages builds the committed Markdown in `docs/` with Jekyll. For a local preview, use the [GitHub Pages local Jekyll guide](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/testing-your-github-pages-site-locally-with-jekyll).

GitHub Pages publishes the generated site, not the contents of the Tauri app window. Use
relative links between docs pages so they work under the project prefix.

See [Contributing](https://github.com/supermarsx/whoisdigger/blob/master/contributing.md) for reporting and submitting changes.
