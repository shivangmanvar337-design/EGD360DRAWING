#!/usr/bin/env python3
"""
EGD Drafting Studio — WORKS.zip Builder & Integrity Validator
Detects the existing WORKS/worker source folder, collects clean source files
(strictly excluding secrets, keystores, node_modules, caches, and temp files),
creates WORKS.zip without modifying the original folder, and verifies integrity.
"""
import argparse
import hashlib
import json
import os
import sys
import zipfile
from pathlib import Path

EXCLUDED_DIRS = {
    "node_modules",
    ".wrangler",
    ".git",
    ".github",
    "__pycache__",
    ".pytest_cache",
    ".cache",
    "dist",
    "build",
    "tmp",
    ".tmp",
}

EXCLUDED_EXTENSIONS = {
    ".jks",
    ".keystore",
    ".p12",
    ".pem",
    ".key",
    ".log",
    ".tmp",
    ".bak",
    ".swp",
    ".pyc",
    ".apk",
    ".aab",
}

EXCLUDED_EXACT_NAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    ".dev.vars",
    "keystore.properties",
    ".DS_Store",
    "Thumbs.db",
    "google-services-admin.json",
    "service-account.json",
    "firebase-adminsdk.json",
}

FORBIDDEN_NAME_PATTERNS = (
    "service-account",
    "firebase-adminsdk",
    "private-key",
    "secret",
    "password",
)


def is_excluded(rel_path: Path) -> bool:
    for part in rel_path.parts[:-1]:
        if part in EXCLUDED_DIRS:
            return True
    name = rel_path.name
    lower = name.lower()
    if name in EXCLUDED_EXACT_NAMES or lower.startswith(".env."):
        return True
    if rel_path.suffix.lower() in EXCLUDED_EXTENSIONS:
        return True
    # Allow test scripts mentioning auth/secret in filename only if .mjs/.js/.md
    if rel_path.suffix.lower() not in {".js", ".mjs", ".cjs", ".ts", ".md", ".txt", ".toml", ".json", ".gs"}:
        if any(p in lower for p in FORBIDDEN_NAME_PATTERNS):
            return True
    return False


def detect_works_dir(repo_root: Path, explicit_source: str | None) -> Path:
    if explicit_source:
        p = (repo_root / explicit_source).resolve()
        if not p.is_dir():
            raise FileNotFoundError(f"Specified WORKS source folder does not exist: {p}")
        return p
    for candidate in ("WORKS", "works", "worker", "backend"):
        p = repo_root / candidate
        if p.is_dir():
            return p.resolve()
    raise FileNotFoundError(
        f"Could not detect WORKS/worker folder inside {repo_root} (checked WORKS, works, worker, backend)"
    )


def build_and_validate(repo_root: Path, output_zip: Path, explicit_source: str | None) -> dict:
    source_dir = detect_works_dir(repo_root, explicit_source)
    output_zip = output_zip.resolve()
    output_zip.parent.mkdir(parents=True, exist_ok=True)

    included = []
    excluded = []

    for root, dirs, files in os.walk(source_dir):
        dirs[:] = sorted(d for d in dirs if d not in EXCLUDED_DIRS)
        for fname in sorted(files):
            fpath = Path(root) / fname
            if fpath.resolve() == output_zip:
                continue
            rel = fpath.relative_to(source_dir)
            if is_excluded(rel):
                excluded.append(rel.as_posix())
                continue
            included.append((fpath, Path(source_dir.name) / rel))

    if not included:
        raise RuntimeError(f"No valid source files found in {source_dir}")

    with zipfile.ZipFile(output_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for fpath, arcname in included:
            zf.write(fpath, arcname.as_posix())

    # Validate ZIP integrity & forbidden contents
    with zipfile.ZipFile(output_zip, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"ZIP corruption detected in entry: {bad}")
        entries = zf.namelist()
        for entry in entries:
            parts = Path(entry).parts
            if any(p in EXCLUDED_DIRS for p in parts):
                raise RuntimeError(f"Forbidden directory leaked into WORKS.zip: {entry}")
            if Path(entry).suffix.lower() in EXCLUDED_EXTENSIONS:
                raise RuntimeError(f"Forbidden file extension leaked into WORKS.zip: {entry}")
            if Path(entry).name in EXCLUDED_EXACT_NAMES:
                raise RuntimeError(f"Forbidden secret file leaked into WORKS.zip: {entry}")

    sha256 = hashlib.sha256(output_zip.read_bytes()).hexdigest()
    size_bytes = output_zip.stat().st_size

    sha_file = output_zip.with_suffix(output_zip.suffix + ".sha256")
    sha_file.write_text(f"{sha256}  {output_zip.name}\n", encoding="utf-8")

    return {
        "status": "PASS",
        "source_dir": source_dir.name,
        "output_zip": str(output_zip),
        "file_count": len(included),
        "excluded_count": len(excluded),
        "size_bytes": size_bytes,
        "sha256": sha256,
    }


def main():
    parser = argparse.ArgumentParser(description="Build and validate WORKS.zip cleanly.")
    parser.add_argument("--repo-root", default=".", help="Repository root directory")
    parser.add_argument("--source", default=None, help="Optional explicit WORKS source folder relative to repo-root")
    parser.add_argument("--out", default="dist/WORKS.zip", help="Output ZIP file path")
    args = parser.parse_args()

    try:
        result = build_and_validate(Path(args.repo_root).resolve(), Path(args.out), args.source)
        print(json.dumps(result, indent=2))
    except Exception as exc:
        print(f"❌ WORKS.zip build failed: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
