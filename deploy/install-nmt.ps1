param(
    [string]$Languages = "all",
    [switch]$CoreOnly
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$packDir = Join-Path $root "addons\pack-nmt"
New-Item -ItemType Directory -Path $packDir -Force | Out-Null

# 1. Instalar/verificar paquetes Python requeridos por el motor neuronal CTranslate2 + SentencePiece + BPE
$venvPython = Join-Path $root ".venv\Scripts\python.exe"
$portableExe = Join-Path $root "EVA-PDF.exe"
$isPortableRuntime = (Test-Path -LiteralPath $portableExe -PathType Leaf) -and -not (Test-Path -LiteralPath $venvPython -PathType Leaf)
$pythonCmd = if (Test-Path -LiteralPath $venvPython -PathType Leaf) { $venvPython } else { "python" }

if ($isPortableRuntime) {
    Write-Host "Modo Portable detectado (runtime CTranslate2/SentencePiece embebido en EVA-PDF.exe)." -ForegroundColor Cyan
}
else {
    Write-Host "Verificando runtime Python NMT ($pythonCmd)..."
    & $pythonCmd -c "import ctranslate2, sentencepiece, subword_nmt, sacremoses" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Instalando dependencias de traduccion neuronal offline (ctranslate2, sentencepiece, subword-nmt, sacremoses)..."
        & $pythonCmd -m pip install "ctranslate2>=4.6,<5" "sentencepiece>=0.2,<1" "subword-nmt>=0.3.8,<1" "sacremoses>=0.1.1,<1"
        if ($LASTEXITCODE -ne 0) {
            throw "Error instalando dependencias Python para NMT offline."
        }
    }
}

