"""Generador de paquetes portables (inicial y actualización) + manifest.json firmado (Ed25519) para nube externa."""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from updater import _canonical_manifest_bytes, normalize_cloud_download_url


def generate_ed25519_keypair() -> tuple[str, str]:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from cryptography.hazmat.primitives.serialization import Encoding, NoEncryption, PrivateFormat, PublicFormat

    priv = Ed25519PrivateKey.generate()
    priv_b64 = base64.b64encode(priv.private_bytes(Encoding.Raw, PrivateFormat.Raw, NoEncryption())).decode("ascii")
    pub_b64 = base64.b64encode(priv.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)).decode("ascii")
    return priv_b64, pub_b64


def sign_manifest(manifest: dict, private_key_b64: str) -> str:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    priv = Ed25519PrivateKey.from_private_bytes(base64.b64decode(private_key_b64.strip()))
    sig = priv.sign(_canonical_manifest_bytes(manifest))
    return base64.b64encode(sig).decode("ascii")


def _sha256_file(path: Path) -> tuple[str, int]:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest(), path.stat().st_size


def _zip_directory(src_dir: Path, out_zip: Path, excluded_prefixes: tuple[str, ...]) -> tuple[str, int]:
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as zf:
        for file_path in sorted(src_dir.rglob("*")):
            if not file_path.is_file():
                continue
            rel = file_path.relative_to(src_dir).as_posix()
            if any(
                rel == ex or rel.startswith(ex + "/") or ("/" + ex + "/") in ("/" + rel) or rel.endswith("/" + ex)
                for ex in excluded_prefixes
            ):
                continue
            zf.write(file_path, rel)
    return _sha256_file(out_zip)


def build_core_zip(payload_dir: Path, out_zip: Path) -> tuple[str, int]:
    excluded = ("runtime", "instance", ".git", ".venv", "config/site_config.json")
    return _zip_directory(payload_dir, out_zip, excluded)


def build_initial_suite_zip(suite_dir: Path, out_zip: Path) -> tuple[str, int]:
    excluded = ("runtime", "instance", ".git", ".venv", "config/site_config.json", "instance.lock")
    return _zip_directory(suite_dir, out_zip, excluded)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Empaqueta EVA PDF portable (inicial completo y/o actualización ligera) + manifest.json para nube externa."
    )
    parser.add_argument("--generate-keys", action="store_true", help="Genera par Ed25519 (privada/pública base64) y sale.")
    parser.add_argument("--payload-dir", type=Path, help="Directorio compilado EVA-PDF para generar eva-core-win64.zip.")
    parser.add_argument("--suite-dir", type=Path, help="Directorio completo EVA PORTABLE SUITE 2 para paquete inicial completo.")
    parser.add_argument("--output-dir", type=Path, help="Directorio destino de los ZIP y manifest.json.")
    parser.add_argument("--version", help="Versión semántica (ej. 3.3.0).")
    parser.add_argument("--package-url", default="", help="URL HTTPS directa de eva-core-win64.zip en nube externa (Drive/OneDrive/R2/S3/Dropbox/MediaFire).")
    parser.add_argument("--reuse-zip", action="store_true", help="Reutiliza eva-core-win64.zip ya existente en --output-dir sin recomprimirlo.")
    parser.add_argument("--mirror-urls", nargs="*", default=[], help="URLs espejo opcionales en nube externa.")
    parser.add_argument("--repo", default="Drhapso/FOLIO-PDF-ENTERPRISE", help="Repositorio GitHub de respaldo si no se indica --package-url.")
    parser.add_argument("--notes", default="")
    parser.add_argument("--signing-key", default=os.environ.get("EVA_UPDATE_SIGNING_KEY", ""))
    args = parser.parse_args()

    if args.generate_keys:
        priv, pub = generate_ed25519_keypair()
        print(json.dumps({"private_key_b64": priv, "public_key_b64": pub}, indent=2))
        return 0

    if not args.output_dir or not args.version or (not args.payload_dir and not args.suite_dir and not args.reuse_zip):
        parser.error("--output-dir, --version y al menos --payload-dir, --suite-dir o --reuse-zip son obligatorios.")

    ver = args.version.lstrip("v")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    checksum_lines: list[str] = []
    manifest_assets: dict[str, dict] = {}

    if args.payload_dir or args.reuse_zip:
        core_zip = args.output_dir / "eva-core-win64.zip"
        if args.reuse_zip:
            if not core_zip.is_file():
                parser.error(f"No existe {core_zip} para --reuse-zip.")
            core_sha, core_size = _sha256_file(core_zip)
        else:
            core_sha, core_size = build_core_zip(args.payload_dir.resolve(), core_zip)
        resolved_pkg_url = (
            normalize_cloud_download_url(args.package_url)
            if args.package_url.strip()
            else f"https://github.com/{args.repo}/releases/download/v{ver}/eva-core-win64.zip"
        )
        core_entry: dict[str, object] = {
            "name": "eva-core-win64.zip",
            "url": resolved_pkg_url,
            "sha256": core_sha,
            "size": core_size,
        }
        mirrors = [normalize_cloud_download_url(u) for u in args.mirror_urls if str(u).strip()]
        if mirrors:
            core_entry["mirrors"] = mirrors
        manifest_assets["core"] = core_entry
        checksum_lines.append(f"{core_sha}  eva-core-win64.zip")

    if args.suite_dir:
        suite_zip_name = f"eva-portable-suite-v{ver}-win64.zip"
        suite_zip = args.output_dir / suite_zip_name
        suite_sha, suite_size = build_initial_suite_zip(args.suite_dir.resolve(), suite_zip)
        checksum_lines.append(f"{suite_sha}  {suite_zip_name}")

    manifest = {
        "version": ver,
        "channel": "stable",
        "distribution": "external_cloud" if args.package_url.strip() else "github",
        "published_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "notes": args.notes or f"Actualización EVA PDF Enterprise v{ver}",
        "assets": manifest_assets,
    }
    if args.signing_key.strip():
        manifest["signature"] = sign_manifest(manifest, args.signing_key)

    (args.output_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (args.output_dir / "SHA256SUMS.txt").write_text("\n".join(checksum_lines) + "\n", encoding="utf-8")
    print(f"Release artifacts generated for v{ver} in {args.output_dir}: {', '.join(checksum_lines)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
