param(
    [string]$Languages = "spa,eng"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$models = Join-Path $root "models"
New-Item -ItemType Directory -Path $models -Force | Out-Null
$revision = "65727574dfcd264acbb0c3e07860e4e9e9b22185"
$pinnedHashes = @{
    spa = "6F2E04D02774A18F01BED44B1111F2CD7F3BA7AC9DC4373CD3F898A40EA6B464"
    eng = "7D4322BD2A7749724879683FC3912CB542F19906C83BCC1A52132556427170B2"
}
$supported20 = @(
    "spa", "eng", "fra", "por", "deu", "ita", "chi_sim", "jpn", "kor",
    "rus", "ara", "hin", "nld", "pol", "tur", "swe", "ukr", "vie", "ind", "ell"
)
$isoToTess = @{
    es = "spa"; en = "eng"; fr = "fra"; pt = "por"; de = "deu"; it = "ita"
    zh = "chi_sim"; ja = "jpn"; ko = "kor"; ru = "rus"; ar = "ara"; hi = "hin"
    nl = "nld"; pl = "pol"; tr = "tur"; sv = "swe"; uk = "ukr"; vi = "vie"; id = "ind"; el = "ell"
}

if ($Languages.Trim().ToLower() -eq "all") {
    $selected = $supported20
}
else {
    $selected = @()
    foreach ($tok in ($Languages.ToLower() -split "[,;\s]+" | Where-Object { $_ -ne "" })) {
        $code = if ($isoToTess.ContainsKey($tok)) { $isoToTess[$tok] } else { $tok }
        if ($supported20 -notcontains $code) {
            throw "Idioma OCR no soportado en el catalogo de 20 idiomas: $tok"
        }
        if ($selected -notcontains $code) { $selected += $code }
    }
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
foreach ($language in $selected) {
    $destination = Join-Path $models "$language.traineddata"
    if (Test-Path -LiteralPath $destination) {
        if ($pinnedHashes.ContainsKey($language) -and ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash -ne $pinnedHashes[$language])) {
            throw "Modelo existente no coincide con la revision fijada: $language"
        }
        Write-Host "Modelo existente: $language"
        continue
    }
    $temporary = Join-Path $models "$language.download"
    try {
        Write-Host "Descargando modelo OCR ($language)..."
        Invoke-WebRequest -UseBasicParsing -Uri "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/$revision/$language.traineddata" -OutFile $temporary
        if ((Get-Item -LiteralPath $temporary).Length -lt 100000) {
            throw "Descarga OCR incompleta: $language"
        }
        if ($pinnedHashes.ContainsKey($language) -and ((Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash -ne $pinnedHashes[$language])) {
            throw "Verificacion SHA256 fallida: $language"
        }
        Move-Item -LiteralPath $temporary -Destination $destination
        Write-Host "Modelo instalado: $language"
        Get-FileHash -LiteralPath $destination -Algorithm SHA256 | Select-Object Hash
    }
    finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
    }
}
Write-Host "OCR listo ($($selected -join ', ')). Los documentos nunca se envian a Internet."
