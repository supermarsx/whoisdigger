"""Verify the exact trusted Tauri CI handoff before publishing a release."""

import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
from datetime import datetime, timezone

import portable_zip


BINARIES = {
    "x86_64-pc-windows-msvc": (
        "whoisdigger-windows-x64-setup.exe", "whoisdigger-windows-x64.msi",
        "whoisdigger-windows-x64-portable.zip",
    ),
    "aarch64-pc-windows-msvc": (
        "whoisdigger-windows-arm64-setup.exe", "whoisdigger-windows-arm64.msi",
        "whoisdigger-windows-arm64-portable.zip",
    ),
    "x86_64-unknown-linux-gnu": (
        "whoisdigger-linux-x64.AppImage", "whoisdigger-linux-x64.deb",
        "whoisdigger-linux-x64-portable.zip",
    ),
    "aarch64-unknown-linux-gnu": (
        "whoisdigger-linux-arm64.AppImage", "whoisdigger-linux-arm64.deb",
        "whoisdigger-linux-arm64-portable.zip",
    ),
    "x86_64-apple-darwin": ("whoisdigger-macos-x64.dmg",),
    "aarch64-apple-darwin": ("whoisdigger-macos-arm64.dmg",),
}
CANDIDATE_DIR = "whoisdigger-release-candidate"
VERSION = re.compile(r"1\.([0-9]{2})\.([1-9][0-9]*)")


def unique_keys(items):
    output = {}
    for key, value in items:
        if key in output:
            raise ValueError(f"Duplicate metadata key: {key}")
        output[key] = value
    return output


def candidate(root, commit):
    if re.fullmatch(r"[a-f0-9]{40}", commit) is None:
        raise ValueError("Invalid source commit.")
    directory = root / CANDIDATE_DIR
    path = directory / "release-candidate.json"
    if (
        directory.is_symlink() or path.is_symlink() or not path.is_file()
        or {entry.name for entry in directory.iterdir()} != {path.name}
        or path.stat().st_size > 8192
    ):
        raise ValueError("Unexpected release candidate artifact contents.")
    data = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
    if (
        not isinstance(data, dict)
        or set(data) != {"commit", "eligible", "version"}
        or data["commit"] != commit
        or type(data["eligible"]) is not bool
        or not isinstance(data["version"], str)
    ):
        raise ValueError("Invalid release candidate metadata.")
    if not data["eligible"]:
        return None
    version = data["version"]
    if VERSION.fullmatch(version) is None:
        raise ValueError("Eligible releases require a 1.YY.N version.")
    return version


def check_sequence(version, prior_tags, now=None):
    year = (now or datetime.now(timezone.utc)).strftime("%y")
    planned = VERSION.fullmatch(version)
    if planned is None or planned[1] != year:
        raise ValueError("Candidate is not for the current UTC release year.")
    previous = [
        int(match[2]) for tag in prior_tags
        if (match := VERSION.fullmatch(tag.strip().removeprefix("v"))) and match[1] == year
    ]
    if int(planned[2]) != max(previous, default=0) + 1:
        raise ValueError("Candidate is not the next version in this UTC year.")


def assemble(root, output, commit):
    version = candidate(root, commit)
    if version is None:
        raise ValueError("No eligible release candidate.")
    expected = {f"whoisdigger-tauri-{target}": names for target, names in BINARIES.items()}
    if {entry.name for entry in root.iterdir()} != set(expected) | {CANDIDATE_DIR}:
        raise ValueError("Wrong set of native artifact folders.")
    sources = {}
    for name, names in expected.items():
        directory = root / name
        if (
            directory.is_symlink() or not directory.is_dir()
            or {entry.name for entry in directory.iterdir()} != set(names)
        ):
            raise ValueError(f"Wrong set of packages for {name}.")
        for filename in names:
            item = directory / filename
            if item.is_symlink() or not item.is_file() or item.stat().st_size == 0:
                raise ValueError(f"Missing, empty or non-regular package: {item}")
            if filename.endswith("-portable.zip"):
                portable_zip.verify(item, filename.removeprefix("whoisdigger-").removesuffix("-portable.zip"))
            sources[filename] = item
    output.mkdir()
    with (output / "SHA256SUMS.txt").open("w", encoding="utf-8", newline="\n") as sums:
        for filename, item in sorted(sources.items()):
            final = output / filename
            shutil.copyfile(item, final)
            with final.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            sums.write(f"{digest}  {filename}\n")


if __name__ == "__main__":
    command, value = sys.argv[1:]
    if command == "candidate":
        print(candidate(Path("release-input"), value) or "")
    elif command == "assemble":
        assemble(Path("release-input"), Path("release-output"), value)
    elif command == "sequence":
        check_sequence(value, sys.stdin)
    else:
        raise SystemExit("Unrecognized verification operation.")
