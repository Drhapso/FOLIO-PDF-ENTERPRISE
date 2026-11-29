@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo   EVA PDF Enterprise - Instalador de 20 Idiomas (Offline)
echo ============================================================
echo.
echo [1/2] Descargando e instalando todos los modelos neuronales NMT...
powershell -ExecutionPolicy Bypass -File .\deploy\install-nmt.ps1 -Languages "all"
if errorlevel 1 goto :fail

echo.
echo [2/2] Descargando e instalando modelos OCR para escaneos (20 idiomas)...
powershell -ExecutionPolicy Bypass -File .\deploy\install-ocr.ps1 -Languages "all"
if errorlevel 1 goto :fail

echo.
echo ============================================================
echo   Instalacion completada: 20 idiomas NMT + OCR listos.
echo   Si EVA PDF estaba abierto, reinicialo y recarga (Ctrl+F5).
echo ============================================================
pause
exit /b 0

:fail
echo.
echo [EVA PDF] Error durante la descarga o instalacion de idiomas (%ERRORLEVEL%).
pause
exit /b %ERRORLEVEL%
