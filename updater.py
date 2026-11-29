"""Auto-actualizador seguro desde nube externa o GitHub Releases para EVA PDF Enterprise."""

from __future__ import annotations

import base64
import hashlib
import ipaddress
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import parse_qs, urlencode, urlsplit, urlunsplit

GITHUB_UPDATE_HOSTS = frozenset({
    "github.com",
    "api.github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
})
ALLOWED_UPDATE_HOSTS = GITHUB_UPDATE_HOSTS
CLOUD_PROVIDER_SUFFIXES = (
    ".googleusercontent.com",
    "drive.google.com",
    "drive.usercontent.google.com",
    "www.dropbox.com",
    "dl.dropboxusercontent.com",
    "mediafire.com",
    ".mediafire.com",
    ".sharepoint.com",
    ".1drv.com",
    "1drv.ms",
    "onedrive.live.com",
    ".r2.dev",
    ".r2.cloudflarestorage.com",
    ".amazonaws.com",
    "storage.googleapis.com",
    ".backblazeb2.com",
)
DEFAULT_GITHUB_REPO = "Drhapso/FOLIO-PDF-ENTERPRISE"
MAX_MANIFEST_BYTES = 1 * 1024 * 1024
MAX_PACKAGE_BYTES = 1536 * 1024 * 1024
_SEMVER_RE = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$")


class UpdateError(RuntimeError):
    """Error controlado durante consulta, verificación o aplicación de actualizaciones."""


def parse_semver(raw: str) -> tuple[int, int, int]:
    """Convierte una versión semántica 'v3.2.0' o '3.2.0' a tupla comparable."""
    m = _SEMVER_RE.fullmatch(str(raw or "").strip())
    if not m:
        raise UpdateError(f"Versión semántica no válida: {raw!r}")
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)))


def _site_config_update_overrides(root: Path) -> dict[str, Any]:
    cfg_path = root / "config" / "site_config.json"
    if not cfg_path.is_file():
        return {}
    try:
        raw = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(raw, dict):
        return {}
    section = raw.get("update")
    return section if isinstance(section, dict) else {}


def load_local_version(root: Path) -> dict[str, Any]:
    """Lee version.json local y combina overrides persistentes de config/site_config.json."""
    path = root / "version.json"
    defaults: dict[str, Any] = {
        "app_version": "3.2.0",
        "channel": "stable",
        "update_source": "external_cloud",
        "manifest_url": "",
        "portable_package_url": "",
        "allowed_hosts": [],
        "github_repo": DEFAULT_GITHUB_REPO,
        "manifest_asset": "manifest.json",
        "public_key_b64": "",
    }
    merged = dict(defaults)
    if path.is_file():
        try:
            loaded = json.loads(path.read_text(encoding="utf-8-sig"))
        except (OSError, json.JSONDecodeError) as exc:
            raise UpdateError("No se pudo leer version.json local.") from exc
        if isinstance(loaded, dict):
            merged.update(loaded)

    overrides = _site_config_update_overrides(root)
    for key in ("update_source", "manifest_url", "portable_package_url", "allowed_hosts", "public_key_b64", "channel"):
        val = overrides.get(key)
        if isinstance(val, str) and val.strip():
            merged[key] = val.strip()
        elif key == "allowed_hosts" and isinstance(val, list) and val:
            merged[key] = [str(h).strip().lower() for h in val if str(h).strip()]
    return merged


def _is_private_or_local_ip_host(host: str) -> bool:
    clean = (host or "").strip().lower().rstrip(".")
    if not clean or clean in {"localhost", "localhost.localdomain"} or clean.endswith((".local", ".internal")):
        return True
    try:
        ip = ipaddress.ip_address(clean)
    except ValueError:
        return False
    return bool(ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified)


def normalize_cloud_download_url(url: str) -> str:
    """Convierte enlaces compartidos de Google Drive o Dropbox en enlaces de descarga directa."""
    raw = str(url or "").strip()
    if not raw:
        return ""
    parsed = urlsplit(raw)
    host = (parsed.hostname or "").lower()

    if host == "drive.google.com":
        m = re.match(r"^/file/d/([^/]+)", parsed.path or "")
        file_id = m.group(1) if m else (parse_qs(parsed.query).get("id") or [""])[0]
        if file_id and (m or parsed.path in ("/open", "/uc")):
            return f"https://drive.google.com/uc?export=download&confirm=t&id={file_id}"

    if host == "www.dropbox.com":
        qs = parse_qs(parsed.query, keep_blank_values=True)
        qs["dl"] = ["1"]
        return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(qs, doseq=True), ""))

    return raw


