# Proceso de implementación de EVA PDF Enterprise

Este documento resume la evolución técnica del proyecto. El detalle por hito está en [CHANGELOG.md](../CHANGELOG.md) y el detalle operativo de red/instalación en [CONFIGURACION_PROYECTO_BLANCO.md](CONFIGURACION_PROYECTO_BLANCO.md) y [DISTRIBUCION_OFFLINE.md](DISTRIBUCION_OFFLINE.md). No incorpora documentos de usuarios ni credenciales.

## 1. Base, aislamiento y privacidad

Plataforma propia Flask + Waitress con procesamiento 100 % local. Cada tarea se ejecuta en un subproceso aislado (`worker.py`) bajo **Windows Job Objects** (`ProcessTree`), con bloqueo de instancia (`InstanceLock`), spool temporal por trabajo (`runtime/job-*`), borrado antes de emitir la respuesta (`EVA00.<ext>` o `EVA00.zip`) y cola controlada (`WorkloadQueue`). SQLite (`instance/platform.sqlite3`) almacena exclusivamente la tabla técnica `settings` (calibración, banderas administrativas y cuentas admin locales cifradas con PBKDF2-SHA256).

## 2. Catálogo completo de herramientas y estudios especializados

- **61 herramientas** integradas en la mesa principal organizadas en **4 tarjetas interactivas con revelado generativo inline** (sin ventanas emergentes ni barra de pestañas superior):
  1. **Edición básica (18):** unir, dividir, organizar, rotar, comprimir, extraer/eliminar páginas, numerar, marca de agua, proteger/desbloquear AES-256, imágenes ⇄ PDF, HEIC a JPEG, extraer texto/imágenes, limpiar metadatos y armar expediente con portada opcional.
  2. **Edición avanzada (28):** Editor Visual Acrobat (`/editor`), anotar, censurar, OCR local español/inglés, Office ⇄ PDF (Word, Excel, PowerPoint, RTF, ODF), recortar, cambiar tamaño, N-up, superponer, comparar, firma manuscrita/sellos, grises, rasterizar, aplanar, reparar estructura, web fast-view, blancos, formularios AcroForm, HTML/SVG/EPUB y purga anti-rastreo.
  3. **Edición profesional (15):** `scan_to_office` estilo Acrobat Pro, comprobación criptográfica de firmas offline, desinfección forense COS (`%%EOF=1`), cosechador vectorial SVG/EPS, puente tabular tipado `.xlsx`, de-warping 3D/MRC, motor de reflujo XY-Cut, Liquid PDF, normalizador WCAG PDF/UA, traductor neuronal offline `CTranslate2` (`ES ↔ EN` + OCR), enlazador BibTeX/DOI, auditor de custodia y estudios dedicados **Pipeline Batch (`/pipeline`)**, **Canvas Multidocumento (`/canvas`)** y **Bóveda Cripto Multi-Rol (`/vault`)**.
  4. **Editor AIO (todo en uno):** sesión continua encadenada sobre un mismo PDF combinando todas las acciones compatibles paso a paso.

## 3. Diseño visual, escritorio, móvil y seguridad LAN

- **Iconos técnicos en paleta oscura:** biblioteca vectorial propia (`static/icons.js`, 20×20) con trazo lineal limpio (sin chispas ni emojis del sistema) usando únicamente la paleta hexadecimal del tema oscuro (`static/palette.css` y `static/copilot.css`).
- **Diseño adaptable:** cabecera, Asistente Local flotante y cuadrícula de tarjetas optimizados para móviles y tabletas desde `320px`.
- **Guardia LAN de Falcon Center:** validación interna (`detect_falcon_center_lan`, `/api/system/falcon-center`) que preserva el acceso `Ir a Falcon Center` únicamente cuando se detecta la subred LAN original `172.23.174.x` y su puerto origen responde; fuera de ella bloquea la navegación con aviso claro.

## 4. Capacidad real, cuotas y rendimiento (`server.py`, `performance.py`)

- **Límites por defecto (perfil productivo):** hasta `1024 MiB` por archivo o envío conjunto, `2048 MiB` de salida, lotes de hasta `200` archivos, hasta `5` motores paralelos (`3` pesados simultáneos), `16` trabajos en cola (`120 s` de espera máxima), timeout efectivo `180 s` en `site_config.json` (`120 s` base) y cuota de `4096 MiB` por proceso pesado en Job Object.
- **Optimizaciones recientes de conversión Office/Escaneos (`engines/scan_office_bridge.py`):**
  - Vectorización NumPy 1D de `_stroke_contrast`: **11.9× más rápido**.
  - Omisión inteligente de inpainting Telea en páginas limpias de texto/tablas (`-42 %` de tiempo por página).
  - Auto-deskew sub-píxel de 2 fases a 520 px (`-70 %` de costo de alineación).
- **Calibración:** `.\.venv\Scripts\python.exe .\server.py --calibrate` mide CPU, RAM libre y latencia de render/OCR en `instance/performance.json` (excluido de Git).

## 5. Distribución portable y auto-actualización segura

- La suite autónoma `EVA PORTABLE SUITE 2` (con **LibreOffice Headless Mini**, sin botón Admin) reside fuera del repositorio Git para mantener el repositorio liviano en GitHub.
- Los artefactos de compilación antiguos, multimedia no utilizada y archivos `.zip` de releases se almacenan localmente en `FUERA DE GITHUB\` (ignorado en `.gitignore`).
- El auto-actualizador (`updater.py`) permite consultar `manifest.json` desde GitHub Releases o desde una nube externa HTTPS, descargar paquetes `eva-core-win64.zip` desde MediaFire/Google Drive/Dropbox/R2/S3 verificando `SHA-256` (+ firma Ed25519 opcional) y reiniciar aplicando cambios sin tocar `libreoffice-mini` ni configuraciones locales.
