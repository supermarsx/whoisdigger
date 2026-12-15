#!/bin/sh
# Install the verified, canonical Linux x64 package from the latest stable release.
(
  set -eu
  umask 077

  die() {
    printf 'WhoisDigger: %s\n' "$*" >&2
    exit 1
  }

  [ "$(uname -s)" = Linux ] || die 'This helper supports Linux only.'
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) die 'This helper supports Linux x64 and ARM64 only.' ;;
  esac
  for dependency in curl python3 mktemp sha256sum; do
    command -v "$dependency" >/dev/null 2>&1 || die "Missing dependency: $dependency"
  done

  repo=https://github.com/supermarsx/whoisdigger
  metadata_url=https://api.github.com/repos/supermarsx/whoisdigger/releases/latest
  asset=whoisdigger-linux-$arch.AppImage
  tmp=$(mktemp -d)
  staged=
  trap 'rm -rf -- "$tmp"; if [ -n "$staged" ]; then rm -f -- "$staged"; fi' 0
  trap 'exit 1' HUP INT TERM

  download() {
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
      --connect-timeout 20 --max-time 600 --output "$2" "$1"
  }

  download "$metadata_url" "$tmp/release.json" ||
    die "Cannot read the latest stable release. See $repo/releases."
  python3 - "$tmp/release.json" "$asset" >"$tmp/metadata" <<'PY' ||
import json
import re
import sys

with open(sys.argv[1], encoding="utf-8") as release_file:
    release = json.load(release_file)
if release.get("draft") is not False or release.get("prerelease") is not False:
    sys.exit("Expected a published stable release.")
tag = release.get("tag_name", "")
if not isinstance(tag, str) or re.fullmatch(r"v?[0-9]+(?:\.[0-9]+){1,2}", tag) is None:
    sys.exit("Unsupported release tag.")
matches = [asset for asset in release.get("assets", []) if asset.get("name") == sys.argv[2]]
if len(matches) != 1:
    sys.exit("No unique Linux package for this architecture found.")
digest = matches[0].get("digest")
if not isinstance(digest, str) or re.fullmatch(r"sha256:[0-9a-fA-F]{64}", digest) is None:
    sys.exit("No valid SHA-256 digest found in release metadata.")
print(tag, digest[7:].lower())
PY
    die "No verifiable Linux package for $arch is available. See $repo/releases."

  read -r tag expected <"$tmp/metadata"
  download "$repo/releases/download/$tag/$asset" "$tmp/$asset" || die 'Asset download failed.'
  hash=$(sha256sum "$tmp/$asset")
  actual=$(printf '%s\n' "$hash" | cut -d ' ' -f 1)
  [ "$actual" = "$expected" ] || die 'SHA-256 mismatch; nothing installed.'

  bin_dir=${XDG_BIN_HOME:-"$HOME/.local/bin"}
  mkdir -p -- "$bin_dir"
  staged=$(mktemp "$bin_dir/.whoisdigger.XXXXXX")
  cp -- "$tmp/$asset" "$staged"
  chmod 755 "$staged"
  mv -fT -- "$staged" "$bin_dir/whoisdigger"
  staged=
  printf 'Installed WhoisDigger %s to %s/whoisdigger (SHA-256 verified).\n' "$tag" "$bin_dir"
)
