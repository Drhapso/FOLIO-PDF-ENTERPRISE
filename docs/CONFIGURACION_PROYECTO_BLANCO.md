# Configuración y operación LAN

## Independencia y entorno limpio

EVA PDF Enterprise funciona de forma 100 % autónoma sobre Flask/Waitress y SQLite técnico (`instance/platform.sqlite3`, tabla `settings` únicamente). No almacena documentos ni historiales de usuarios.

El código versionado en GitHub excluye entornos virtuales (`.venv`), datos en ejecución (`instance/`, `runtime/`), modelos descargables (`models/*.traineddata`, `addons/pack-nmt/`), configuraciones privadas (`config/site_config.json`) y la carpeta local `FUERA DE GITHUB/`.

## Preparación desde código fuente (Python 3.14 x64)

Ejecuta los comandos desde la raíz del repositorio clonado (`FOLIO-PDF-ENTERPRISE`):

1. Crear entorno virtual e instalar dependencias:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install --upgrade pip
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```
2. Copiar la configuración base de producción:
   ```powershell
   Copy-Item .\config\production_queue.json .\config\site_config.json -Force
   ```
   Parámetros clave: `max_upload_mb` (`1024`), `max_file_mb` (`1024`), `max_output_mb` (`2048`), `max_batch_files` (`200`), `max_parallel_jobs` (`5`), `max_heavy_jobs` (`3`), `max_queued_jobs` (`16`), `queue_wait_seconds` (`120`), `max_job_memory_mb` (`4096`), `timeout_seconds` (`120` base / `180` productivo) y sección opcional `"update": {}` para el actualizador.
3. Instalar modelos offline de OCR (Tesseract español/inglés) y traductor neuronal NMT (`ES↔EN`):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install-ocr.ps1
   powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install-nmt.ps1
   ```
4. Instalar **LibreOffice** local si usarás `Office a PDF` desde código fuente (en la suite portable ya viene incluido `libreoffice-mini` sin instalación).
5. Arrancar primero en modo local (`http://127.0.0.1:8090/health`) con `servidor local.bat` o `.\deploy\run-lan.ps1 -LocalOnly`, y usar `servidor para LAN.bat` o `.\deploy\run-lan.ps1` para exponer en la red local (`0.0.0.0:8090`).

## Acceso administrador y enlace global portable

Para habilitar una cuenta administradora local en este equipo sin depender de bases externas ni variables de entorno:

```powershell
.\.venv\Scripts\python.exe -m feature_flags --username admin
```

La credencial se guarda únicamente con hash `PBKDF2-SHA256` (`200,000` iteraciones) en `instance/platform.sqlite3` (`settings`), jamás en archivos rastreados por Git. Desde el botón **Admin** de la interfaz podrás inhabilitar/habilitar funciones individualmente y configurar la pestaña **Actualización Portable Global**.

## Medición local de capacidad

Con el servidor detenido, ejecuta:

```powershell
.\.venv\Scripts\python.exe .\server.py --calibrate
```

Genera `instance/performance.json` ajustando concurrencia y cuotas de memoria al hardware real. Recalibrar al cambiar de equipo o carga habitual.

## Firewall y acceso LAN / móvil

Desde PowerShell con privilegios de administrador, sustituyendo la subred por la real de tu red:

```powershell
.\deploy\configure-firewall.ps1 -AuthorizedSubnet '<SUBRED_AUTORIZADA/CIDR>' -Port 8090
.\deploy\configure-firewall.ps1 -AuthorizedSubnet '<SUBRED_AUTORIZADA/CIDR>' -Port 8090 -Apply
```

- Sin `-Apply` solo consulta reglas existentes; con `-Apply` crea una regla TCP entrante limitada a `Domain/Private`.
- Desde otro PC o teléfono en la misma red Wi-Fi/LAN, abre `http://<IP_DEL_SERVIDOR>:8090`.
- El enlace superior **Ir a Falcon Center** permanece bloqueado automáticamente cuando el equipo o cliente está fuera de la red LAN original (`172.23.174.x`).
- El tráfico HTTP LAN no cifra contenido en tránsito; para entornos corporativos confidenciales, publica mediante un proxy inverso HTTPS (`secure_transport: true` en `config/site_config.json`).