# 2. Catalogo oficial ArgosPM (argos-net.com) para los 20 idiomas mas reconocidos (directos + pivote ingles)
$catalog = @(
    @{ Pair = "en_es"; Src = "en"; Dst = "es"; Url = "https://argos-net.com/v1/translate-en_es-1_0.argosmodel" },
    @{ Pair = "es_en"; Src = "es"; Dst = "en"; Url = "https://argos-net.com/v1/translate-es_en-1_9.argosmodel" },
    @{ Pair = "es_pt"; Src = "es"; Dst = "pt"; Url = "https://argos-net.com/v1/translate-es_pt-1_0.argosmodel" },
    @{ Pair = "pt_es"; Src = "pt"; Dst = "es"; Url = "https://argos-net.com/v1/translate-pt_es-1_0.argosmodel" },
    @{ Pair = "en_fr"; Src = "en"; Dst = "fr"; Url = "https://argos-net.com/v1/translate-en_fr-1_9.argosmodel" },
    @{ Pair = "fr_en"; Src = "fr"; Dst = "en"; Url = "https://argos-net.com/v1/translate-fr_en-1_9.argosmodel" },
    @{ Pair = "en_pt"; Src = "en"; Dst = "pt"; Url = "https://argos-net.com/v1/translate-en_pt-1_9.argosmodel" },
    @{ Pair = "pt_en"; Src = "pt"; Dst = "en"; Url = "https://argos-net.com/v1/translate-pt_en-1_9.argosmodel" },
    @{ Pair = "en_de"; Src = "en"; Dst = "de"; Url = "https://argos-net.com/v1/translate-en_de-1_3.argosmodel" },
    @{ Pair = "de_en"; Src = "de"; Dst = "en"; Url = "https://argos-net.com/v1/translate-de_en-1_3.argosmodel" },
    @{ Pair = "en_it"; Src = "en"; Dst = "it"; Url = "https://argos-net.com/v1/translate-en_it-1_0.argosmodel" },
    @{ Pair = "it_en"; Src = "it"; Dst = "en"; Url = "https://argos-net.com/v1/translate-it_en-1_0.argosmodel" },
    @{ Pair = "en_zh"; Src = "en"; Dst = "zh"; Url = "https://argos-net.com/v1/translate-en_zh-1_9.argosmodel" },
    @{ Pair = "zh_en"; Src = "zh"; Dst = "en"; Url = "https://argos-net.com/v1/translate-zh_en-1_9.argosmodel" },
    @{ Pair = "en_ja"; Src = "en"; Dst = "ja"; Url = "https://argos-net.com/v1/translate-en_ja-1_1.argosmodel" },
    @{ Pair = "ja_en"; Src = "ja"; Dst = "en"; Url = "https://argos-net.com/v1/translate-ja_en-1_1.argosmodel" },
    @{ Pair = "en_ko"; Src = "en"; Dst = "ko"; Url = "https://argos-net.com/v1/translate-en_ko-1_1.argosmodel" },
    @{ Pair = "ko_en"; Src = "ko"; Dst = "en"; Url = "https://argos-net.com/v1/translate-ko_en-1_1.argosmodel" },
    @{ Pair = "en_ru"; Src = "en"; Dst = "ru"; Url = "https://argos-net.com/v1/translate-en_ru-1_9.argosmodel" },
    @{ Pair = "ru_en"; Src = "ru"; Dst = "en"; Url = "https://argos-net.com/v1/translate-ru_en-1_9.argosmodel" },
    @{ Pair = "en_ar"; Src = "en"; Dst = "ar"; Url = "https://argos-net.com/v1/translate-en_ar-1_0.argosmodel" },
    @{ Pair = "ar_en"; Src = "ar"; Dst = "en"; Url = "https://argos-net.com/v1/translate-ar_en-1_0.argosmodel" },
    @{ Pair = "en_hi"; Src = "en"; Dst = "hi"; Url = "https://argos-net.com/v1/translate-en_hi-1_1.argosmodel" },
    @{ Pair = "hi_en"; Src = "hi"; Dst = "en"; Url = "https://argos-net.com/v1/translate-hi_en-1_1.argosmodel" },
    @{ Pair = "en_nl"; Src = "en"; Dst = "nl"; Url = "https://argos-net.com/v1/translate-en_nl-1_8.argosmodel" },
    @{ Pair = "nl_en"; Src = "nl"; Dst = "en"; Url = "https://argos-net.com/v1/translate-nl_en-1_8.argosmodel" },
    @{ Pair = "en_pl"; Src = "en"; Dst = "pl"; Url = "https://argos-net.com/v1/translate-en_pl-1_9.argosmodel" },
    @{ Pair = "pl_en"; Src = "pl"; Dst = "en"; Url = "https://argos-net.com/v1/translate-pl_en-1_9.argosmodel" },
    @{ Pair = "en_tr"; Src = "en"; Dst = "tr"; Url = "https://argos-net.com/v1/translate-en_tr-1_5.argosmodel" },
    @{ Pair = "tr_en"; Src = "tr"; Dst = "en"; Url = "https://argos-net.com/v1/translate-tr_en-1_5.argosmodel" },
    @{ Pair = "en_sv"; Src = "en"; Dst = "sv"; Url = "https://argos-net.com/v1/translate-en_sv-1_5.argosmodel" },
    @{ Pair = "sv_en"; Src = "sv"; Dst = "en"; Url = "https://argos-net.com/v1/translate-sv_en-1_5.argosmodel" },
    @{ Pair = "en_uk"; Src = "en"; Dst = "uk"; Url = "https://argos-net.com/v1/translate-en_uk-1_4.argosmodel" },
    @{ Pair = "uk_en"; Src = "uk"; Dst = "en"; Url = "https://argos-net.com/v1/translate-uk_en-1_9.argosmodel" },
    @{ Pair = "en_vi"; Src = "en"; Dst = "vi"; Url = "https://argos-net.com/v1/translate-en_vi-1_9.argosmodel" },
    @{ Pair = "vi_en"; Src = "vi"; Dst = "en"; Url = "https://argos-net.com/v1/translate-vi_en-1_9.argosmodel" },
    @{ Pair = "en_id"; Src = "en"; Dst = "id"; Url = "https://argos-net.com/v1/translate-en_id-1_9.argosmodel" },
    @{ Pair = "id_en"; Src = "id"; Dst = "en"; Url = "https://argos-net.com/v1/translate-id_en-1_9.argosmodel" },
    @{ Pair = "en_el"; Src = "en"; Dst = "el"; Url = "https://argos-net.com/v1/translate-en_el-1_9.argosmodel" },
    @{ Pair = "el_en"; Src = "el"; Dst = "en"; Url = "https://argos-net.com/v1/translate-el_en-1_9.argosmodel" }
)

if ($CoreOnly) {
    $Languages = "es,en"
}

