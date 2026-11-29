<#
.SYNOPSIS
    Asistente automático de publicación para EVA PDF Portable (MediaFire / Nube Externa + GitHub Releases).
.DESCRIPTION
    1. Detecta cambios respecto a la suite portable (..\EVA PORTABLE SUITE 2\EVA-PDF):
       - Si cambiaron archivos .py / .spec (o -RebuildExe), recompila EVA-PDF.exe con PyInstaller.
       - Si solo cambiaron static/ o templates/, los sincroniza en segundos preservando el retiro de eva-admin-btn.
    2. Empaqueta FUERA DE GITHUB\releases\eva-core-win64.zip y calcula su SHA-256.
    3. Abre MediaFire y la carpeta local para subir el ZIP; solicita el enlace nuevo.
    4. Genera al instante manifest.json + SHA256SUMS.txt reutilizando el ZIP ya creado (--reuse-zip).
    5. Crea y publica el Release en GitHub automáticamente si existe GITHUB_TOKEN, o abre el
       formulario de GitHub Releases prellenado + carpeta FUERA DE GITHUB\releases para arrastrar los 2 archivos.
.EXAMPLE
    .\deploy\publicar-release.ps1
.EXAMPLE
    .\deploy\publicar-release.ps1 -InstallGitHook
.EXAMPLE
    .\deploy\publicar-release.ps1 -Version 3.2.2 -PackageUrl "https://www.mediafire.com/file/xxxx/eva-core-win64.zip/file" -Notes "Nuevas mejoras"
#>
[CmdletBinding()]
param(
    [string]$Version = "",
    [string]$PackageUrl = "",
    [string]$Notes = "",
    [ValidateSet("patch", "minor", "major")]
    [string]$Bump = "patch",
    [switch]$RebuildExe,
    [switch]$SkipRebuild,
    [switch]$ReuseZip,
    [switch]$InstallGitHook,
    [switch]$UninstallGitHook,
    [string]$GitHubToken = $env:GITHUB_TOKEN,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$RepoRoot = (Split-Path -Parent $PSScriptRoot)
$PythonExe = Join-Path $RepoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $PythonExe)) {
    throw "No se encontró el entorno Python en $PythonExe"
}
$PortableRoot = Join-Path (Split-Path -Parent $RepoRoot) "EVA PORTABLE SUITE 2"
$PortableApp = Join-Path $PortableRoot "EVA-PDF"
$OutDir = Join-Path $RepoRoot "FUERA DE GITHUB\releases"
$VersionPath = Join-Path $RepoRoot "version.json"
$HookPath = Join-Path $RepoRoot ".git\hooks\post-commit"

function Bump-SemVer([string]$BaseVer, [string]$Mode) {
    $clean = ($BaseVer -replace '^[vV]', '').Trim()
    if ($clean -notmatch '^(\d+)\.(\d+)\.(\d+)$') {
        return "3.2.1"
    }
    $maj = [int]$Matches[1]; $min = [int]$Matches[2]; $pat = [int]$Matches[3]
    switch ($Mode) {
        "major" { return "$($maj + 1).0.0" }
        "minor" { return "$maj.$($min + 1).0" }
        default { return "$maj.$min.$($pat + 1)" }
    }
}

function Compare-SemVer([string]$A, [string]$B) {
    $pa = (($A -replace '^[vV]', '').Trim() -split '\.') | ForEach-Object { [int]$_ }
    $pb = (($B -replace '^[vV]', '').Trim() -split '\.') | ForEach-Object { [int]$_ }
    for ($i = 0; $i -lt 3; $i++) {
        $va = if ($i -lt $pa.Count) { $pa[$i] } else { 0 }
        $vb = if ($i -lt $pb.Count) { $pb[$i] } else { 0 }
        if ($va -ne $vb) { return $va.CompareTo($vb) }
    }
    return 0
}

function Install-ReleaseHook {
    $hookDir = Split-Path -Parent $HookPath
    if (-not (Test-Path -LiteralPath $hookDir)) {
        throw "No existe $hookDir (¿repositorio Git válido?)."
    }
    $scriptRel = "deploy/publicar-release.ps1"
    $hookContent = @"
#!/bin/sh
# Gancho automático de EVA PDF: al hacer commit en código fuente abre el asistente de publicación.
CHANGED=`$(git diff-tree --no-commit-id --name-only -r HEAD)
if echo "`$CHANGED" | grep -qE '(\.py$|^static/|^templates/|^engines/|^deploy/|^updater\.py$)'; then
  echo "[EVA Release] Cambios de codigo detectados en el commit. Abriendo asistente de publicacion..."
  powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell.exe -ArgumentList '-NoExit','-NoProfile','-ExecutionPolicy','Bypass','-File','`"$RepoRoot\$($scriptRel.Replace('/','\'))`"'"
fi
"@
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($HookPath, ($hookContent -replace "`r`n", "`n"), $utf8NoBom)
    Write-Host "Hook automático instalado en: $HookPath" -ForegroundColor Green
    Write-Host "Cada vez que hagas 'git commit' en código fuente, se abrirá el asistente para generar el ZIP, pedir el enlace de MediaFire y publicar el Release."
}

