from __future__ import annotations

import hashlib
import json
import shutil
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from deploy.release_manifest import generate_ed25519_keypair, sign_manifest
from server import CLIENT_BUILD, create_app, detect_falcon_center_lan
from updater import (
    UpdateError,
    apply_staged_archive_to_dir,
    check_for_updates,
    normalize_cloud_download_url,
    parse_semver,
    save_update_config,
    stage_update,
    update_status,
    validate_github_url,
    validate_update_url,
)


class UpdaterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="eva-updater-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def test_semver_and_url_allowlist(self):
        self.assertGreater(parse_semver("3.2.1"), parse_semver("v3.2.0"))
        with self.assertRaises(UpdateError):
            parse_semver("latest")

        validate_github_url("https://github.com/Drhapso/FOLIO-PDF-ENTERPRISE/releases/latest/download/manifest.json")
        validate_github_url("https://objects.githubusercontent.com/github-production-release-asset/foo.zip")
        with self.assertRaises(UpdateError):
            validate_github_url("http://github.com/Drhapso/FOLIO-PDF-ENTERPRISE/manifest.json")
        with self.assertRaises(UpdateError):
            validate_github_url("https://evil.example.com/payload.zip")

        # Nube externa HTTPS pública + normalización Google Drive / Dropbox + bloqueo SSRF
        self.assertEqual(
            normalize_cloud_download_url("https://drive.google.com/file/d/1AbCdEfGhIjK/view?usp=sharing"),
            "https://drive.google.com/uc?export=download&confirm=t&id=1AbCdEfGhIjK",
        )
        self.assertEqual(
            normalize_cloud_download_url("https://www.dropbox.com/s/xyz/eva-core-win64.zip?dl=0"),
            "https://www.dropbox.com/s/xyz/eva-core-win64.zip?dl=1",
        )
        validate_update_url("https://pub-12345.r2.dev/eva/manifest.json", allow_public_https=True)
        validate_update_url("https://www.mediafire.com/file/d5dkmgudh5okvl3/eva-core-win64.zip/file")
        validate_update_url("https://sub.mi-empresa.example/eva.zip", extra_hosts=["mi-empresa.example"])
        with self.assertRaises(UpdateError):
            validate_update_url("https://127.0.0.1/manifest.json", allow_public_https=True)
        with self.assertRaises(UpdateError):
            validate_update_url("https://169.254.169.254/latest/meta-data", allow_public_https=True)

    def test_ed25519_signature_verification_and_tamper_rejection(self):
        priv_b64, pub_b64 = generate_ed25519_keypair()
        (self.root / "version.json").write_text(json.dumps({
            "app_version": "3.2.0",
            "github_repo": "Drhapso/FOLIO-PDF-ENTERPRISE",
            "public_key_b64": pub_b64,
        }), encoding="utf-8")

        manifest = {
            "version": "3.3.0",
            "channel": "stable",
            "notes": "Nuevas herramientas",
            "assets": {
                "core": {
                    "url": "https://github.com/Drhapso/FOLIO-PDF-ENTERPRISE/releases/download/v3.3.0/eva-core-win64.zip",
                    "sha256": "a" * 64,
                    "size": 1234,
                }
            },
        }
        manifest["signature"] = sign_manifest(manifest, priv_b64)

        res = check_for_updates(self.root, manifest_override=manifest)
        self.assertTrue(res["update_available"])
        self.assertTrue(res["signature_verified"])
        self.assertEqual(res["latest_version"], "3.3.0")

        tampered = {**manifest, "version": "9.9.9"}
        with self.assertRaises(UpdateError):
            check_for_updates(self.root, manifest_override=tampered)

    def test_stage_sha256_zipslip_and_safe_apply_preserves_config(self):
        (self.root / "version.json").write_text(json.dumps({"app_version": "3.2.0"}), encoding="utf-8")
        (self.root / "config").mkdir()
        (self.root / "config" / "site_config.json").write_text('{"timeout_seconds": 300}', encoding="utf-8")

        pkg_src = self.root / "src.zip"
        with zipfile.ZipFile(pkg_src, "w") as zf:
            zf.writestr("templates/index.html", "<html>v3.3.0</html>")
            zf.writestr("config/site_config.json", '{"timeout_seconds": 10}')

        pkg_bytes = pkg_src.read_bytes()
        sha = hashlib.sha256(pkg_bytes).hexdigest()
        check_res = {
            "current_version": "3.2.0",
            "latest_version": "3.3.0",
            "update_available": True,
            "signature_verified": False,
            "asset_url": "https://github.com/Drhapso/FOLIO-PDF-ENTERPRISE/releases/download/v3.3.0/eva-core-win64.zip",
            "asset_sha256": sha,
        }

        class _FakeResp:
            def __init__(self, data: bytes):
                self._buf = memoryview(data)
                self._pos = 0
            def geturl(self):
                return check_res["asset_url"]
            def read(self, n=-1):
                if self._pos >= len(self._buf):
                    return b""
                chunk = bytes(self._buf[self._pos:self._pos + n])
                self._pos += len(chunk)
                return chunk
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False

        with patch("urllib.request.urlopen", return_value=_FakeResp(pkg_bytes)):
            staged = stage_update(self.root, check_res)
        self.assertEqual(staged["version"], "3.3.0")
        self.assertEqual(staged["sha256"], sha)

        # Resolución automática de página HTML MediaFire hacia download*.mediafire.com
        mf_html = b'<!DOCTYPE html><html><body><a id="downloadButton" href="https://download1476.mediafire.com/abc/eva-core-win64.zip">Download</a></body></html>'
        mf_check = {
            **check_res,
            "latest_version": "3.3.1",
            "asset_url": "https://www.mediafire.com/file/d5dkmgudh5okvl3/eva-core-win64.zip/file",
        }
        with patch("urllib.request.urlopen", side_effect=[_FakeResp(mf_html), _FakeResp(pkg_bytes)]):
            mf_staged = stage_update(self.root, mf_check)
        self.assertEqual(mf_staged["sha256"], sha)

        apply_staged_archive_to_dir(Path(staged["package_path"]), self.root, "3.3.0")
        self.assertEqual((self.root / "templates" / "index.html").read_text(encoding="utf-8"), "<html>v3.3.0</html>")
        self.assertEqual((self.root / "config" / "site_config.json").read_text(encoding="utf-8"), '{"timeout_seconds": 300}')
        self.assertEqual(update_status(self.root)["current_version"], "3.3.0")

        # Preservar manifest_url de nube externa aunque el ZIP incluya version.json genérico
        save_update_config(self.root, manifest_url="https://cdn.mi-nube.example/eva/manifest.json")
        with zipfile.ZipFile(pkg_src, "w") as zf:
            zf.writestr("version.json", json.dumps({"app_version": "3.4.0", "manifest_url": ""}))
        apply_staged_archive_to_dir(pkg_src, self.root, "3.4.0")
        st_after = update_status(self.root)
        self.assertEqual(st_after["current_version"], "3.4.0")
        self.assertEqual(st_after["manifest_url"], "https://cdn.mi-nube.example/eva/manifest.json")
        self.assertEqual(st_after["update_source"], "external_cloud")

        bad_zip = self.root / "evil.zip"
        with zipfile.ZipFile(bad_zip, "w") as zf:
            zf.writestr("../escape.txt", "boom")
        with self.assertRaises(UpdateError):
            apply_staged_archive_to_dir(bad_zip, self.root, "3.3.1")

    def test_http_update_endpoints(self):
        shutil.copy2(Path("version.json"), self.root / "version.json")
        (self.root / "templates").mkdir(exist_ok=True)
        shutil.copy2(Path("templates/index.html"), self.root / "templates" / "index.html")
        with patch("performance.hardware", return_value={"cpu_count": 4, "total_memory_mb": 8192, "available_memory_mb": 2048}):
            app = create_app(self.root)
        app.testing = True
        self.addCleanup(app.extensions["instance_lock"].close)
        client = app.test_client()
        headers = {"Origin": "http://localhost", "X-PDF-Client": CLIENT_BUILD}

        st = client.get("/api/system/update-status").get_json()
        self.assertTrue(st["ok"])
        self.assertEqual(st["current_version"], "3.2.0")

        cfg_ok = client.post(
            "/api/system/update-config",
            headers=headers,
            json={"manifest_url": "https://cdn.mi-nube.example/eva/manifest.json"},
        )
        self.assertEqual(cfg_ok.status_code, 200)
        self.assertEqual(cfg_ok.get_json()["update_source"], "external_cloud")

        cfg_bad = client.post(
            "/api/system/update-config",
            headers=headers,
            json={"manifest_url": "http://127.0.0.1/manifest.json"},
        )
        self.assertEqual(cfg_bad.status_code, 400)

        with patch("server.check_for_updates", return_value={
            "current_version": "3.2.0",
            "latest_version": "3.2.5",
            "update_available": True,
            "channel": "stable",
            "published_at": "2026-11-29T18:00:00Z",
            "notes": "Mejoras",
            "signature_verified": False,
            "signature_enforced": False,
            "asset_url": "https://github.com/Drhapso/FOLIO-PDF-ENTERPRISE/releases/download/v3.2.5/eva-core-win64.zip",
            "asset_sha256": "b" * 64,
            "asset_size": 1000,
            "staged": None,
        }):
            res = client.post("/api/system/update-check", headers=headers)
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.get_json()["update_available"])

        # Fuera de la red LAN original (172.23.174.x), Falcon Center debe reportarse bloqueado
        fc_out = client.get("/api/system/falcon-center").get_json()
        self.assertTrue(fc_out["ok"])
        self.assertFalse(fc_out["available"])
        self.assertIn("172.23.174.", fc_out["reason"])

        # En la red LAN original con puerto 8000 accesible, debe habilitarse
        class _DummySock:
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False
            def settimeout(self, t):
                pass
            def connect(self, addr):
                pass
            def getsockname(self):
                return ("172.23.174.50", 12345)

        with patch("socket.getaddrinfo", return_value=[(2, 1, 6, "", ("172.23.174.50", 0))]), \
             patch("socket.socket", return_value=_DummySock()), \
             patch("socket.create_connection", return_value=_DummySock()):
            fc_in = detect_falcon_center_lan("172.23.174.50:8090")
        self.assertTrue(fc_in["available"])
        self.assertEqual(fc_in["url"], "http://172.23.174.11:8000/")

    def test_release_manifest_reuse_zip(self):
        import subprocess, sys

        payload = self.root / "payload"
        out = self.root / "out"
        payload.mkdir()
        (payload / "app.txt").write_text("v3.2.2", encoding="utf-8")

        rc1 = subprocess.run(
            [sys.executable, "deploy/release_manifest.py", "--payload-dir", str(payload), "--output-dir", str(out), "--version", "3.2.2"],
            check=True,
        )
        self.assertEqual(rc1.returncode, 0)
        sha1 = json.loads((out / "manifest.json").read_text(encoding="utf-8"))["assets"]["core"]["sha256"]

        rc2 = subprocess.run(
            [
                sys.executable, "deploy/release_manifest.py",
                "--reuse-zip", "--output-dir", str(out), "--version", "3.2.2",
                "--package-url", "https://www.mediafire.com/file/test123/eva-core-win64.zip/file",
            ],
            check=True,
        )
        self.assertEqual(rc2.returncode, 0)
        manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["assets"]["core"]["sha256"], sha1)
        self.assertEqual(manifest["distribution"], "external_cloud")
        self.assertEqual(manifest["assets"]["core"]["url"], "https://www.mediafire.com/file/test123/eva-core-win64.zip/file")
