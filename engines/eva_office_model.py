"""Modelo estructural unificado (DOM de página) y utilidades de fidelidad Office para EVA PDF.

Implementación clean-room 100 % local inspirada en las mejores prácticas de reconstrucción
documental (modelo intermedio de documento, mapeo tipográfico explícito, tablas sin bordes,
celdas tipadas, extracción de imágenes independientes, cabeceras/pies repetidos y OCR híbrido
por regiones) sin dependencias ni binarios propietarios externos.
"""

from __future__ import annotations

import math
import re
from datetime import datetime
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pymupdf as pdf

_SUBSET_PREFIX_RE = re.compile(r"^[A-Z]{6}\+")
_DIGIT_NORM_RE = re.compile(r"\d+")
_STYLE_SUFFIX_RE = re.compile(
    r"(?:-|,)?"
    r"(BoldItalic|BoldOblique|BoldIt|Semibold|SemiBold|DemiBold|ExtraBold|Black|Light|"
    r"Medium|Regular|Roman|Italic|Oblique|MT|PS|Std|Pro)$",
    re.IGNORECASE,
)

# Tabla de mapeo tipográfico equivalente a PdfFontMapper para familias PDF -> Office local
FONT_MAPPER_TABLE: tuple[tuple[tuple[str, ...], str], ...] = (
    (("CourierNew", "Courier", "Cour", "LiberationMono", "DejaVuSansMono", "NimbusMono"), "Courier New"),
    (("Arial", "Helvetica", "Helv", "LiberationSans", "DejaVuSans", "NimbusSans", "FreeSans"), "Arial"),
    (("TimesNewRoman", "Times-Roman", "TimesRoman", "Times", "LiberationSerif", "DejaVuSerif", "NimbusRomNo9L"), "Times New Roman"),
    (("Calibri", "Carlito"), "Calibri"),
    (("Cambria", "Caladea"), "Cambria"),
    (("SegoeUI",), "Segoe UI"),
    (("Roboto",), "Roboto"),
    (("NotoSans",), "Noto Sans"),
    (("NotoSerif",), "Noto Serif"),
    (("Tahoma",), "Tahoma"),
    (("Verdana",), "Verdana"),
    (("Georgia",), "Georgia"),
    (("TrebuchetMS",), "Trebuchet MS"),
    (("Garamond",), "Garamond"),
    (("Palatino",), "Palatino Linotype"),
    (("Consolas",), "Consolas"),
)


def map_office_font(raw_font: str | None) -> str:
    """Normaliza nombres de fuente PDF (con prefijo de subconjunto o sufijos PostScript) a familias Office."""
    name = (raw_font or "Arial").strip()
    if "+" in name:
        name = _SUBSET_PREFIX_RE.sub("", name.split("+", 1)[-1]) if len(name.split("+", 1)[0]) == 6 else name.split("+")[-1]
    compact = name.replace(" ", "")
    for prefixes, family in FONT_MAPPER_TABLE:
        for prefix in prefixes:
            if compact.lower().startswith(prefix.lower()):
                return family
    cleaned = name
    for _ in range(3):
        updated = _STYLE_SUFFIX_RE.sub("", cleaned).strip("-_, ")
        if updated == cleaned or not updated:
            break
        cleaned = updated
    return cleaned or "Arial"


def stamp_eva_metadata(target: Any, *, kind: str, title: str = "") -> None:
    """Firma metadatos propios de EVA PDF Enterprise en el documento Office generado."""
    creator = "EVA PDF Enterprise"
    comments = "Generado por EVA PDF Enterprise (procesamiento 100% local)"
    if kind == "docx":
        props = target.core_properties
        props.author = creator
        props.comments = comments
        if title:
            props.title = title
    elif kind == "xlsx":
        props = target.properties
        props.creator = creator
        props.lastModifiedBy = creator
        props.description = comments
        if title:
            props.title = title
    elif kind == "pptx":
        props = target.core_properties
        props.author = creator
        props.comments = comments
        if title:
            props.title = title