function Remove-ReleaseHook {
    if (Test-Path -LiteralPath $HookPath) {
        Remove-Item -LiteralPath $HookPath -Force
        Write-Host "Hook post-commit eliminado." -ForegroundColor Yellow
    } else {
        Write-Host "No había hook post-commit instalado."
    }
}

function Sync-PortableApp([string]$TargetVer) {
    if (-not (Test-Path -LiteralPath $PortableApp)) {
        throw "No se encontró la suite portable separada en $PortableApp"
    }
    $exePath = Join-Path $PortableApp "EVA-PDF.exe"
    $needsCompile = $RebuildExe -or (-not (Test-Path -LiteralPath $exePath))
    if (-not $needsCompile -and -not $SkipRebuild) {
        $exeTime = (Get-Item -LiteralPath $exePath).LastWriteTimeUtc
        $newerPy = Get-ChildItem -LiteralPath $RepoRoot -Include "*.py", "eva-pdf.spec" -Recurse -File |
            Where-Object {
                $_.FullName -notmatch '\\(\.venv|\.venv-build|build|dist|build-release|dist-release|tests|__pycache__|EVA PORTABLE SUITE)\\' -and
                $_.LastWriteTimeUtc -gt $exeTime
            } | Select-Object -First 1
        if ($newerPy) {
            Write-Host "Detectado cambio en código Python/spec más reciente que EVA-PDF.exe: $($newerPy.Name)" -ForegroundColor Cyan
            $needsCompile = $true
        }
    }

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $savedPortableVer = $null
    $pVerPath = Join-Path $PortableApp "version.json"
    if (Test-Path -LiteralPath $pVerPath) {
        $savedPortableVer = Get-Content -LiteralPath $pVerPath -Raw -Encoding UTF8 | ConvertFrom-Json
    }

    if ($needsCompile) {
        Write-Host "`n[1/4] Recompilando EVA-PDF.exe con PyInstaller..." -ForegroundColor Cyan
        & $PythonExe -m PyInstaller --noconfirm --distpath (Join-Path $RepoRoot "dist-release") --workpath (Join-Path $RepoRoot "build-release") (Join-Path $RepoRoot "deploy\eva-pdf.spec")
        if ($LASTEXITCODE -ne 0) { throw "PyInstaller falló." }
        $null = robocopy (Join-Path $RepoRoot "dist-release\EVA-PDF") $PortableApp /MIR /R:1 /W:1 /NFL /NDL /NJH /NJS /NP
        Remove-Item -LiteralPath (Join-Path $RepoRoot "dist-release") -Recurse -Force -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath (Join-Path $RepoRoot "build-release") -Recurse -Force -ErrorAction SilentlyContinue
    } else {
        Write-Host "`n[1/4] Sincronizando archivos web/plantillas hacia $PortableApp (sin recompilar EXE)..." -ForegroundColor Cyan
        foreach ($dirName in @("static", "templates", "docs")) {
            $srcDir = Join-Path $RepoRoot $dirName
            $dstDir = Join-Path $PortableApp $dirName
            if (Test-Path -LiteralPath $srcDir) {
                $null = robocopy $srcDir $dstDir /MIR /R:1 /W:1 /NFL /NDL /NJH /NJS /NP
            }
        }
        $pDeployDir = Join-Path $PortableApp "deploy"
        New-Item -ItemType Directory -Path $pDeployDir -Force | Out-Null
        foreach ($relScript in @("deploy\install-nmt.ps1", "deploy\install-ocr.ps1")) {
            $srcScript = Join-Path $RepoRoot $relScript
            if (Test-Path -LiteralPath $srcScript) {
                Copy-Item -LiteralPath $srcScript -Destination (Join-Path $PortableApp $relScript) -Force
            }
        }
    }

    foreach ($cleanRel in @("runtime", "instance", "config\site_config.json")) {
        $p = Join-Path $PortableApp $cleanRel
        if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }
    }

    # Mantener removido eva-admin-btn dentro de la suite portable
    $pHtmlPath = Join-Path $PortableApp "templates\index.html"
    if (Test-Path -LiteralPath $pHtmlPath) {
        $html = Get-Content -LiteralPath $pHtmlPath -Raw -Encoding UTF8
        $html = $html -replace '\r?\n\s*<button[^>]*id="eva-admin-btn"[^>]*>.*?</button>', ''
        [System.IO.File]::WriteAllText($pHtmlPath, $html, $utf8NoBom)
    }

    # Actualizar versión en portable version.json preservando URLs/claves
    $baseVerObj = if ($savedPortableVer) { $savedPortableVer } else { Get-Content -LiteralPath $VersionPath -Raw -Encoding UTF8 | ConvertFrom-Json }
    $baseVerObj.app_version = $TargetVer
    [System.IO.File]::WriteAllText($pVerPath, (($baseVerObj | ConvertTo-Json -Depth 6) + "`n"), $utf8NoBom)
}

