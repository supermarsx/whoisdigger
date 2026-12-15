from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest

import release_verify as release


class ReleaseVerificationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "input"
        self.root.mkdir()
        self.dest = self.root.parent / "output"
        self.commit = "a" * 40
        self.meta_dir = self.root / release.CANDIDATE_DIR
        self.meta_dir.mkdir()
        self.meta = self.meta_dir / "release-candidate.json"
        self.meta.write_text(json.dumps({
            "commit": self.commit, "eligible": True, "version": "1.26.1",
        }), encoding="utf-8")
        for target, names in release.BINARIES.items():
            directory = self.root / f"whoisdigger-tauri-{target}"
            directory.mkdir()
            for name in names:
                (directory / name).write_bytes(name.encode())

    def test_exact_native_matrix_and_checksums(self):
        release.assemble(self.root, self.dest, self.commit)
        self.assertEqual(len(tuple(self.dest.iterdir())), 11)
        sums = (self.dest / "SHA256SUMS.txt").read_text(encoding="utf-8")
        self.assertEqual(len(sums.splitlines()), 10)
        self.assertIn("  whoisdigger-windows-arm64.msi\n", sums)

    def test_unexpected_or_empty_artifact_is_rejected(self):
        directory = self.root / "whoisdigger-tauri-x86_64-pc-windows-msvc"
        filename = directory / "whoisdigger-windows-x64.msi"
        filename.write_bytes(b"")
        with self.assertRaises(ValueError):
            release.assemble(self.root, self.dest, self.commit)
        filename.write_bytes(b"fixture")
        (directory / "manifest.txt").write_text("extra", encoding="utf-8")
        with self.assertRaises(ValueError):
            release.assemble(self.root, self.dest, self.commit)

    def test_ineligible_metadata_skips_and_wrong_commit_fails(self):
        with self.assertRaises(ValueError):
            release.candidate(self.root, "b" * 40)
        self.meta.write_text(json.dumps({
            "commit": self.commit, "eligible": False, "version": "0.2.0",
        }), encoding="utf-8")
        self.assertIsNone(release.candidate(self.root, self.commit))

    def test_sequence_uses_current_utc_year_and_never_uses_an_old_version(self):
        now = datetime(2026, 12, 31, tzinfo=timezone.utc)
        release.check_sequence("1.26.3", ["v1.26.2", "v1.25.88", "v0.0.4"], now)
        with self.assertRaises(ValueError):
            release.check_sequence("1.26.2", ["v1.26.2"], now)
        with self.assertRaises(ValueError):
            release.check_sequence("1.25.99", ["v1.25.98"], now)


if __name__ == "__main__":
    unittest.main()