$selectedLangs = @()
if ($Languages.Trim().ToLower() -eq "all") {
    $models = $catalog
}
else {
    $selectedLangs = ($Languages.ToLower() -split "[,;\s]+" | Where-Object { $_ -ne "" }) | Select-Object -Unique
    if ($selectedLangs.Count -eq 0) {
        throw "Debe indicar al menos un codigo de idioma o 'all'."
    }
    if ($selectedLangs -notcontains "en") {
        # Ingles actua como puente para pares sin modelo directo
        $selectedLangs += "en"
    }
    $models = @($catalog | Where-Object { ($selectedLangs -contains $_.Src) -and ($selectedLangs -contains $_.Dst) })
    if ($models.Count -eq 0) {
        throw "Ningun modelo coincide con los idiomas solicitados: $Languages"
    }
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.IO.Compression.FileSystem

foreach ($item in $models) {
    $pairDir = Join-Path $packDir $item.Pair
    $modelBin = Join-Path $pairDir "model\model.bin"
    $spTok = Join-Path $pairDir "sentencepiece.model"
    $bpeTok = Join-Path $pairDir "bpe.model"
    if ((Test-Path -LiteralPath $modelBin) -and ((Test-Path -LiteralPath $spTok) -or (Test-Path -LiteralPath $bpeTok))) {
        Write-Host "Modelo NMT existente: $($item.Pair)"
        continue
    }
    $archive = Join-Path $packDir "$($item.Pair).argosmodel"
    $stage = Join-Path $packDir "$($item.Pair).stage"
    try {
        Write-Host "Descargando modelo NMT offline ($($item.Pair))..."
        Invoke-WebRequest -UseBasicParsing -Uri $item.Url -OutFile $archive
        if ((Get-Item -LiteralPath $archive).Length -lt 15000000) {
            throw "Descarga NMT incompleta: $($item.Pair)"
        }
        if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
        New-Item -ItemType Directory -Path $stage -Force | Out-Null
        [System.IO.Compression.ZipFile]::ExtractToDirectory($archive, $stage)
        $inner = Get-ChildItem -LiteralPath $stage -Directory | Select-Object -First 1
        if (-not $inner) { throw "Archivo .argosmodel vacio: $($item.Pair)" }
        if (Test-Path -LiteralPath $pairDir) { Remove-Item -LiteralPath $pairDir -Recurse -Force }
        Move-Item -LiteralPath $inner.FullName -Destination $pairDir
        $stanzaDir = Join-Path $pairDir "stanza"
        if (Test-Path -LiteralPath $stanzaDir) { Remove-Item -LiteralPath $stanzaDir -Recurse -Force }
        if (-not ((Test-Path -LiteralPath $modelBin) -and ((Test-Path -LiteralPath $spTok) -or (Test-Path -LiteralPath $bpeTok)))) {
            throw "Estructura NMT invalida tras extraer: $($item.Pair)"
        }
        Write-Host "Modelo NMT instalado: $($item.Pair)"
    }
    finally {
        if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
        if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    }
}

$installedPairs = @()
$modelsMeta = [ordered]@{}
foreach ($dir in (Get-ChildItem -LiteralPath $packDir -Directory | Sort-Object Name)) {
    if ($dir.Name -notmatch '^[a-z]{2}_[a-z]{2}$') { continue }
    $mb = Join-Path $dir.FullName "model\model.bin"
    $sp = Join-Path $dir.FullName "sentencepiece.model"
    $bp = Join-Path $dir.FullName "bpe.model"
    if (-not (Test-Path -LiteralPath $mb)) { continue }
    $tokName = if (Test-Path -LiteralPath $sp) { "sentencepiece.model" } elseif (Test-Path -LiteralPath $bp) { "bpe.model" } else { $null }
    if (-not $tokName) { continue }
    $parts = $dir.Name -split "_"
    $installedPairs += $dir.Name
    $modelsMeta[$dir.Name] = [ordered]@{
        source_lang = $parts[0]
        target_lang = $parts[1]
        tokenizer   = $tokName
        model_bin   = "$($dir.Name)/model/model.bin"
    }
}

$caps = @("ctranslate2", "nmt_offline", "translate_layout") + $installedPairs
$manifestObj = [ordered]@{
    id           = "pack-nmt"
    name         = "EVA Neural MT Offline Pack (20 Idiomas)"
    version      = "2.0.0"
    engine       = "ctranslate2"
    capabilities = $caps
    pairs        = $installedPairs
    models       = $modelsMeta
}
$manifestJson = $manifestObj | ConvertTo-Json -Depth 6
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $packDir "manifest.json"), $manifestJson, $utf8NoBom)

if (-not $isPortableRuntime) {
    Push-Location $root
    try {
        & $pythonCmd -c "from pathlib import Path; from settings import load_settings; from engines.addons import addons_status; st = addons_status(load_settings(Path('.')), Path('.')); ready = [l['code'] for l in st['nmt_languages'] if l['nmt_ready']]; print('Estado NMT:', {'nmt_offline': st['nmt_offline'], 'direct_pairs': len(st['nmt_pairs']), 'reachable_pairs': len(st['nmt_reachable_pairs']), 'idiomas_listos': ready})"
    }
    finally {
        Pop-Location
    }
}
Write-Host "Traductor neuronal offline listo en addons\pack-nmt ($($installedPairs.Count) pares directos)."