def _host_matches_cloud_suffix(host: str) -> bool:
    return any(
        (host == s or host.endswith(s)) if s.startswith(".") else host == s
        for s in CLOUD_PROVIDER_SUFFIXES
    )


def validate_github_url(url: str) -> str:
    """Exige HTTPS exclusivamente hacia dominios oficiales de GitHub."""
    parsed = urlsplit(str(url or "").strip())
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or host not in GITHUB_UPDATE_HOSTS:
        raise UpdateError(f"Origen de actualización no autorizado: {url!r}")
    return url


def validate_update_url(
    url: str,
    *,
    extra_hosts: Iterable[str] = (),
    allow_public_https: bool = False,
) -> str:
    """Valida que la URL de actualización sea HTTPS pública y esté en el origen permitido."""
    clean = str(url or "").strip()
    parsed = urlsplit(clean)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not host or _is_private_or_local_ip_host(host):
        raise UpdateError(f"Origen de actualización no autorizado: {url!r}")

    normalized_extra = {str(h or "").strip().lower().lstrip(".") for h in extra_hosts if str(h or "").strip()}
    if allow_public_https:
        return clean
    matches_extra = any(host == ex or host.endswith("." + ex) for ex in normalized_extra)
    if host in GITHUB_UPDATE_HOSTS or matches_extra or _host_matches_cloud_suffix(host):
        return clean
    raise UpdateError(f"Origen de actualización no autorizado: {url!r}")


