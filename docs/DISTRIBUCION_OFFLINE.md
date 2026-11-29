# Distribución Portable, Offline y Actualizaciones Automáticas (Windows x64)

## Arquitectura vigente (`v3.2+`)

EVA PDF Enterprise se distribuye en dos capas limpias que permiten entregar la suite completa una sola vez por nube externa y luego enviar actualizaciones ligeras sin saturar GitHub ni redescargar LibreOffice:

1. **Suite portable autónoma (`..\EVA PORTABLE SUITE 2`, fuera del repositorio Git):**
   - `EVA-PDF\` — ejecutable compilado `EVA-PDF.exe` (`PyInstaller` onedir con **Python 3.14 x64**), dependencias completas (`requirements-build.txt`), plantillas web sin consola administrativa (`eva-admin-btn` omitido), motores OCR locales (`models\spa.traineddata`, `models\eng.traineddata`), modelos neuronales NMT offline (`addons\pack-nmt\en_es` y `es_en`) y auto-actualizador seguro (`updater.py` + `version.json`).
   - `libreoffice-mini\` — subconjunto headless podado de LibreOffice (`soffice.com` + `mergedlo.dll` + filtros Writer/Calc/Impress/OOXML/ODF/RTF + ICU/Skia/UNO), sin Java ni Python embebido, con avisos `LICENSE.html` / `license.txt` (MPL-2.0). No requiere instalación ni modificaciones al Registro de Windows y **no se vuelve a descargar en actualizaciones futuras**.
   - `Iniciar EVA Portable.bat` y `EVA-Portable.ps1` — inyectan `libreoffice-mini\program` en el `PATH` del proceso, usan el puerto `8090` si está libre o cambian automáticamente a `8095`, y permiten modo LAN (`-Lan`) y pruebas sin navegador (`-NoBrowser -Port <puerto>`).

2. **Paquetes de actualización ligera (`FUERA DE GITHUB\releases\`):**
   - `eva-core-win64.zip` — contiene únicamente `EVA-PDF\` actualizado (excluyendo `runtime/`, `instance/`, `.git`, `.venv` y `config/site_config.json`).
   - `manifest.json` y `SHA256SUMS.txt` (~1 KB) — describen versión semántica, URL HTTPS de descarga (MediaFire, Google Drive, Dropbox, Cloudflare R2, S3 o servidor HTTPS propio), tamaño, `sha256` obligatorio y firma opcional Ed25519.

---

## Flujo recomendado: Nube Externa + GitHub Releases ultraligero

- **Repositorio GitHub:** aloja exclusivamente código fuente, plantillas, scripts y pruebas (`< 10 MB`). Los artefactos binarios y `.zip` se mantienen en `FUERA DE GITHUB\` (excluido en `.gitignore`) y la carpeta portable vive en `..\EVA PORTABLE SUITE 2`.
- **GitHub Releases (`manifest.json` + `SHA256SUMS.txt`):** actúa como índice liviano de versiones (o bien puedes alojar también `manifest.json` directamente en tu nube externa indicando su enlace HTTPS en `version.json`).
- **MediaFire / Google Drive / Dropbox / R2 / S3:** aloja el paquete inicial completo (`..\EVA PORTABLE SUITE 2`) y cada nuevo `eva-core-win64.zip`.
- **Resolución automática en `updater.py`:** valida esquema `https://` público (bloqueo SSRF contra IPs privadas/loopback/metadata), soporta coincidencia por subdominio en `allowed_hosts`, normaliza enlaces de Google Drive/Dropbox, resuelve enlaces públicos de archivo MediaFire (`/file/<id>/.../file` → `download*.mediafire.com`), valida `SHA-256` + Zip-Slip, preserva `config/site_config.json`, `addons/`, `models/`, `instance/` y `version.json` (`manifest_url` / `allowed_hosts`), y aplica rollback automático ante fallos en Windows.

---

## Publicación automática ante cambios

Usa el asistente integrado desde la raíz del proyecto (o haz doble clic en `Publicar Actualizacion EVA.bat`):

```powershell
# Asistente interactivo completo (compila si cambió código Python, crea .zip, abre MediaFire y genera manifest.json)
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\publicar-release.ps1

# Opcional: activar apertura automática después de cada 'git commit' en código fuente
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\publicar-release.ps1 -InstallGitHook
```

Los artefactos generados quedan almacenados en `FUERA DE GITHUB\releases\` para mantener el árbol Git limpio.

### Empaquetado manual directo con `release_manifest.py`

```powershell
# 1. Paquete de actualización ligera (con enlace directo de nube externa)
.\.venv\Scripts\python.exe .\deploy\release_manifest.py `
  --payload-dir "..\EVA PORTABLE SUITE 2\EVA-PDF" `
  --output-dir "FUERA DE GITHUB\releases" `
  --version 3.2.2 `
  --package-url "https://www.mediafire.com/file/<ID>/eva-core-win64.zip/file"

# 2. Paquete inicial completo (primera entrega incluyendo libreoffice-mini)
.\.venv\Scripts\python.exe .\deploy\release_manifest.py `
  --suite-dir "..\EVA PORTABLE SUITE 2" `
  --output-dir "FUERA DE GITHUB\releases" `
  --version 3.2.2
```

---

## Compilación base de `EVA-PDF.exe` (PyInstaller onedir)

| Archivo | Función |
|---|---|
| `requirements-build.txt` | Dependencias runtime + `pyinstaller` + `cryptography` |
| `deploy/eva-pdf.spec` | Especificación de módulos (`server`, `worker`, `updater`, `engines/*`), modelos OCR/NMT y recursos `static`/`templates` |
| `deploy/frozen_entry.py` | Punto de entrada que separa ejecución de servidor web y subproceso `worker` dentro de `EVA-PDF.exe` |
| `deploy/build-executable.ps1` | Script de prevalidación y compilación limpia bajo `dist\` (excluye `runtime`, `instance` y `site_config.json`) |
| `deploy/installer.iss` | Plantilla opcional para instalador Inno Setup 6 |
| `deploy/release.example.json` | Parámetros de ejemplo (Python **3.14**, arquitectura **AMD64** y hashes SHA-256 OCR) |

Para compilar manualmente el ejecutable en entorno Windows x64:

```powershell
.\.venv\Scripts\python.exe -m PyInstaller --noconfirm --distpath .\dist-release --workpath .\build-release .\deploy\eva-pdf.spec
```

> **Licencias de redistribución:** Antes de distribuir binarios compilados fuera de tu organización, revisa las obligaciones de licencia de **PyMuPDF/MuPDF (AGPL-3.0 o licencia comercial)**, **LibreOffice Headless Mini (MPL-2.0)**, **pikepdf/qpdf (MPL-2.0)** y los modelos **Tesseract (`Apache-2.0`)**.