function Publish-GitHubReleaseApi([string]$Repo, [string]$Ver, [string]$Body, [string]$Token) {
    $headers = @{
        "Authorization"        = "Bearer $Token"
        "Accept"               = "application/vnd.github+json"
        "User-Agent"           = "EVA-PDF-ReleaseScript/1.0"
        "X-GitHub-Api-Version" = "2022-11-28"
    }
    $payload = @{
        tag_name         = "v$Ver"
        target_commitish = "main"
        name             = "EVA PDF Enterprise v$Ver"
        body             = $Body
        draft            = $false
        prerelease       = $false
    } | ConvertTo-Json -Depth 4

    $rel = Invoke-RestMethod -Method Post -Uri "https://api.github.com/repos/$Repo/releases" -Headers $headers -Body $payload -ContentType "application/json; charset=utf-8"
    $uploadBase = ($rel.upload_url -replace '\{.*\}$', '')
    foreach ($fileName in @("manifest.json", "SHA256SUMS.txt")) {
        $fPath = Join-Path $OutDir $fileName
        $cType = if ($fileName.EndsWith(".json")) { "application/json" } else { "text/plain" }
        $uploadUri = "${uploadBase}?name=$([Uri]::EscapeDataString($fileName))"
        $null = Invoke-RestMethod -Method Post -Uri $uploadUri -Headers $headers -InFile $fPath -ContentType $cType
    }
    return $rel.html_url
}

if ($InstallGitHook) { Install-ReleaseHook; exit 0 }
if ($UninstallGitHook) { Remove-ReleaseHook; exit 0 }

$vObj = Get-Content -LiteralPath $VersionPath -Raw -Encoding UTF8 | ConvertFrom-Json
$repoName = if ($vObj.github_repo) { [string]$vObj.github_repo } else { "Drhapso/FOLIO-PDF-ENTERPRISE" }
$localVer = [string]$vObj.app_version
$latestVer = $localVer

try {
    $ghRel = Invoke-RestMethod -Method Get -Uri "https://api.github.com/repos/$repoName/releases/latest" -Headers @{ "User-Agent" = "EVA-PDF-ReleaseScript" } -TimeoutSec 5
    $tagVer = (([string]$ghRel.tag_name) -replace '^[vV]', '').Trim()
    if ($tagVer -match '^\d+\.\d+\.\d+$' -and (Compare-SemVer $tagVer $latestVer) -gt 0) {
        $latestVer = $tagVer
    }
} catch {
    # Modo offline o sin releases aún
}

$suggestedVer = Bump-SemVer $latestVer $Bump
if (-not $Version) {
    if ($DryRun) {
        $Version = $suggestedVer
    } else {
        $inpVer = Read-Host "Versión a publicar [Enter = $suggestedVer (actual: v$latestVer)]"
        $Version = if ([string]::IsNullOrWhiteSpace($inpVer)) { $suggestedVer } else { ($inpVer.Trim() -replace '^[vV]', '') }
    }
}
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    throw "Versión semántica inválida: '$Version'. Usa formato X.Y.Z (ej. 3.2.2)."
}

if (-not $Notes) {
    $lastCommits = ""
    try {
        $lastCommits = ((git -C $RepoRoot log -n 3 --pretty=format:"- %s") -join "`n").Trim()
    } catch {}
    $defaultNotes = if ($lastCommits) { "Actualización EVA PDF Enterprise v$Version`n`n$lastCommits" } else { "Actualización EVA PDF Enterprise v$Version" }
    if ($DryRun) {
        $Notes = $defaultNotes
    } else {
        $inpNotes = Read-Host "Notas breves de la versión [Enter = usar resumen automático]"
        $Notes = if ([string]::IsNullOrWhiteSpace($inpNotes)) { $defaultNotes } else { $inpNotes.Trim() }
    }
}