def parse_typed_excel_value(raw_text: str) -> tuple[Any, str | None]:
    """Convierte texto tabular a tipos nativos Excel seguros contra inyección de fórmulas."""
    from engines.vectors_and_tables import _parse_typed_cell
    from pdf_engine import excel_text

    text = str(raw_text or "").strip()
    if not text:
        return "", None
    # Blindaje estricto contra inyección de fórmulas (=1+1, @SUM, etc.)
    if text.startswith(("=", "@")):
        return excel_text(text), None

    parsed = _parse_typed_cell(text)
    kind = parsed["type"]
    val = parsed["value"]
    if kind == "integer":
        fmt = "#,##0" if abs(int(val)) >= 1000 and ("," in text or "." in text or " " in text) else "0"
        return int(val), fmt
    if kind == "float":
        return float(val), "#,##0.00"
    if kind == "percent":
        return float(val), "0.00%"
    if kind == "currency":
        sym = (parsed.get("currency") or "$").replace('"', "")
        return float(val), f'"{sym}" #,##0.00'
    if kind == "date":
        try:
            dt = datetime.strptime(str(val), "%Y-%m-%d").date()
            return dt, "yyyy-mm-dd"
        except ValueError:
            pass
    return excel_text(raw_text), None


def _convert_borderless_to_office_table(tbl: dict) -> dict | None:
    """Adapta una tabla sin bordes de vectors_and_tables al esquema geométrico de office_export."""
    rows = tbl.get("rows") or []
    if len(rows) < 2:
        return None
    col_count = len(rows[0])
    if col_count < 2 or any(len(r) != col_count for r in rows):
        return None

    non_empty = sum(1 for r in rows for c in r if (c.get("text") or "").strip())
    if non_empty < max(4, math.ceil(len(rows) * col_count * 0.45)):
        return None

    # Evitar agrupar líneas muy separadas verticalmente (p. ej. encabezado vs pie)
    row_ys = [
        (min(c["bbox"][1] for c in r), max(c["bbox"][3] for c in r))
        for r in rows
    ]
    for prev_pair, cur_pair in zip(row_ys, row_ys[1:]):
        if cur_pair[0] - prev_pair[1] > 42.0:
            return None

    min_x, min_y, max_x, max_y = tbl["bbox"]
    xs: list[float] = [round(float(min_x), 2)]
    for col in range(1, col_count):
        col_x0 = min(float(r[col]["bbox"][0]) for r in rows)
        prev_x1 = max(float(r[col - 1]["bbox"][2]) for r in rows)
        split_x = round(max(xs[-1] + 4.0, (prev_x1 + col_x0) / 2.0), 2)
        xs.append(split_x)
    xs.append(round(max(xs[-1] + 8.0, float(max_x)), 2))

    ys: list[float] = [round(float(row_ys[0][0]) - 1.0, 2)]
    for prev_pair, cur_pair in zip(row_ys, row_ys[1:]):
        mid_y = round(max(ys[-1] + 4.0, (prev_pair[1] + cur_pair[0]) / 2.0), 2)
        ys.append(mid_y)
    ys.append(round(max(ys[-1] + 6.0, float(row_ys[-1][1]) + 1.0), 2))
    if any(b - a <= 0.5 for a, b in zip(xs, xs[1:])) or any(b - a <= 0.5 for a, b in zip(ys, ys[1:])):
        return None

    cells: list[tuple[int, int, int, int, tuple[float, float, float, float]]] = []
    for r_idx in range(len(rows)):
        for c_idx in range(col_count):
            rect = (xs[c_idx], ys[r_idx], xs[c_idx + 1], ys[r_idx + 1])
            cells.append((r_idx, c_idx, r_idx, c_idx, rect))

    return {
        "bbox": (xs[0], ys[0], xs[-1], ys[-1]),
        "xs": xs,
        "ys": ys,
        "cells": cells,
        "mode": "borderless",
    }


def detect_native_borderless_tables(page: pdf.Page, ruled_tables: list[dict]) -> list[dict]:
    """Detecta tablas nativas sin bordes fuera de las tablas ya encontradas por líneas rectas."""
    from engines.vectors_and_tables import _detect_borderless_tables

    ruled_boxes = [pdf.Rect(t["bbox"]) for t in ruled_tables]
    raw_tables = _detect_borderless_tables(page, ruled_boxes)
    out: list[dict] = []
    for tbl in raw_tables:
        converted = _convert_borderless_to_office_table(tbl)
        if converted is not None:
            # Verificar que no solape con tablas ya aceptadas
            rect = pdf.Rect(converted["bbox"])
            if not any(rect.intersects(rb) for rb in ruled_boxes):
                out.append(converted)
                ruled_boxes.append(rect)
    return out


