"""Build and check a local source candidate from a reviewed file list."""

import gzip
import hashlib
import io
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[2]
NAME = "engineering-standards-v1.0.0"
MANIFEST = ROOT / "contracts/source-files.txt"


def package():
    paths = MANIFEST.read_text().splitlines()
    if not paths or paths != sorted(set(paths)):
        raise ValueError("Expected a sorted, unique source manifest")
    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w") as archive:
            for name in paths:
                path = ROOT / name
                if (Path(name).is_absolute() or '..' in Path(name).parts or
                        path.resolve() != path or not path.is_file() or
                        any(part in {'.git', 'node_modules', '.env'} for part in path.parts)):
                    raise ValueError(f"Invalid source path {name}")
                content = path.read_bytes()
                entry = tarfile.TarInfo(f"{NAME}/{name}")
                entry.size = len(content)
                entry.mode = 0o755 if os.access(path, os.X_OK) else 0o644
                archive.addfile(entry, io.BytesIO(content))
    return output.getvalue()


def main():
    if len(sys.argv) != 2:
        sys.exit("Pass a new output directory outside the repository")
    destination = Path(sys.argv[1]).resolve()
    if destination == ROOT or ROOT in destination.parents or destination.exists():
        sys.exit("Choose a new directory outside the repository")
    source = package()
    with tempfile.TemporaryDirectory() as work:
        with tarfile.open(fileobj=io.BytesIO(source), mode="r:gz") as archive:
            # Entries originate only from the regular files checked above.
            archive.extractall(work, **({'filter': 'data'} if hasattr(tarfile, 'data_filter') else {}))
        root = Path(work) / NAME
        subprocess.run(["npm", "ci", "--prefix", ".github", "--ignore-scripts", "--offline",
                        "--no-audit", "--no-fund"], cwd=root, check=True)
        for args in (["test"], ["run", "check"]):
            subprocess.run(["npm", *args, "--prefix", ".github"], cwd=root, check=True)
    if source != package():
        sys.exit("Source changed during rehearsal")
    destination.mkdir(parents=True)
    filename = NAME + ".tar.gz"
    (destination / filename).write_bytes(source)
    (destination / "SHA256SUMS").write_text(hashlib.sha256(source).hexdigest() + "  " + filename + "\n")
    subprocess.run(["python3", "-I", str(ROOT / "actions/verify-checksums/verify.py")],
                   env={**os.environ, "DIRECTORY": str(destination), "FILES": filename}, check=True)
    print(destination / filename)


if __name__ == "__main__":
    main()