Write-Host "`n=== Publicador Automático EVA PDF v$Version ===" -ForegroundColor Green
if ($DryRun) {
    Write-Host "[DryRun] Repo=$repoName | SuggestedVersion=$Version | PortableExists=$(Test-Path -LiteralPath $PortableApp) | TokenPresent=$(-not [string]::IsNullOrWhiteSpace($GitHubToken))"
    exit 0
}

Sync-PortableApp -TargetVer $Version

Write-Host "`n[2/4] Generando eva-core-win64.zip y calculando SHA-256..." -ForegroundColor Cyan
$manifestArgs = @(
    (Join-Path $RepoRoot "deploy\release_manifest.py"),
    "--output-dir", $OutDir,
    "--version", $Version,
    "--notes", $Notes
)
if ($ReuseZip) {
    $manifestArgs += "--reuse-zip"
} else {
    $manifestArgs += @("--payload-dir", $PortableApp)
}
& $PythonExe @manifestArgs
if ($LASTEXITCODE -ne 0) { throw "Falló release_manifest.py al generar el ZIP." }

$zipPath = Join-Path $OutDir "eva-core-win64.zip"
$shaLine = (Get-Content -LiteralPath (Join-Path $OutDir "SHA256SUMS.txt") -TotalCount 1)
Write-Host "ZIP generado: $zipPath" -ForegroundColor Green
Write-Host "SHA-256:      $shaLine" -ForegroundColor Yellow
Write-Host "NOTA: Sube este archivo .ZIP (NO .rar) a MediaFire para que el auto-actualizador lo extraiga correctamente." -ForegroundColor Yellow

if (-not $PackageUrl) {
    $mfFolder = [string]$vObj.portable_package_url
    if (-not $mfFolder -or $mfFolder -notmatch '^https://') {
        $mfFolder = "https://www.mediafire.com/"
    }
    Start-Process "explorer.exe" -ArgumentList "/select,`"$zipPath`""
    Start-Process $mfFolder
    Write-Host ""
    do {
        $PackageUrl = (Read-Host "Pega el nuevo enlace HTTPS de eva-core-win64.zip en MediaFire (o nube externa)").Trim()
    } while (-not ($PackageUrl -match '^https://'))
}

Write-Host "`n[3/4] Actualizando manifest.json con el nuevo enlace y reutilizando SHA-256 del ZIP..." -ForegroundColor Cyan
& $PythonExe (Join-Path $RepoRoot "deploy\release_manifest.py") `
    --reuse-zip `
    --output-dir $OutDir `
    --version $Version `
    --package-url $PackageUrl `
    --notes $Notes
if ($LASTEXITCODE -ne 0) { throw "Falló la regeneración de manifest.json." }

# Sincronizar portable_package_url (si cambió) y app_version
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$vObj.app_version = $Version
[System.IO.File]::WriteAllText($VersionPath, (($vObj | ConvertTo-Json -Depth 6) + "`n"), $utf8NoBom)

Write-Host "`n[4/4] Publicando Release v$Version en GitHub..." -ForegroundColor Cyan
if (-not [string]::IsNullOrWhiteSpace($GitHubToken)) {
    $releaseUrl = Publish-GitHubReleaseApi -Repo $repoName -Ver $Version -Body $Notes -Token $GitHubToken.Trim()
    Write-Host "¡Release v$Version publicado automáticamente en GitHub!" -ForegroundColor Green
    Write-Host "URL: $releaseUrl" -ForegroundColor Cyan
} else {
    try { Set-Clipboard -Value $Notes } catch {}
    $newReleaseUrl = "https://github.com/$repoName/releases/new?tag=v$Version&title=$([Uri]::EscapeDataString("EVA PDF Enterprise v$Version"))"
    Start-Process "explorer.exe" -ArgumentList "`"$OutDir`""
    Start-Process $newReleaseUrl
    Write-Host "No hay variable de entorno GITHUB_TOKEN configurada, así que abrí:" -ForegroundColor Yellow
    Write-Host "  1. La carpeta $OutDir (arrastra SOLO manifest.json y SHA256SUMS.txt)."
    Write-Host "  2. La página de GitHub Releases prellenada (notas copiadas al portapapeles; pega con Ctrl+V y pulsa 'Publish release')."
}