def extract_independent_images(page: pdf.Page, config: dict) -> list[dict]:
    """Extrae imágenes raster embebidas independientes (excluyendo fondos de página completa)."""
    from pdf_engine import ProcessingError

    page_area = max(1.0, float(page.rect.get_area()))
    max_pixels = int(config.get("max_render_pixels", 16_000_000))
    extracted: list[dict] = []
    seen_rects: list[pdf.Rect] = []
    for info in page.get_image_info(xrefs=True):
        rect = pdf.Rect(info["bbox"]) & page.rect
        if rect.is_empty or rect.width < 8.0 or rect.height < 8.0:
            continue
        if rect.get_area() >= page_area * 0.85:
            continue
        if any((rect & prev).get_area() > rect.get_area() * 0.85 for prev in seen_rects):
            continue
        est_px = math.ceil(rect.width * (144.0 / 72.0)) * math.ceil(rect.height * (144.0 / 72.0))
        eff_dpi = 144
        if est_px > max_pixels:
            eff_dpi = max(36, int(144.0 * math.sqrt((max_pixels * 0.96) / max(1, est_px))))
            if math.ceil(rect.width * (eff_dpi / 72.0)) * math.ceil(rect.height * (eff_dpi / 72.0)) > max_pixels:
                raise ProcessingError("Imagen embebida demasiado grande para exportar.")
        pix = page.get_pixmap(clip=rect, dpi=eff_dpi, colorspace=pdf.csRGB, alpha=False)
        if pix.width <= 0 or pix.height <= 0:
            continue
        png_bytes = pix.tobytes("png")
        extracted.append({
            "bbox": (float(rect.x0), float(rect.y0), float(rect.x1), float(rect.y1)),
            "png_bytes": png_bytes,
            "xref": int(info.get("xref") or 0),
        })
        seen_rects.append(rect)
    return extracted


def detect_mixed_scan_regions(page: pdf.Page, lines: list[dict]) -> list[pdf.Rect]:
    """Identifica regiones grandes de imagen sin texto vectorial superpuesto en páginas híbridas."""
    page_area = max(1.0, float(page.rect.get_area()))
    regions: list[pdf.Rect] = []
    for info in page.get_image_info():
        rect = pdf.Rect(info["bbox"]) & page.rect
        if rect.is_empty or rect.width < 100.0 or rect.height < 60.0:
            continue
        if rect.get_area() < page_area * 0.20 or rect.get_area() > page_area * 0.98:
            continue
        # Contar spans vectoriales que caen dentro de la región raster
        inside_spans = 0
        for line in lines:
            for sp in line.get("spans", []):
                sb = pdf.Rect(sp["bbox"])
                if rect.contains((sb.tl + sb.br) / 2):
                    inside_spans += 1
        if inside_spans < 2 and not any((rect & r).get_area() > rect.get_area() * 0.8 for r in regions):
            regions.append(rect)
    return regions


def _translate_box(box: tuple[float, float, float, float] | list[float], dx: float, dy: float) -> tuple[float, float, float, float]:
    return (round(float(box[0]) + dx, 2), round(float(box[1]) + dy, 2),
            round(float(box[2]) + dx, 2), round(float(box[3]) + dy, 2))