def _canonical_manifest_bytes(manifest: dict[str, Any]) -> bytes:
    clean = {k: v for k, v in manifest.items() if k != "signature"}
    return json.dumps(clean, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def verify_manifest_signature(manifest: dict[str, Any], public_key_b64: str) -> bool:
    """Verifica firma Ed25519 del manifiesto cuando hay clave pública configurada."""
    pub_raw = (public_key_b64 or "").strip()
    if not pub_raw:
        return False
    sig_b64 = str(manifest.get("signature") or "").strip()
    if not sig_b64:
        raise UpdateError("El manifiesto remoto no incluye firma Ed25519 requerida.")
    try:
        from cryptography.exceptions import InvalidSignature
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

        pub_bytes = base64.b64decode(pub_raw)
        sig_bytes = base64.b64decode(sig_b64)
        pub = Ed25519PublicKey.from_public_bytes(pub_bytes)
        pub.verify(sig_bytes, _canonical_manifest_bytes(manifest))
        return True
    except InvalidSignature as exc:
        raise UpdateError("Firma Ed25519 del manifiesto inválida: actualización rechazada.") from exc
    except Exception as exc:
        raise UpdateError(f"No se pudo verificar la firma del manifiesto: {exc}") from exc


def _allowed_hosts_for_local(local_info: dict[str, Any]) -> set[str]:
    hosts: set[str] = set()
    m_url = str(local_info.get("manifest_url") or "").strip()
    if m_url:
        h = (urlsplit(m_url).hostname or "").lower()
        if h:
            hosts.add(h)
    for item in local_info.get("allowed_hosts") or []:
        h = str(item or "").strip().lower()
        if h:
            hosts.add(h)
    return hosts


def _http_get_bytes(
    url: str,
    *,
    max_bytes: int,
    timeout: int = 12,
    extra_hosts: Iterable[str] = (),
    allow_public_https: bool = False,
) -> bytes:
    target = normalize_cloud_download_url(url)
    validate_update_url(target, extra_hosts=extra_hosts, allow_public_https=allow_public_https)
    req = urllib.request.Request(
        target,
        headers={"User-Agent": "EVA-PDF-Updater/1.1", "Accept": "application/json,application/octet-stream"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        final_url = resp.geturl()
        if final_url:
            validate_update_url(final_url, extra_hosts=extra_hosts, allow_public_https=allow_public_https)
        chunks: list[bytes] = []
        total = 0
        while True:
            chunk = resp.read(256 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise UpdateError("El artefacto descargado supera el tamaño máximo permitido.")
            chunks.append(chunk)
    return b"".join(chunks)


def _fetch_manifest_from_github(local_info: dict[str, Any], *, timeout: int = 12) -> dict[str, Any]:
    repo = str(local_info.get("github_repo") or DEFAULT_GITHUB_REPO).strip()
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise UpdateError("Repositorio GitHub inválido en version.json.")
    asset = str(local_info.get("manifest_asset") or "manifest.json").strip()
    direct_url = f"https://github.com/{repo}/releases/latest/download/{asset}"
    try:
        raw = _http_get_bytes(direct_url, max_bytes=MAX_MANIFEST_BYTES, timeout=timeout)
        return json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            api_url = f"https://api.github.com/repos/{repo}/releases/latest"
            try:
                api_raw = _http_get_bytes(api_url, max_bytes=MAX_MANIFEST_BYTES, timeout=timeout)
                rel = json.loads(api_raw.decode("utf-8"))
                tag = str(rel.get("tag_name") or "").lstrip("v")
                assets_map = {}
                for item in rel.get("assets") or []:
                    name = str(item.get("name") or "")
                    if name == "eva-core-win64.zip":
                        assets_map["core"] = {
                            "url": item.get("browser_download_url", ""),
                            "size": int(item.get("size") or 0),
                            "sha256": "",
                        }
                if not tag:
                    raise UpdateError("No hay lanzamientos publicados aún en GitHub Releases.")
                return {
                    "version": tag,
                    "channel": str(local_info.get("channel", "stable")),
                    "notes": str(rel.get("body") or rel.get("name") or ""),
                    "published_at": str(rel.get("published_at") or ""),
                    "assets": assets_map,
                }
            except urllib.error.HTTPError as api_exc:
                if api_exc.code == 404:
                    raise UpdateError("Aún no existen lanzamientos publicados para este origen.") from None
                raise UpdateError(f"Error consultando GitHub Releases ({api_exc.code}).") from None
        raise UpdateError(f"No se pudo descargar el manifiesto ({exc.code}).") from None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise UpdateError(f"Sin conexión o respuesta inválida de GitHub: {exc}") from exc


def _fetch_manifest(local_info: dict[str, Any], *, timeout: int = 12) -> tuple[dict[str, Any], str]:
    manifest_url = str(local_info.get("manifest_url") or "").strip()
    extra_hosts = _allowed_hosts_for_local(local_info)
    if manifest_url:
        try:
            raw = _http_get_bytes(
                manifest_url,
                max_bytes=MAX_MANIFEST_BYTES,
                timeout=timeout,
                extra_hosts=extra_hosts,
                allow_public_https=True,
            )
            return json.loads(raw.decode("utf-8-sig")), "external_cloud"
        except UpdateError:
            raise
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError) as exc:
            raise UpdateError(f"No se pudo consultar el manifiesto en la nube externa: {exc}") from exc

    if str(local_info.get("update_source") or "").strip() == "external_cloud_only":
        raise UpdateError("Configura la URL HTTPS de manifest.json en tu nube externa para buscar actualizaciones.")

    return _fetch_manifest_from_github(local_info, timeout=timeout), "github"


def save_update_config(
    root: Path,
    *,
    manifest_url: str = "",
    portable_package_url: str | None = None,
    allowed_hosts: Iterable[str] | None = None,
    update_source: str | None = None,
) -> dict[str, Any]:
    """Guarda la URL de manifest.json de nube externa en version.json y config/site_config.json."""
    clean_url = normalize_cloud_download_url(manifest_url)
    if clean_url:
        validate_update_url(clean_url, allow_public_https=True)

    clean_pkg_url: str | None = None
    if portable_package_url is not None:
        clean_pkg_url = normalize_cloud_download_url(portable_package_url)
        if clean_pkg_url:
            validate_update_url(clean_pkg_url, allow_public_https=True)

    cur = load_local_version(root)
    if clean_url:
        cur["manifest_url"] = clean_url
        cur["update_source"] = update_source or "external_cloud"
    else:
        cur["manifest_url"] = ""
        cur["update_source"] = update_source or "github"

    if clean_pkg_url is not None:
        cur["portable_package_url"] = clean_pkg_url

    if allowed_hosts is not None:
        cur["allowed_hosts"] = sorted({str(h).strip().lower() for h in allowed_hosts if str(h).strip()})

    v_path = root / "version.json"
    v_path.write_text(json.dumps(cur, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    cfg_path = root / "config" / "site_config.json"
    cfg_data: dict[str, Any] = {}
    if cfg_path.is_file():
        try:
            loaded = json.loads(cfg_path.read_text(encoding="utf-8-sig"))
            if isinstance(loaded, dict):
                cfg_data = loaded
        except (OSError, json.JSONDecodeError):
            cfg_data = {}
    cfg_path.parent.mkdir(parents=True, exist_ok=True)
    cfg_data["update"] = {
        "update_source": cur["update_source"],
        "manifest_url": cur["manifest_url"],
        "portable_package_url": cur.get("portable_package_url", ""),
        "allowed_hosts": cur.get("allowed_hosts", []),
    }
    cfg_path.write_text(json.dumps(cfg_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return update_status(root)


def sibling_portable_app_dir(root: Path) -> Path | None:
    """Devuelve la carpeta EVA-PDF de la suite portable hermana si existe en este equipo."""
    cand = root.resolve().parent / "EVA PORTABLE SUITE 2" / "EVA-PDF"
    return cand if cand.is_dir() else None


def get_global_portable_config(root: Path) -> dict[str, Any]:
    """Obtiene la configuración global del enlace de descarga portable y estado de sincronización."""
    local_info = load_local_version(root)
    portable_dir = sibling_portable_app_dir(root)
    portable_info: dict[str, Any] = {}
    if portable_dir and (portable_dir / "version.json").is_file():
        try:
            portable_info = json.loads((portable_dir / "version.json").read_text(encoding="utf-8-sig"))
        except (OSError, json.JSONDecodeError):
            portable_info = {}
    return {
        "app_version": local_info.get("app_version", "3.2.0"),
        "channel": local_info.get("channel", "stable"),
        "update_source": "external_cloud" if local_info.get("manifest_url") else "github",
        "manifest_url": str(local_info.get("manifest_url") or ""),
        "portable_package_url": str(local_info.get("portable_package_url") or ""),
        "allowed_hosts": list(local_info.get("allowed_hosts") or []),
        "portable_dir_exists": bool(portable_dir),
        "portable_dir_path": str(portable_dir) if portable_dir else "",
        "portable_manifest_url": str(portable_info.get("manifest_url") or ""),
        "portable_package_url_synced": str(portable_info.get("portable_package_url") or ""),
    }


def save_global_portable_config(
    root: Path,
    *,
    manifest_url: str = "",
    package_url: str = "",
    allowed_hosts: Iterable[str] | None = None,
    sync_portable: bool = True,
    manifest_version: str = "",
    package_sha256: str = "",
    package_notes: str = "",
) -> dict[str, Any]:
    """Configura a nivel global el enlace portable y opcionalmente lo propaga a la suite hermana."""
    save_update_config(
        root,
        manifest_url=manifest_url,
        portable_package_url=package_url,
        allowed_hosts=allowed_hosts,
    )
    local_info = load_local_version(root)
    portable_synced = False
    portable_dir = sibling_portable_app_dir(root)
    if sync_portable and portable_dir:
        p_ver_path = portable_dir / "version.json"
        p_data = dict(local_info)
        if p_ver_path.is_file():
            try:
                loaded = json.loads(p_ver_path.read_text(encoding="utf-8-sig"))
                if isinstance(loaded, dict):
                    p_data = loaded
            except (OSError, json.JSONDecodeError):
                pass
        p_data["update_source"] = local_info.get("update_source", "github")
        p_data["manifest_url"] = local_info.get("manifest_url", "")
        p_data["portable_package_url"] = local_info.get("portable_package_url", "")
        p_data["allowed_hosts"] = list(local_info.get("allowed_hosts") or [])
        p_ver_path.write_text(json.dumps(p_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        portable_synced = True

    generated_manifest: dict[str, Any] | None = None
    clean_pkg = str(local_info.get("portable_package_url") or "").strip()
    if clean_pkg and manifest_version.strip():
        ver = manifest_version.strip().lstrip("v")
        parse_semver(ver)
        clean_sha = str(package_sha256 or "").strip().lower()
        if clean_sha and not re.fullmatch(r"[0-9a-f]{64}", clean_sha):
            raise UpdateError("El SHA-256 opcional del paquete debe tener exactamente 64 caracteres hexadecimales.")
        from datetime import datetime, timezone

        generated_manifest = {
            "version": ver,
            "channel": local_info.get("channel", "stable"),
            "distribution": "external_cloud",
            "published_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "notes": (package_notes or "").strip() or f"Actualización global EVA PDF Portable v{ver}",
            "assets": {
                "core": {
                    "name": "eva-core-win64.zip",
                    "url": clean_pkg,
                    "sha256": clean_sha,
                    "size": 0,
                }
            },
        }
        out_dir = root / "release-artifacts"
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "manifest.json").write_text(
            json.dumps(generated_manifest, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )

    res = get_global_portable_config(root)
    res["portable_synced"] = portable_synced
    if generated_manifest is not None:
        res["generated_manifest"] = generated_manifest
    return res


def staging_dir(root: Path) -> Path:
    return root / "runtime" / "update-staging"


def staged_metadata(root: Path) -> dict[str, Any] | None:
    meta_path = staging_dir(root) / "staged.json"
    if not meta_path.is_file():
        return None
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and Path(data.get("package_path", "")).is_file():
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return None


def update_status(root: Path) -> dict[str, Any]:
    """Devuelve estado local sin realizar peticiones de red externas."""
    local_info = load_local_version(root)
    staged = staged_metadata(root)
    is_portable = bool(getattr(sys, "frozen", False)) or (root.parent / "libreoffice-mini").is_dir()
    manifest_url = str(local_info.get("manifest_url") or "").strip()
    source_kind = "external_cloud" if manifest_url else "github"
    source_host = (urlsplit(manifest_url).hostname or "") if manifest_url else "github.com"
    return {
        "current_version": local_info["app_version"],
        "channel": local_info.get("channel", "stable"),
        "update_source": source_kind,
        "manifest_url": manifest_url,
        "source_host": source_host,
        "github_repo": local_info.get("github_repo", DEFAULT_GITHUB_REPO),
        "signature_enforced": bool((local_info.get("public_key_b64") or "").strip()),
        "portable_mode": is_portable,
        "can_self_apply": bool(getattr(sys, "frozen", False)),
        "staged": staged,
    }


def check_for_updates(root: Path, *, timeout: int = 12, manifest_override: dict[str, Any] | None = None) -> dict[str, Any]:
    """Consulta el manifiesto en nube externa (o GitHub Releases), valida firma y compara versión."""
    local_info = load_local_version(root)
    cur_ver = parse_semver(local_info["app_version"])
    if manifest_override is not None:
        manifest = manifest_override
        resolved_source = "external_cloud" if local_info.get("manifest_url") else "github"
    else:
        manifest, resolved_source = _fetch_manifest(local_info, timeout=timeout)

    if not isinstance(manifest, dict) or not manifest.get("version"):
        raise UpdateError("El manifiesto remoto no contiene campo 'version'.")

    sig_verified = verify_manifest_signature(manifest, str(local_info.get("public_key_b64") or ""))
    remote_ver_str = str(manifest["version"]).lstrip("v")
    remote_ver = parse_semver(remote_ver_str)

    extra_hosts = _allowed_hosts_for_local(local_info)
    core_asset = (manifest.get("assets") or {}).get("core") or {}
    raw_asset_url = str(core_asset.get("url") or "")
    normalized_asset_url = normalize_cloud_download_url(raw_asset_url)
    if normalized_asset_url:
        validate_update_url(
            normalized_asset_url,
            extra_hosts=extra_hosts,
            allow_public_https=bool(sig_verified or local_info.get("manifest_url")),
        )

    return {
        "current_version": local_info["app_version"],
        "latest_version": remote_ver_str,
        "update_available": remote_ver > cur_ver,
        "update_source": resolved_source,
        "manifest_url": str(local_info.get("manifest_url") or ""),
        "channel": manifest.get("channel", local_info.get("channel", "stable")),
        "published_at": manifest.get("published_at", ""),
        "notes": str(manifest.get("notes") or "")[:4000],
        "signature_verified": sig_verified,
        "signature_enforced": bool((local_info.get("public_key_b64") or "").strip()),
        "asset_url": normalized_asset_url,
        "asset_sha256": str(core_asset.get("sha256") or "").lower(),
        "asset_size": int(core_asset.get("size") or 0),
        "manifest": manifest,
        "staged": staged_metadata(root),
    }


def _safe_extract_member_check(archive: zipfile.ZipFile) -> None:
    """Verifica integridad ZIP y bloquea cualquier ruta relativa peligrosa (Zip-Slip)."""
    bad = archive.testzip()
    if bad is not None:
        raise UpdateError(f"Archivo corrupto dentro del paquete ZIP: {bad}")
    for info in archive.infolist():
        rel = Path(info.filename)
        if rel.is_absolute() or ".." in rel.parts:
            raise UpdateError(f"Ruta insegura dentro del paquete de actualización: {info.filename}")


def _extract_mediafire_direct_link(html_text: str) -> str:
    m = re.search(
        r'<a[^>]*id="downloadButton"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*id="downloadButton"',
        html_text or "",
        re.IGNORECASE,
    )
    if not m:
        return ""
    candidate = next((g for g in m.groups() if g), "").strip()
    if not candidate:
        return ""
    host = (urlsplit(candidate).hostname or "").lower()
    if urlsplit(candidate).scheme == "https" and (host == "mediafire.com" or host.endswith(".mediafire.com")):
        return candidate
    return ""


def _stream_package_download(
    url: str,
    tmp_path: Path,
    *,
    timeout: int,
    extra_hosts: Iterable[str],
    allow_public: bool,
    allow_mediafire_html: bool = True,
) -> tuple[str, int]:
    req = urllib.request.Request(url, headers={"User-Agent": "EVA-PDF-Updater/1.1"})
    digest = hashlib.sha256()
    total = 0
    is_mediafire_host = (urlsplit(url).hostname or "").lower() in ("mediafire.com", "www.mediafire.com")
    html_buf: list[bytes] = []
    html_len = 0
    resolved_direct_url = ""

    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if resp.geturl():
            validate_update_url(resp.geturl(), extra_hosts=extra_hosts, allow_public_https=allow_public)
        with tmp_path.open("wb") as handle:
            while True:
                chunk = resp.read(1024 * 1024)
                if not chunk:
                    break
                if total == 0:
                    head_probe = chunk[:64].lstrip().lower()
                    if head_probe.startswith((b"<!doctype html", b"<html")):
                        if allow_mediafire_html and is_mediafire_host:
                            html_buf.append(chunk)
                            html_len += len(chunk)
                            while html_len < MAX_MANIFEST_BYTES:
                                more = resp.read(256 * 1024)
                                if not more:
                                    break
                                html_buf.append(more)
                                html_len += len(more)
                            resolved_direct_url = _extract_mediafire_direct_link(
                                b"".join(html_buf).decode("utf-8", "ignore")
                            )
                            break
                        raise UpdateError(
                            "La nube externa devolvió HTML en lugar del paquete ZIP "
                            "(verifica que el enlace sea público y de descarga directa)."
                        )
                total += len(chunk)
                if total > MAX_PACKAGE_BYTES:
                    raise UpdateError("El paquete supera el límite máximo permitido (1.5 GB).")
                digest.update(chunk)
                handle.write(chunk)

    if resolved_direct_url:
        tmp_path.unlink(missing_ok=True)
        validate_update_url(resolved_direct_url, extra_hosts=extra_hosts, allow_public_https=allow_public)
        return _stream_package_download(
            resolved_direct_url,
            tmp_path,
            timeout=timeout,
            extra_hosts=extra_hosts,
            allow_public=allow_public,
            allow_mediafire_html=False,
        )
    if html_buf:
        raise UpdateError(
            "La página de MediaFire no entregó un enlace de descarga directa del archivo ZIP."
        )
    return digest.hexdigest().lower(), total


def stage_update(root: Path, check_result: dict[str, Any] | None = None, *, timeout: int = 120) -> dict[str, Any]:
    """Descarga y verifica en runtime/update-staging el paquete ZIP desde la nube externa o GitHub."""
    local_info = load_local_version(root)
    info = check_result or check_for_updates(root)
    if not info.get("update_available"):
        raise UpdateError("Ya cuentas con la versión más reciente.")
    url = normalize_cloud_download_url(str(info.get("asset_url") or ""))
    expected_sha = str(info.get("asset_sha256") or "").lower().strip()
    if not url:
        raise UpdateError("El lanzamiento remoto no incluye paquete descargable 'eva-core-win64.zip'.")
    if not expected_sha or not re.fullmatch(r"[0-9a-f]{64}", expected_sha):
        raise UpdateError("El manifiesto no declara un SHA-256 válido para el paquete.")

    extra_hosts = _allowed_hosts_for_local(local_info)
    allow_public = bool(info.get("signature_verified") or local_info.get("manifest_url"))
    validate_update_url(url, extra_hosts=extra_hosts, allow_public_https=allow_public)

    stage_root = staging_dir(root)
    stage_root.mkdir(parents=True, exist_ok=True)
    pkg_path = stage_root / f"eva-core-{info['latest_version']}.zip"
    tmp_path = stage_root / f"eva-core-{info['latest_version']}.part"

    try:
        actual_sha, total = _stream_package_download(
            url,
            tmp_path,
            timeout=timeout,
            extra_hosts=extra_hosts,
            allow_public=allow_public,
        )
    except UpdateError:
        tmp_path.unlink(missing_ok=True)
        raise
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError) as exc:
        tmp_path.unlink(missing_ok=True)
        raise UpdateError(f"Fallo descargando la actualización: {exc}") from exc
    if actual_sha != expected_sha:
        tmp_path.unlink(missing_ok=True)
        raise UpdateError("La verificación SHA-256 falló: el paquete descargado no coincide con el manifiesto.")

    try:
        with zipfile.ZipFile(tmp_path, "r") as zf:
            _safe_extract_member_check(zf)
    except zipfile.BadZipFile as exc:
        tmp_path.unlink(missing_ok=True)
        raise UpdateError("El archivo descargado no es un paquete ZIP válido.") from exc

    tmp_path.replace(pkg_path)
    staged_info = {
        "version": info["latest_version"],
        "sha256": actual_sha,
        "bytes": total,
        "package_path": str(pkg_path),
        "signature_verified": bool(info.get("signature_verified")),
    }
    (stage_root / "staged.json").write_text(json.dumps(staged_info, indent=2), encoding="utf-8")
    return staged_info


def _merge_preserved_version_fields(target_dir: Path, before_info: dict[str, Any], new_version: str) -> None:
    v_path = target_dir / "version.json"
    after = load_local_version(target_dir) if v_path.is_file() else dict(before_info)
    for key in ("channel", "update_source", "manifest_url", "portable_package_url", "allowed_hosts", "github_repo", "manifest_asset", "public_key_b64"):
        prev = before_info.get(key)
        if prev and (key != "allowed_hosts" or len(prev) > 0):
            after[key] = prev
    after["app_version"] = new_version
    v_path.write_text(json.dumps(after, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def apply_staged_archive_to_dir(pkg_path: Path, target_dir: Path, new_version: str) -> None:
    """Extrae un paquete verificado preservando config/site_config.json, manifest_url, addons, models e instance."""
    before_info = load_local_version(target_dir)
    protected_prefixes = ("runtime", "instance", "addons", "models")
    protected_files = {"config/site_config.json", "version.json"}
    with zipfile.ZipFile(pkg_path, "r") as zf:
        _safe_extract_member_check(zf)
        for member in zf.infolist():
            if member.is_dir():
                continue
            rel = Path(member.filename)
            posix_rel = rel.as_posix().lstrip("./")
            if posix_rel in protected_files and (target_dir / rel).exists():
                continue
            if any(posix_rel == p or posix_rel.startswith(p + "/") for p in protected_prefixes) and posix_rel.startswith(("runtime/", "instance/")):
                continue
            dest = (target_dir / rel).resolve()
            if not str(dest).startswith(str(target_dir.resolve())):
                raise UpdateError(f"Ruta fuera del directorio destino: {member.filename}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(member, "r") as src, dest.open("wb") as dst:
                shutil.copyfileobj(src, dst, 1024 * 1024)
    _merge_preserved_version_fields(target_dir, before_info, new_version)


def launch_external_updater(root: Path, *, target_pid: int, host: str, port: int) -> Path:
    """Genera y lanza un script PowerShell independiente para aplicar el update tras cerrar el servidor."""
    if os.name != "nt":
        raise UpdateError("El auto-reinicio automático está soportado en Windows x64.")
    staged = staged_metadata(root)
    if not staged:
        raise UpdateError("No hay ninguna actualización descargada en espera.")
    if not getattr(sys, "frozen", False):
        raise UpdateError("El reinicio automático aplica en la suite compilada/portable (use 'git pull' en entorno fuente).")

    stage_root = staging_dir(root)
    pkg = Path(staged["package_path"]).resolve()
    new_ver = str(staged.get("version") or "").strip()
    backup_dir = root / "runtime" / "update-backup"
    script_path = stage_root / "apply_update.ps1"
    portable_ps1 = root.parent / "EVA-Portable.ps1"
    relaunch_cmd = (
        f'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "{portable_ps1}" -NoBrowser -Port {int(port)}'
        if portable_ps1.is_file()
        else f'"{sys.executable}" --host {host} --port {int(port)}'
    )
    script_body = f"""$ErrorActionPreference = 'Stop'
$targetPid = {int(target_pid)}
$pkg = '{str(pkg).replace("'", "''")}'
$newVersion = '{new_ver.replace("'", "''")}'
$targetDir = '{str(root.resolve()).replace("'", "''")}'
$backupDir = '{str(backup_dir.resolve()).replace("'", "''")}'
$extractDir = '{str((stage_root / "unpacked").resolve()).replace("'", "''")}'

for ($i = 0; $i -lt 40; $i++) {{
    if (-not (Get-Process -Id $targetPid -ErrorAction SilentlyContinue)) {{ break }}
    Start-Sleep -Milliseconds 300
}}
Stop-Process -Id $targetPid -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500

if (Test-Path $extractDir) {{ Remove-Item $extractDir -Recurse -Force }}
Expand-Archive -LiteralPath $pkg -DestinationPath $extractDir -Force

if (Test-Path $backupDir) {{ Remove-Item $backupDir -Recurse -Force }}
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

$versionPath = Join-Path $targetDir 'version.json'
$savedVersionObj = $null
if (Test-Path $versionPath) {{
    try {{ $savedVersionObj = Get-Content -LiteralPath $versionPath -Raw -Encoding UTF8 | ConvertFrom-Json }} catch {{ $savedVersionObj = $null }}
}}

$protectedDirs = @('runtime', 'instance', 'addons', 'models')
$files = Get-ChildItem -LiteralPath $extractDir -Recurse -File
try {{
    foreach ($f in $files) {{
        $rel = $f.FullName.Substring($extractDir.Length + 1)
        if ($rel -eq 'config\\site_config.json' -and (Test-Path (Join-Path $targetDir $rel))) {{ continue }}
        if ($rel -eq 'version.json' -and (Test-Path $versionPath)) {{ continue }}
        $top = ($rel -split '\\\\')[0]
        if ($protectedDirs -contains $top -and ($top -eq 'runtime' -or $top -eq 'instance')) {{ continue }}
        $dest = Join-Path $targetDir $rel
        if (Test-Path $dest) {{
            $bk = Join-Path $backupDir $rel
            New-Item -ItemType Directory -Path (Split-Path -Parent $bk) -Force | Out-Null
            Copy-Item -LiteralPath $dest -Destination $bk -Force
        }}
        New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force | Out-Null
        Copy-Item -LiteralPath $f.FullName -Destination $dest -Force
    }}
    if ($savedVersionObj -and $newVersion) {{
        $savedVersionObj.app_version = $newVersion
        $savedVersionObj | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $versionPath -Encoding UTF8
    }}
    Remove-Item $extractDir -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $targetDir 'runtime\\update-staging\\staged.json') -Force -ErrorAction SilentlyContinue
}} catch {{
    if (Test-Path $backupDir) {{
        Get-ChildItem -LiteralPath $backupDir -Recurse -File | ForEach-Object {{
            $rel = $_.FullName.Substring($backupDir.Length + 1)
            $dest = Join-Path $targetDir $rel
            Copy-Item -LiteralPath $_.FullName -Destination $dest -Force
        }}
    }}
    throw
}}

Start-Process -FilePath powershell.exe -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-Command', '{relaunch_cmd.replace("'", "''")}') -WindowStyle Hidden
"""
    script_path.write_text(script_body, encoding="utf-8")
    subprocess.Popen(
        ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script_path)],
        creationflags=getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0),
        close_fds=True,
    )
    return script_path
