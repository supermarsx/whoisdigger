"""Package and validate installer-free WhoisDigger ZIPs."""

import argparse
import hashlib
from pathlib import Path
import shutil
import stat
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo


WINDOWS_FILES = {"whoisdigger.exe", "license.md", "locales/en.json", "locales/es.json"}
TARGETS = {
    "x86_64-pc-windows-msvc": "windows-x64",
    "aarch64-pc-windows-msvc": "windows-arm64",
    "x86_64-unknown-linux-gnu": "linux-x64",
    "aarch64-unknown-linux-gnu": "linux-arm64",
}


def verify(archive, platform):
    linux = platform.startswith("linux-")
    executable = f"whoisdigger-{platform}.AppImage" if linux else "whoisdigger.exe"
    expected = {executable, "license.md"} if linux else WINDOWS_FILES
    with ZipFile(archive) as bundle:
        entries = bundle.infolist()
        if len(entries) != len(expected) or {e.filename for e in entries} != expected:
            raise ValueError(f"Unexpected portable ZIP files in {archive.name}")
        for entry in entries:
            mode = entry.external_attr >> 16
            if not entry.file_size or not stat.S_ISREG(mode):
                raise ValueError(f"Invalid portable ZIP member: {entry.filename}")
            if linux and entry.filename == executable and not mode & stat.S_IXUSR:
                raise ValueError("AppImage is not executable in the portable ZIP")
        if linux:
            with bundle.open(executable) as stream:
                digest = hashlib.file_digest(stream, "sha256").digest()
            with (archive.parent / executable).open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").digest() != digest:
                    raise ValueError("Portable AppImage differs from the standalone AppImage")
        bad = bundle.testzip()
        if bad:
            raise ValueError(f"Corrupt portable ZIP member: {bad}")


def build(target, staged, native_exe=None):
    platform = TARGETS[target]
    linux = platform.startswith("linux-")
    archive = staged / f"whoisdigger-{platform}-portable.zip"
    executable = f"whoisdigger-{platform}.AppImage" if linux else "whoisdigger.exe"
    files = {"license.md": Path("license.md")}
    if linux:
        files[executable] = staged / executable
    else:
        if native_exe is None:
            raise ValueError("Windows packaging needs the native GUI executable")
        files[executable] = native_exe
        for name in sorted(WINDOWS_FILES - set(files)):
            files[name] = Path("dist/app") / name

    with ZipFile(archive, "x") as bundle:
        for name, source in files.items():
            if source.is_symlink() or not source.is_file() or source.stat().st_size == 0:
                raise ValueError(f"Missing, empty or non-regular portable input: {source}")
            entry = ZipInfo(name)
            entry.create_system = 3  # Store Unix mode bits on every producer OS.
            entry.external_attr = (stat.S_IFREG | (0o755 if name == executable else 0o644)) << 16
            entry.compress_type = ZIP_STORED if linux and name == executable else ZIP_DEFLATED
            with source.open("rb") as src, bundle.open(entry, "w") as dst:
                shutil.copyfileobj(src, dst, length=1024 * 1024)

    verify(archive, platform)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=TARGETS)
    parser.add_argument("staged", type=Path)
    parser.add_argument("--windows-exe", type=Path)
    args = parser.parse_args()
    build(args.target, args.staged, args.windows_exe)
