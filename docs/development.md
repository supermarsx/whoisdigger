---
layout: default
title: 'Build and development'
nav_order: 6
---

# Build and development

## Prerequisites

Install Node.js 20 or newer, npm, Rust, Git, and the
[Tauri 2 system prerequisites](https://v2.tauri.app/start/prerequisites/). These include the
platform webview and native compiler tooling. Build on the target operating system when possible.

```sh
git clone https://github.com/supermarsx/whoisdigger.git
cd whoisdigger
npm ci
npm start
```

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

## Preview the website

GitHub Pages builds the committed Markdown in `docs/` with Jekyll. For a local preview, use the [GitHub Pages local Jekyll guide](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/testing-your-github-pages-site-locally-with-jekyll).

GitHub Pages publishes the generated site, not the contents of the Tauri app window. Use
relative links between docs pages so they work under the project prefix.

See [Contributing](https://github.com/supermarsx/whoisdigger/blob/master/contributing.md) for reporting and submitting changes.
