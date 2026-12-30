"""Verify flat release bundles produced by sha256sum or shasum -a 256."""

import hashlib
import os
import re
from pathlib import Path


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def main():
    directory = os.environ["DIRECTORY"]
    root = Path(directory)
    require(directory and root.is_dir() and not root.is_symlink(), "Invalid directory")
    manifest = root / "SHA256SUMS"
    require(manifest.is_file() and not manifest.is_symlink(), "Invalid SHA256SUMS")

    expected = os.environ["FILES"].splitlines()
    require(expected and len(set(expected)) == len(expected), "Empty or duplicate file list")
    for name in expected:
        require(name != manifest.name and re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.+-]*", name),
                "Expected a plain release filename")

    entries = {}
    for line in manifest.read_text(encoding="ascii").splitlines():
        match = re.fullmatch(r"([0-9a-fA-F]{64}) [ *](.+)", line)
        require(match, "Malformed SHA256SUMS record")
        digest, name = match.groups()
        require(name not in entries, "Duplicate SHA256SUMS entry")
        entries[name] = digest.lower()
    require(entries.keys() == set(expected), "Unexpected or missing SHA256SUMS entries")

    for name, digest in entries.items():
        path = root / name
        require(path.is_file() and not path.is_symlink(), f"Missing or unsafe file: {name}")
        actual = hashlib.sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                actual.update(chunk)
        require(actual.hexdigest() == digest, f"Checksum mismatch: {name}")
    print(f"Verified {len(entries)} release files")


if __name__ == "__main__":
    main()