def extract_mixed_region_content(
    page: pdf.Page,
    region_rect: pdf.Rect,
    dpi: int,
    config: dict,
    root: Path,
    *,
    preprocess: str = "auto",
    vectorize_tables: bool = True,
    vectorize_diagrams: bool = True,
    ocr_mode: str = "auto",
) -> dict[str, Any] | None:
    """Ejecuta reconstrucción local OCR+tablas+diagramas sobre una región raster de página mixta."""
    from engines.scan_office_bridge import _analyze_bgr_region

    rw, rh = float(region_rect.width), float(region_rect.height)
    max_working = min(int(config.get("max_render_pixels", 60_000_000)), 4_500_000)
    est_px = math.ceil(rw * dpi / 72.0) * math.ceil(rh * dpi / 72.0)
    eff_dpi = dpi
    if est_px > max_working:
        eff_dpi = max(110, int(dpi * math.sqrt(max_working / max(1, est_px))))

    pix = page.get_pixmap(clip=region_rect, dpi=eff_dpi, colorspace=pdf.csRGB, alpha=False)
    if pix.width <= 0 or pix.height <= 0:
        return None
    raw_rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3).copy()
    bgr = cv2.cvtColor(raw_rgb, cv2.COLOR_RGB2BGR)
    res = _analyze_bgr_region(
        bgr,
        rw,
        rh,
        config,
        root,
        page=None,
        preprocess=preprocess,
        vectorize_tables=vectorize_tables,
        vectorize_diagrams=vectorize_diagrams,
        ocr_mode=ocr_mode,
    )
    dx, dy = float(region_rect.x0), float(region_rect.y0)
    for ln in res.get("lines", []):
        ln["bbox"] = _translate_box(ln["bbox"], dx, dy)
        for sp in ln.get("spans", []):
            sp["bbox"] = _translate_box(sp["bbox"], dx, dy)
            if "origin" in sp:
                sp["origin"] = (sp["origin"][0] + dx, sp["origin"][1] + dy)
    for tbl in res.get("tables", []):
        tbl["bbox"] = _translate_box(tbl["bbox"], dx, dy)
        tbl["xs"] = [round(x + dx, 2) for x in tbl["xs"]]
        tbl["ys"] = [round(y + dy, 2) for y in tbl["ys"]]
        tbl["cells"] = [(r, c, er, ec, _translate_box(crect, dx, dy)) for r, c, er, ec, crect in tbl["cells"]]
    for para in res.get("paragraphs", []):
        para["bbox"] = _translate_box(para["bbox"], dx, dy)
    for sh in res.get("diagrams", []):
        sh["bbox"] = _translate_box(sh["bbox"], dx, dy)
        for el in sh.get("embedded_lines", []):
            el["bbox"] = _translate_box(el["bbox"], dx, dy)
            for sp in el.get("spans", []):
                sp["bbox"] = _translate_box(sp["bbox"], dx, dy)
    return res


def detect_repeated_headers_footers(pages_models: list[dict]) -> dict[str, Any]:
    """Identifica encabezados y pies de página repetidos en documentos multipágina (>= 2 páginas)."""
    if len(pages_models) < 2:
        return {"header_lines": set(), "footer_lines": set(), "header_sample": None, "footer_sample": None}

    header_buckets: dict[str, list[tuple[int, int, dict]]] = {}
    footer_buckets: dict[str, list[tuple[int, int, dict]]] = {}
    for p_idx, model in enumerate(pages_models):
        ph = max(1.0, float(model.get("height_pt", 792.0)))
        for l_idx, ln in enumerate(model.get("lines", [])):
            text = " ".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()
            if not text or len(text) > 140:
                continue
            y0, y1 = ln["bbox"][1], ln["bbox"][3]
            norm = _DIGIT_NORM_RE.sub("#", text).strip()
            if y1 <= ph * 0.12:
                header_buckets.setdefault(norm, []).append((p_idx, l_idx, ln))
            elif y0 >= ph * 0.88:
                footer_buckets.setdefault(norm, []).append((p_idx, l_idx, ln))

    min_pages = max(2, math.ceil(len(pages_models) * 0.6))
    header_lines: set[tuple[int, int]] = set()
    footer_lines: set[tuple[int, int]] = set()
    header_samples: list[dict] = []
    footer_samples: list[dict] = []

    for items in header_buckets.values():
        distinct = {p for p, _, _ in items}
        if len(distinct) >= min_pages:
            for p_idx, l_idx, _ in items:
                header_lines.add((p_idx, l_idx))
            header_samples.append(items[0][2])

    for items in footer_buckets.values():
        distinct = {p for p, _, _ in items}
        if len(distinct) >= min_pages:
            for p_idx, l_idx, _ in items:
                footer_lines.add((p_idx, l_idx))
            footer_samples.append(items[0][2])

    return {
        "header_lines": header_lines,
        "footer_lines": footer_lines,
        "header_sample": header_samples or None,
        "footer_sample": footer_samples or None,
    }


def group_native_paragraphs(lines: list[dict], tables: list[dict], page_width: float) -> list[dict]:
    """Agrupa líneas horizontales fuera de tablas en párrafos ordenados por lectura multi-columna."""
    from engines.scan_office_bridge import _group_paragraphs

    horiz = [ln for ln in lines if tuple(ln.get("dir", (1.0, 0.0))) == (1.0, 0.0)]
    exclude = [pdf.Rect(t["bbox"]) for t in tables]
    return _group_paragraphs(horiz, exclude, page_width)
