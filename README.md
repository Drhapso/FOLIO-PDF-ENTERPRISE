<div align="center">

# EVA PDF Enterprise

### Tu centro documental privado: edita, convierte, traduce y protege tus PDFs sin subir archivos a ninguna nube

![Procesamiento Local](https://img.shields.io/badge/Procesamiento-100%25%20Local%20u%20Offline-a4db59?style=for-the-badge)
![Herramientas](https://img.shields.io/badge/Herramientas-61%20en%204%20Tarjetas-c6bef6?style=for-the-badge)
![Plataforma](https://img.shields.io/badge/Windows%20x64-PC%20%2B%20Red%20LAN%20%2B%20M%C3%B3vil-f9bb2c?style=for-the-badge)
![Privacidad](https://img.shields.io/badge/Privacidad-Cero%20Nube%20%C2%B7%20Borrado%20Inmediato-6259aa?style=for-the-badge)

</div>

---

**EVA PDF Enterprise** convierte tu equipo o tu red interna (LAN) en una suite documental completa accesible desde cualquier navegador de escritorio o móvil. Sin cuentas, sin suscripciones, sin límites artificiales de páginas y con **limpieza automática inmediata** al terminar cada archivo.

---

## ¿Por qué elegir EVA PDF Enterprise?

- **Privacidad real de extremo a extremo:** todos los documentos se procesan dentro de tu propio equipo o red local. No almacena historial ni biblioteca documental; al terminar la descarga borra automáticamente los archivos temporales.
- **Interfaz limpia en 4 tarjetas inteligentes:** sin menús saturados ni ventanas emergentes molestas. Eliges una de las 4 categorías principales y sus funciones se despliegan en el momento; además puedes buscar cualquier herramienta al instante o usar el tema **Claro / Oscuro**.
- **Listo para PC, Red LAN y Móvil:** arranca en tu equipo con un clic o compártelo en tu oficina para abrirlo desde otro computador o desde el navegador del teléfono.
- **Suite Portable sin instalaciones externas:** incluye compatibilidad con **LibreOffice Headless Mini** integrado y sistema de **auto-actualización segura** para mantenerse siempre al día.

---

## Funciones principales (61 herramientas en 4 bloques)

| Bloque en portada | Qué puedes hacer | Destacados |
|---|---|---|
| **Edición básica** *(18 funciones)* | Tareas rápidas del día a día sin complicaciones | Unir, dividir, ordenar, rotar, extraer o eliminar páginas, comprimir, numerar, marcas de agua, cifrar/desbloquear AES-256, imágenes/HEIC ⇄ PDF y armar expedientes con portada |
| **Edición avanzada** *(28 funciones)* | Edición visual, digitalización y conversión Office | **Editor visual estilo Acrobat**, anotar, censurar texto, **OCR local (ES/EN)**, **PDF ↔ Word / Excel / PowerPoint**, recortar, comparar versiones, firma manuscrita, formularios, EPUB y purga anti-rastreo |
| **Edición profesional** *(15 funciones)* | Reconstrucción documental, IA offline y auditoría | **Escaneado a Office editable**, **traductor neuronal offline ES ↔ EN**, cosechador vectorial SVG/EPS, tablas tipadas `.xlsx`, de-warping 3D/MRC, accesibilidad WCAG, auditoría forense y **estudios Canvas, Pipeline Batch y Bóveda Cripto** |
| **Editor AIO (todo en uno)** | Edita un mismo PDF en cadena sin re-subirlo | Combina en una sola sesión continua rotación, OCR, edición de texto, numeración, compresión, marca de agua y cifrado |

### Estudios y asistentes integrados

- **Asistente Local de Documentos:** responde dudas rápidas sobre cómo ejecutar tareas, busca herramientas y resume o consulta documentos PDF directamente en tu equipo.
- **Canvas Multidocumento (`/canvas`):** mesa de trabajo visual para fijar páginas, conectar fragmentos y comparar cambios entre versiones.
- **Pipeline Batch (`/pipeline`):** procesa carpetas y plantillas en lote con reglas automáticas.
- **Bóveda Cripto Multi-Rol (`/vault`):** empaqueta documentos cifrados con vistas personalizadas por rol usando `AES-256-GCM`.

---

## Rendimiento puntual y capacidad real

| Métrica | Capacidad / Resultado verificado |
|---|---|
| **Límite por envío y lote** | Hasta **1,024 MiB (1 GB)** de entrada, **200 archivos** por lote y **2,048 MiB (2 GB)** de resultado |
| **Límite de páginas** | **Sin tope fijo** (configurable por el administrador) |
| **Conversión PDF → Word editable** | Documento de **16 páginas (5.9 MB)** convertido en **11.9 s** |
| **Velocidad en escaneos y diagramas** | Detección tipográfica **11.9× más rápida**, páginas estándar **-42 % de tiempo** y alineación sub-píxel **-70 % de costo** |
| **Ejecución simultánea** | Hasta **5 motores aislados en paralelo**, **3 procesos pesados simultáneos** y **16 trabajos en cola** |
| **Memoria por trabajo pesado** | Hasta **4 GB (4,096 MB)** aislados por proceso con limpieza garantizada tras finalizar o cancelar |
| **Respuesta rápida en red LAN** | Mediana observada de **0.65 s** (1 pág.), **6.47 s** (50 págs.) y **23.7 s** (200 págs.) en pruebas multipetición sin saturación |

---

## Inicio rápido en 3 pasos

> **Requisitos:** Windows 10/11 o Windows Server x64 y Python 3.13 / 3.14 instalado (o usar directamente la suite portable sin instalar Python).

```powershell
# 1. Clona el repositorio y entra en la carpeta
git clone https://github.com/Drhapso/FOLIO-PDF-ENTERPRISE.git
cd FOLIO-PDF-ENTERPRISE

# 2. Crea el entorno virtual e instala las dependencias + motores offline (OCR y Traducción)
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install-ocr.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install-nmt.ps1

# 3. Inicia EVA PDF (solo este equipo o compartido en tu red LAN)
.\deploy\run-lan.ps1 -LocalOnly
```

También puedes iniciarlo con doble clic usando **`servidor local.bat`** (solo este equipo) o **`servidor para LAN.bat`** (accesible desde otros PCs y móviles en tu red Wi-Fi/LAN en `http://<TU_IP>:8090`).

Abre **`http://127.0.0.1:8090`** en tu navegador y listo.

---

## Estructura del repositorio

```text
FOLIO-PDF-ENTERPRISE/
├── config/          # Perfiles de configuración de cola y entorno
├── deploy/          # Scripts de arranque LAN, OCR, NMT, firewall y publicador automático de releases
├── desktop/         # Utilidades locales de escritorio (escáner e impresión)
├── docs/            # Guías de usuario, distribución portable y manual técnico
├── engines/         # Motores modulares (Scan-to-Office, traducción NMT offline, forense, estudios)
├── static/ & templates/   # Interfaz web autocontenida e iconos vectoriales técnicos
├── tests/           # Suite de pruebas automatizadas (unittest)
├── server.py, worker.py, pdf_engine.py, office_export.py, updater.py ...
└── FUERA DE GITHUB/ # (Ignorada en Git) Compilaciones locales, ZIPs de release y multimedia no usada
```

---

## Documentación adicional y guías

- [Guía de primer arranque local](docs/GUIA_PRIMER_ARRANQUE.txt)
- [Configuración de red LAN, firewall y administrador](docs/CONFIGURACION_PROYECTO_BLANCO.md)
- [Distribución portable y actualizaciones automáticas](docs/DISTRIBUCION_OFFLINE.md)
- [Manual técnico y operación avanzada](docs/MANUAL_TECNICO.md)
- [Historial de mejoras](CHANGELOG.md)

---

## Aviso de licencias y uso

EVA PDF Enterprise utiliza motores locales de código abierto (incluyendo **PyMuPDF/MuPDF**, **pikepdf/qpdf**, **Tesseract OCR**, **CTranslate2**, **OpenCV**, **pyHanko** y **LibreOffice**). Revisa las condiciones de sus licencias (como AGPL-3.0 de PyMuPDF y MPL-2.0 de LibreOffice/pikepdf) si planeas redistribuir copias comerciales cerradas.
