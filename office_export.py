from __future__ import annotations

import io
import math
import re
from pathlib import Path

import pymupdf as pdf

_BULLET_RE = re.compile(r"^([•\-\*\u00b7\u2022\u25cf\u25aa\u25cb]|\(?\d+[\.\)]|\(?[a-zA-Z][\.\)])\s+(.*)$")


def _safe_font_size(span: dict, default: float = 10.0) -> float:
    """Normaliza tamaños tipográficos PDF para evitar divisiones por cero o errores de OOXML."""
    raw = span.get("size", default)
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(val) or val <= 0.0:
        return default
    return max(0.5, val)


def _add_safe_text_redactions(backdrop: pdf.Page, lines: list[dict]) -> None:
    """Agrega anotaciones de redacción solo para cajas válidas no degeneradas dentro de la página."""
    page_rect = backdrop.rect
    for line in lines:
        for span in line.get("spans", []):
            raw_bbox = span.get("bbox")
            if not raw_bbox or len(raw_bbox) != 4:
                continue
            r = pdf.Rect(raw_bbox) & page_rect
            if not r.is_empty and r.width > 0.2 and r.height > 0.2:
                backdrop.add_redact_annot(r, fill=False)


def contains(rect, bbox) -> bool:
    box = pdf.Rect(bbox)
    return pdf.Rect(rect).contains((box.tl + box.br) / 2)


def straight_path(drawing: dict) -> bool:
    for item in drawing["items"]:
        if item[0] == "c" or (item[0] == "qu" and not item[1].is_rectangular):
            return False
        if item[0] == "l" and abs(item[1].x - item[2].x) > 0.5 and abs(item[1].y - item[2].y) > 0.5:
            return False
    return True


def font_name(span: dict) -> str:
    from engines.eva_office_model import map_office_font

    return map_office_font(span.get("font", "Arial"))


def rgb(span: dict) -> str:
    return f'{span.get("color", 0) & 0xFFFFFF:06X}'


def lines_in(lines: list[dict], rect) -> list[dict]:
    return [
        {**line, "spans": [span for span in line["spans"] if contains(rect, span["bbox"])]}
        for line in lines if any(contains(rect, span["bbox"]) for span in line["spans"])
    ]


def page_layout(page: pdf.Page, config: dict, *, detect_borderless: bool = True) -> dict:
    from engines.eva_office_model import detect_native_borderless_tables
    from pdf_engine import render

    visible = [trace["bbox"] for trace in page.get_texttrace()
               if trace["type"] != 3 and trace.get("opacity", 1) > 0]
    if page.rotation or not visible:
        return {"fallback": True, "image": render(page, 144, config).tobytes("png")}
    blocks = page.get_text("rawdict", flags=pdf.TEXTFLAGS_DICT & ~pdf.TEXT_PRESERVE_IMAGES)["blocks"]
    lines = []
    for block in blocks:
        for line in block.get("lines", []):
            for span in line["spans"]:
                span["text"] = "".join(char["c"] for char in span.get("chars", []))
            spans = [span for span in line["spans"] if span["text"].strip()
                     and span.get("alpha", 255) > 0
                     and any(contains(rect, span["bbox"]) for rect in visible)]
            if spans:
                lines.append({**line, "spans": spans})
    # Table objects must be consumed before loading another page.
    # Table rules are straight; curves and diagonals (watermarks, signatures) must not split grids.
    finder = page.find_tables(paths=[drawing for drawing in page.get_drawings() if straight_path(drawing)])
    tables = []
    for table in finder.tables:
        cells = [rect for row in table.rows for rect in row.cells if rect]
        xs = sorted({round(rect[i], 2) for rect in cells for i in (0, 2)})
        ys = sorted({round(rect[i], 2) for rect in cells for i in (1, 3)})
        if len(xs) < 2 or len(ys) < 2:
            continue
        grid = []
        for rect in cells:
            x0, y0, x1, y1 = (round(value, 2) for value in rect)
            grid.append((ys.index(y0), xs.index(x0), ys.index(y1) - 1, xs.index(x1) - 1, rect))
        tables.append({"bbox": table.bbox, "xs": xs, "ys": ys, "cells": grid, "mode": "ruled"})
    if detect_borderless:
        for b_tbl in detect_native_borderless_tables(page, tables):
            if len(b_tbl["xs"]) <= 64:
                tables.append(b_tbl)
    visuals = []
    for info in page.get_image_info():
        rect = pdf.Rect(info["bbox"]) & page.rect
        if not rect.is_empty:
            visuals.append(tuple(rect))
    for rect in page.cluster_drawings():
        if not any(pdf.Rect(table["bbox"]).contains(rect) for table in tables):
            if rect.width > 2 and rect.height > 2 and not any(pdf.Rect(box).contains(rect) for box in visuals):
                visuals.append(tuple(rect & page.rect))
    for line in lines:
        if tuple(line["dir"]) != (1.0, 0.0) and not any(
            pdf.Rect(box).contains(pdf.Rect(line["bbox"])) for box in visuals
        ):
            visuals.append(line["bbox"])
    return {"fallback": False, "lines": lines, "tables": tables, "visuals": visuals}


def crop_png(page: pdf.Page, rect, config: dict) -> bytes:
    from pdf_engine import ProcessingError

    box = pdf.Rect(rect)
    if box.width * box.height * 4 > config["max_render_pixels"]:
        raise ProcessingError("Grafico demasiado grande para exportar. Procese una pagina mas pequena.")
    return page.get_pixmap(clip=box, dpi=144, colorspace=pdf.csRGB, alpha=False).tobytes("png")


def cell_fill(drawings: list[dict], rect) -> str:
    center = (pdf.Rect(rect).tl + pdf.Rect(rect).br) / 2
    color = "FFFFFF"
    for drawing in drawings:
        fill = drawing.get("fill")
        if fill and len(fill) == 3 and drawing.get("fill_opacity", 1) == 1 and drawing["rect"].contains(center):
            color = "".join(f"{max(0, min(255, round(channel * 255))):02X}" for channel in fill)
    return color


def metric_font(span: dict):
    """Return a built-in font with metrics compatible with the PDF font, when known."""
    family = font_name(span)
    base = {"Arial": "he", "Times New Roman": "ti", "Courier New": "co"}.get(family)
    base = base or next((code for prefix, code in (("Helvetica", "he"), ("Times", "ti"), ("Courier", "co"))
                         if family.startswith(prefix)), None)
    if not base:
        return None
    fonts = {"he": ("helv", "hebo", "heit", "hebi"), "ti": ("tiro", "tibo", "tiit", "tibi"),
             "co": ("cour", "cobo", "coit", "cobi")}
    return pdf.Font(fonts[base][bool(span["flags"] & 16) + 2 * bool(span["flags"] & 2)])


def word_tracking(run, span: dict, text: str, size: float, target: float) -> float:
    """Match a PDF word or gap width despite Word's half-point sizes; return the width Word will use."""
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    font = metric_font(span)
    if not font or not text:
        return target
    natural = font.text_length(text, fontsize=size)
    # Word stores character spacing in whole twips and caps it at 1584 twips per character.
    limit = 79.2 if text.isspace() else size * 0.5
    twips = round(max(-size * 0.2, min(limit, (target - natural) / len(text))) * 20)
    if twips:
        spacing = OxmlElement("w:spacing")
        spacing.set(qn("w:val"), str(twips))
        run._r.get_or_add_rPr().append(spacing)
    return natural + twips * len(text) / 20


def word_line_box(spans: list[dict]) -> tuple[float, float, float, float]:
    """Return the line box Word uses: baseline from the PDF, ascent/descent from the substituted font."""
    metrics = {"he": (0.905, 0.212), "ti": (0.891, 0.216), "co": (0.833, 0.300)}
    x0 = min(span["bbox"][0] for span in spans)
    x1 = max(span["bbox"][2] for span in spans)
    baseline = max(span["origin"][1] for span in spans) if all("origin" in span for span in spans) else None
    if baseline is None:
        return x0, min(span["bbox"][1] for span in spans), x1, max(span["bbox"][3] for span in spans)
    ascent = descent = 0.0
    for span in spans:
        font = metric_font(span)
        size = max(0.5, round(_safe_font_size(span) * 2) / 2)
        up, down = metrics[font.name[:2].lower()] if font and font.name[:2].lower() in metrics else (
            (baseline - span["bbox"][1]) / size, (span["bbox"][3] - baseline) / size)
        ascent, descent = max(ascent, up * size), max(descent, down * size)
    return x0, baseline - ascent, x1, baseline + descent


def word_segments(span: dict) -> list[tuple[str, float, float, bool]]:
    """Split a span into words with exact PDF positions and whether whitespace precedes each word."""
    from pdf_engine import clean_text

    if span.get("words"):
        segments = []
        for i, w in enumerate(span["words"]):
            txt = clean_text(w.get("text", "")).strip()
            if txt:
                wb = w.get("bbox", span["bbox"])
                segments.append((txt, float(wb[0]), float(wb[2]), i > 0))
        if segments:
            return segments

    if not span.get("chars"):
        txt = clean_text(span.get("text", "")).strip()
        parts = txt.split()
        if len(parts) > 1:
            total_chars = max(1, sum(len(p) for p in parts))
            span_w = max(1.0, span["bbox"][2] - span["bbox"][0])
            cur_x = span["bbox"][0]
            segs = []
            for i, p in enumerate(parts):
                pw = span_w * (len(p) / total_chars)
                segs.append((p, cur_x, cur_x + pw, i > 0))
                cur_x += pw + (span_w * 0.04 / max(1, len(parts) - 1))
            return segs
        return [(clean_text(span["text"]).strip(), span["bbox"][0], span["bbox"][2], span["text"][:1].isspace())]
    segments, word, start, end, spaced = [], "", 0.0, 0.0, False
    for char in span["chars"]:
        if char["c"].isspace():
            if word:
                segments.append((clean_text(word), start, end, spaced))
                word = ""
            spaced = True
            continue
        if not word:
            start = char["bbox"][0]
        word += char["c"]
        end = char["bbox"][2]
    if word:
        segments.append((clean_text(word), start, end, spaced))
    return [segment for i, segment in enumerate(segments) if segment[0] or i == 0]


def docx_runs(paragraph, lines: list[dict], line_origin_x: float | None = None, allow_leading_space: bool = True) -> None:
    import math
    from docx.shared import Pt, RGBColor

    def styled(text: str, span: dict, target: float) -> float:
        if text == " ":
            text = " " * max(1, math.ceil(target / 70))
        run = paragraph.add_run(text)
        size = max(0.5, round(_safe_font_size(span) * 2) / 2)
        font = metric_font(span)
        if text.isspace() and font:
            # Renderers may ignore negative spacing on spaces; a smaller space keeps tight gaps exact.
            unit = font.text_length(" ", fontsize=1)
            size = min(size, max(1.0, math.floor(target / len(text) / unit * 2) / 2))
        run.font.name = font_name(span)
        run.font.size = Pt(size)
        flags = int(span.get("flags", 0))
        run.font.bold = bool(flags & 16)
        run.font.italic = bool(flags & 2)
        run.font.superscript = bool(flags & 1)
        run.font.color.rgb = RGBColor.from_string(rgb(span))
        return word_tracking(run, span, text, size, target)

    for index, line in enumerate(lines):
        if index:
            paragraph.add_run().add_break()
        cursor = previous = None
        # Gaps are measured from Word's emitted position so rounding never accumulates.
        position = line_origin_x if line_origin_x is not None else min(span["bbox"][0] for span in line["spans"])
        for span in line["spans"]:
            for order, (text, x0, x1, spaced) in enumerate(word_segments(span)):
                if not text:
                    continue
                spaced = spaced or (not order and cursor is not None and x0 - cursor > 1)
                if (cursor is None and allow_leading_space and x0 - position > 0.5) or (cursor is not None and spaced):
                    position += styled(" ", previous or span, max(0.0, x0 - position))
                position += styled(text, span, x1 - x0)
                cursor, previous = x1, span


def word_background(paragraph, image: bytes, width: float, height: float) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt

    inline = paragraph.add_run().add_picture(io.BytesIO(image), width=Pt(width), height=Pt(height))._inline
    anchor = OxmlElement("wp:anchor")
    for key, value in {"distT": "0", "distB": "0", "distL": "0", "distR": "0",
                       "simplePos": "0", "relativeHeight": "0", "behindDoc": "1",
                       "locked": "0", "layoutInCell": "1", "allowOverlap": "1"}.items():
        anchor.set(key, value)
    simple = OxmlElement("wp:simplePos")
    simple.set("x", "0")
    simple.set("y", "0")
    anchor.append(simple)
    for axis in ("H", "V"):
        position = OxmlElement(f"wp:position{axis}")
        position.set("relativeFrom", "page")
        offset = OxmlElement("wp:posOffset")
        offset.text = "0"
        position.append(offset)
        anchor.append(position)
    anchor.append(inline.find(qn("wp:extent")))
    anchor.append(OxmlElement("wp:wrapNone"))
    for tag in ("wp:docPr", "wp:cNvGraphicFramePr", "a:graphic"):
        anchor.append(inline.find(qn(tag)))
    inline.getparent().replace(inline, anchor)


def word_frame(paragraph, bbox, page_width: float, frame_width: float | None = None, line_height: float | None = None) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt

    x0, y0, x1, y1 = bbox
    x0 = max(0.0, float(x0)) if math.isfinite(x0) else 0.0
    y0 = max(0.0, float(y0)) if math.isfinite(y0) else 0.0
    y1 = max(y0 + 1.0, float(y1)) if math.isfinite(y1) else y0 + 10.0
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    lh = (y1 - y0) if line_height is None else float(line_height)
    if not math.isfinite(lh):
        lh = y1 - y0
    paragraph.paragraph_format.line_spacing = Pt(max(1.0, lh))
    frame = OxmlElement("w:framePr")
    fw = (page_width - x0) if frame_width is None else float(frame_width)
    fw = min(max(1.0, fw if math.isfinite(fw) else 10.0), max(1.0, page_width - x0))
    for key, value in {
        "x": str(round(x0 * 20)), "y": str(round(y0 * 20)),
        "w": str(round(fw * 20)),
        "hAnchor": "page", "vAnchor": "page", "wrap": "none",
    }.items():
        frame.set(qn("w:" + key), value)
    paragraph._p.get_or_add_pPr().append(frame)


def _topological_sort_blocks(items: list[dict], page_width: float) -> list[dict]:
    """Orden de lectura topologico XY-Cut recursivo para bloques (parrafos, tablas, lineas)."""
    if len(items) <= 1:
        return items
    pw = max(1.0, float(page_width))
    mid_candidates = [pw * r for r in (0.50, 0.33, 0.67, 0.40, 0.60)]
    best = None
    for split_x in mid_candidates:
        left = [b for b in items if b["bbox"][2] <= split_x + 12.0]
        right = [b for b in items if b["bbox"][0] >= split_x - 12.0]
        spanning = [b for b in items if b not in left and b not in right]
        if len(left) >= 1 and len(right) >= 1 and (len(left) + len(right)) > len(spanning) * 0.8:
            top_y = min((b["bbox"][1] for b in left + right), default=0.0)
            bot_y = max((b["bbox"][3] for b in left + right), default=pw)
            top_span = [b for b in spanning if b["bbox"][1] < top_y + 8.0]
            bot_span = [b for b in spanning if b["bbox"][3] > bot_y - 8.0]
            mid_span = [b for b in spanning if b not in top_span and b not in bot_span]
            if len(mid_span) <= max(1, len(items) // 10):
                best = (split_x, left, right, top_span, bot_span, mid_span)
                break
    if best:
        split_x, left, right, top_span, bot_span, mid_span = best
        sorted_top = sorted(top_span, key=lambda b: (b["bbox"][1], b["bbox"][0]))
        sorted_bot = sorted(bot_span, key=lambda b: (b["bbox"][1], b["bbox"][0]))
        sorted_mid = sorted(mid_span, key=lambda b: (b["bbox"][1], b["bbox"][0]))
        sorted_left = _topological_sort_blocks(left, split_x)
        sorted_right = _topological_sort_blocks(right, pw - split_x)
        return sorted_top + sorted_left + sorted_right + sorted_mid + sorted_bot
    return sorted(items, key=lambda b: (round(b["bbox"][1] / 6.0), b["bbox"][0]))


def word_table(result, content: dict, lines: list[dict], *, drawings: list[dict] | None = None,
               show_borders: bool = False, floating: bool = True) -> None:
    from docx.enum.table import WD_ROW_HEIGHT_RULE
    from docx.oxml import OxmlElement, parse_xml
    from docx.oxml.ns import nsdecls, qn
    from docx.shared import Pt

    xs, ys = content.get("xs", []), content.get("ys", [])
    num_rows, num_cols = len(ys) - 1, len(xs) - 1
    if num_rows <= 0 or num_cols <= 0:
        return
    table = result.add_table(rows=num_rows, cols=num_cols)
    table.autofit = False
    properties = table._tbl.tblPr
    # Mantener orden OOXML valido en tblPr: tblpPr antes que tblW/tblBorders/tblLayout/tblCellMar/tblLook
    if floating:
        position = OxmlElement("w:tblpPr")
        for key, value in {
            "horzAnchor": "page", "vertAnchor": "page",
            "tblpX": str(round(xs[0] * 20)), "tblpY": str(round(ys[0] * 20)),
            "leftFromText": "0", "rightFromText": "0", "topFromText": "0", "bottomFromText": "0",
        }.items():
            position.set(qn("w:" + key), value)
        properties.insert(0, position)
    margins = OxmlElement("w:tblCellMar")
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right"):
        margin = OxmlElement("w:" + edge)
        margin.set(qn("w:w"), "0")
        margin.set(qn("w:type"), "dxa")
        margins.append(margin)
    border_val = "single" if (show_borders and content.get("mode") != "borderless") else "nil"
    border_color = content.get("border_rgb", "444444")
    if len(border_color) != 6:
        border_color = "444444"
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = OxmlElement("w:" + edge)
        border.set(qn("w:val"), border_val)
        if border_val == "single":
            border.set(qn("w:sz"), "4")
            border.set(qn("w:space"), "0")
            border.set(qn("w:color"), border_color)
        borders.append(border)
    tbl_look = properties.find(qn("w:tblLook"))
    if tbl_look is not None:
        look_idx = list(properties).index(tbl_look)
        properties.insert(look_idx, borders)
        properties.insert(look_idx + 1, margins)
    else:
        properties.append(borders)
        properties.append(margins)
    for column, width in zip(table.columns, [b - a for a, b in zip(xs, xs[1:])]):
        column.width = Pt(max(1.0, float(width)))
    fills_map = content.get("fills", {})
    occupied: set[tuple[int, int]] = set()
    for row, start, end_row, end_col, rect in content.get("cells", []):
        if not (0 <= row <= end_row < num_rows and 0 <= start <= end_col < num_cols):
            continue
        span_coords = [(r, c) for r in range(row, end_row + 1) for c in range(start, end_col + 1)]
        if any(coord in occupied for coord in span_coords):
            continue
        occupied.update(span_coords)
        cell = table.cell(row, start)
        if end_row != row or end_col != start:
            cell = cell.merge(table.cell(end_row, end_col))
        cell.width = Pt(max(1.0, float(rect[2] - rect[0])))
        fill_hex = fills_map.get((row, start))
        if fill_hex is None and drawings:
            sampled = cell_fill(drawings, rect)
            if sampled != "FFFFFF":
                fill_hex = sampled
        if fill_hex and len(str(fill_hex)) == 6:
            cell._tc.get_or_add_tcPr().append(
                parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
            )
        cell_lines = sorted(lines_in(lines, rect), key=lambda line: (line["bbox"][1], line["bbox"][0]))
        bottom = rect[1]
        emitted = 0
        for line in cell_lines:
            if not line.get("spans"):
                continue
            paragraph = cell.paragraphs[0] if not emitted else cell.add_paragraph()
            emitted += 1
            box = pdf.Rect(word_line_box(line["spans"]))
            paragraph.paragraph_format.space_before = Pt(max(0.0, box.y0 - bottom))
            paragraph.paragraph_format.space_after = Pt(0)
            first_x0 = pdf.Rect(line["spans"][0]["bbox"]).x0
            text_width = max(
                pdf.Rect(span["bbox"]).x1 - (len(span["text"]) - len(span["text"].rstrip())) * _safe_font_size(span) * 0.28
                for span in line["spans"]
            ) - first_x0
            paragraph.paragraph_format.left_indent = Pt(max(0.0, min(box.x0 - rect[0], rect[2] - rect[0] - text_width - 1)))
            paragraph.paragraph_format.line_spacing = Pt(max(1.0, box.height))
            docx_runs(paragraph, [line])
            bottom = box.y1
        if not emitted:
            cell.paragraphs[0].paragraph_format.space_after = Pt(0)
            cell.paragraphs[0].paragraph_format.line_spacing = Pt(1)
    for row, height in zip(table.rows, [b - a for a, b in zip(ys, ys[1:])]):
        row.height = Pt(max(1.0, float(height)))
        row.height_rule = WD_ROW_HEIGHT_RULE.EXACTLY


def _render_diagrams_backdrop_for_word(analysis: dict, config: dict) -> bytes | None:
    """Genera capa visual limpia combinando fondo residual + diagramas vectorizados para DOCX."""
    diagrams = analysis.get("diagrams", [])
    connectors = analysis.get("connectors", [])
    backdrop = analysis.get("backdrop_png")
    if not diagrams and not connectors:
        return backdrop
    with pdf.open() as tmp:
        w, h = analysis["width_pt"], analysis["height_pt"]
        pg = tmp.new_page(width=w, height=h)
        bg = pg.new_shape()
        bg.draw_rect(pg.rect)
        pc = analysis.get("paper_rgb", "FFFFFF")
        bg.finish(color=None, fill=(int(pc[0:2], 16) / 255.0, int(pc[2:4], 16) / 255.0, int(pc[4:6], 16) / 255.0))
        bg.commit()
        if backdrop:
            pg.insert_image(pg.rect, stream=backdrop, overlay=True)
        for sh in diagrams:
            sp = pg.new_shape()
            rect = pdf.Rect(sh["bbox"])
            fu = tuple(int(sh["fill_rgb"][i : i + 2], 16) / 255.0 for i in (0, 2, 4)) if sh.get("fill_rgb") else None
            su = tuple(int(sh["stroke_rgb"][i : i + 2], 16) / 255.0 for i in (0, 2, 4)) if sh.get("stroke_rgb") else None
            if sh["kind"] == "oval":
                sp.draw_oval(rect)
            elif sh["kind"] == "round_rect":
                sp.draw_rect(rect, radius=0.12)
            elif sh["kind"] in ("diamond", "polygon") and len(sh.get("points_pt", [])) >= 3:
                sp.draw_polyline([pdf.Point(x, y) for x, y in sh["points_pt"]])
                sp.finish(color=su, fill=fu, width=sh.get("stroke_pt", 1.25), closePath=True)
                sp.commit()
                continue
            else:
                sp.draw_rect(rect)
            sp.finish(color=su, fill=fu, width=sh.get("stroke_pt", 1.25))
            sp.commit()
        for conn in connectors:
            sp = pg.new_shape()
            p1, p2 = pdf.Point(*conn["p1"]), pdf.Point(*conn["p2"])
            sp.draw_line(p1, p2)
            su = tuple(int(conn["stroke_rgb"][i : i + 2], 16) / 255.0 for i in (0, 2, 4))
            sp.finish(color=su, width=conn.get("stroke_pt", 1.5))
            if conn.get("arrow_end") or conn.get("arrow_start"):
                import math

                dx, dy = p2.x - p1.x, p2.y - p1.y
                ln = max(1.0, math.hypot(dx, dy))
                ux, uy = dx / ln, dy / ln
                px, py = -uy, ux
                for tip, dir_s in ([(p2, 1.0)] if conn.get("arrow_end") else []) + ([(p1, -1.0)] if conn.get("arrow_start") else []):
                    base = pdf.Point(tip.x - 7.0 * ux * dir_s, tip.y - 7.0 * uy * dir_s)
                    w1 = pdf.Point(base.x + 3.5 * px, base.y + 3.5 * py)
                    w2 = pdf.Point(base.x - 3.5 * px, base.y - 3.5 * py)
                    sp.draw_polyline([tip, w1, w2])
                    sp.finish(color=su, fill=su, closePath=True)
            sp.commit()
        from pdf_engine import render
        return render(pg, 144, config).tobytes("png")


def _augment_mixed_page(
    page: pdf.Page,
    layout: dict,
    dpi: int,
    config: dict,
    root: Path,
    opts: dict,
    stats: dict,
) -> dict:
    """Enriquece páginas híbridas (texto nativo + regiones imagen sin texto) con OCR/tablas locales."""
    from engines.eva_office_model import detect_mixed_scan_regions, extract_mixed_region_content

    if layout.get("fallback"):
        return layout
    mixed_rects = detect_mixed_scan_regions(page, layout["lines"])
    if not mixed_rects:
        return layout

    extra_lines: list[dict] = []
    extra_tables: list[dict] = []
    extra_diagrams: list[dict] = []
    extra_connectors: list[dict] = []
    existing_boxes = [pdf.Rect(t["bbox"]) for t in layout["tables"]]
    for m_rect in mixed_rects:
        region_res = extract_mixed_region_content(
            page,
            m_rect,
            dpi,
            config,
            root,
            preprocess=str(opts.get("preprocess", "auto")),
            vectorize_tables=bool(opts.get("vectorize_tables", True)),
            vectorize_diagrams=bool(opts.get("vectorize_diagrams", True)),
            ocr_mode=str(opts.get("ocr_mode", "auto")),
        )
        if not region_res:
            continue
        stats["ocr_used"] = stats["ocr_used"] or bool(region_res.get("ocr_applied"))
        extra_lines.extend(region_res.get("lines", []))
        for sh in region_res.get("diagrams", []):
            extra_diagrams.append(sh)
            extra_lines.extend(sh.get("embedded_lines", []))
        extra_connectors.extend(region_res.get("connectors", []))
        for tbl in region_res.get("tables", []):
            tb = pdf.Rect(tbl["bbox"])
            if not any(tb.intersects(eb) for eb in existing_boxes):
                extra_tables.append(tbl)
                existing_boxes.append(tb)

    if extra_lines or extra_tables or extra_diagrams:
        stats["refined_pages"] += 1
        stats["tables"] += len(extra_tables)
        stats["diagrams"] += len(extra_diagrams) + len(extra_connectors)
    return {
        **layout,
        "lines": list(layout["lines"]) + extra_lines,
        "tables": list(layout["tables"]) + extra_tables,
        "diagrams": list(layout.get("diagrams", [])) + extra_diagrams,
        "connectors": list(layout.get("connectors", [])) + extra_connectors,
        "mixed_regions": mixed_rects,
    }


def _emit_word_paragraph(result, para_data: dict, sw: float, layout_mode: str, prev_bottom: float) -> float:
    """Emite un párrafo agrupado en DOCX respetando alineación, viñetas y modo flow/retain."""
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Pt

    p_lines = para_data["lines"]
    if not p_lines:
        return prev_bottom
    px0, py0, px1, py1 = para_data["bbox"]
    align_str = para_data.get("align", "left")
    line_count = len(p_lines)
    line_h = float(para_data.get("line_h", max(6.0, (py1 - py0) / max(1, line_count))))
    pw = max(1.0, px1 - px0)

    paragraph = result.add_paragraph()
    p_full_text = " ".join("".join(s.get("text", "") for s in ln.get("spans", [])) for ln in p_lines).strip()
    is_bullet = bool(_BULLET_RE.match(p_full_text))

    if align_str == "center":
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    elif align_str == "right":
        paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    elif align_str == "justify":
        paragraph.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    else:
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT

    if layout_mode == "flow":
        paragraph.paragraph_format.space_before = Pt(max(0.0, min(14.0, py0 - prev_bottom)))
        paragraph.paragraph_format.space_after = Pt(2.0)
        paragraph.paragraph_format.line_spacing = Pt(max(10.0, line_h))
        if is_bullet:
            paragraph.paragraph_format.left_indent = Pt(18.0)
            paragraph.paragraph_format.first_line_indent = Pt(-18.0)
        elif px0 > 24.0:
            paragraph.paragraph_format.left_indent = Pt(min(72.0, px0))
        docx_runs(paragraph, p_lines, line_origin_x=None, allow_leading_space=False)
    else:
        if is_bullet:
            paragraph.paragraph_format.left_indent = Pt(18.0)
            paragraph.paragraph_format.first_line_indent = Pt(-18.0)
        if align_str == "center":
            if abs(((px0 + px1) / 2.0) - (sw / 2.0)) <= 28.0:
                word_frame(paragraph, (0.0, py0, sw, py1), sw, frame_width=sw, line_height=line_h)
            else:
                word_frame(paragraph, (px0, py0, px1, py1), sw, frame_width=pw + 12.0, line_height=line_h)
            docx_runs(paragraph, p_lines, line_origin_x=None, allow_leading_space=False)
        elif align_str == "right":
            word_frame(paragraph, (px0, py0, px1, py1), sw, frame_width=pw + 12.0, line_height=line_h)
            docx_runs(paragraph, p_lines, line_origin_x=None, allow_leading_space=False)
        elif align_str == "justify":
            word_frame(paragraph, (px0, py0, px1, py1), sw, frame_width=pw + 10.0, line_height=line_h)
            docx_runs(paragraph, p_lines, line_origin_x=px0)
        else:
            word_frame(paragraph, (px0, py0, px1, py1), sw, frame_width=pw + 10.0, line_height=line_h)
            docx_runs(paragraph, p_lines, line_origin_x=px0)
    return py1


def word_document(doc: pdf.Document, selected: list[int], output: Path, config: dict,
                  *, options: dict | None = None, root: Path | None = None) -> tuple[int, dict]:
    from docx import Document
    from docx.enum.section import WD_SECTION_START
    from docx.shared import Pt
    from engines.eva_office_model import (
        detect_repeated_headers_footers,
        extract_independent_images,
        group_native_paragraphs,
        stamp_eva_metadata,
    )
    from pdf_engine import integer, render
    from settings import ROOT

    opts = options or {}
    scan_editable = bool(opts.get("scan_editable_mode", False))
    detect_borderless = bool(opts.get("detect_borderless", True))
    layout_mode = str(opts.get("layout_mode", "retain")).strip().lower()
    raw_dpi = opts.get("ocr_dpi", opts.get("dpi", 200))
    dpi = integer(200 if raw_dpi in (None, "") else raw_dpi, 100, 300, "DPI")
    stats = {"refined_pages": 0, "tables": 0, "diagrams": 0, "ocr_used": False, "headers_footers": 0}
    eff_root = root or ROOT

    result = Document()
    stamp_eva_metadata(result, kind="docx", title="Documento exportado por EVA PDF")
    fallback = 0

    # Pre-análisis para detección de encabezados/pies repetidos en modo flujo multipágina
    native_cache: dict[int, dict] = {}
    hf_info = {"header_lines": set(), "footer_lines": set(), "header_sample": None, "footer_sample": None}
    if layout_mode == "flow" and len(selected) >= 2:
        models_for_hf: list[dict] = []
        for idx, number in enumerate(selected):
            page = doc[number]
            lay = page_layout(page, config, detect_borderless=detect_borderless)
            if scan_editable and not lay["fallback"]:
                lay = _augment_mixed_page(page, lay, dpi, config, eff_root, opts, stats)
            native_cache[idx] = lay
            models_for_hf.append({
                "height_pt": float(page.rect.height),
                "lines": lay.get("lines", []) if not lay["fallback"] else [],
            })
        hf_info = detect_repeated_headers_footers(models_for_hf)

    for index, number in enumerate(selected):
        page = doc[number]
        section = result.sections[0] if not index else result.add_section(WD_SECTION_START.NEW_PAGE)
        section.page_width, section.page_height = Pt(page.rect.width), Pt(page.rect.height)
        section.left_margin = section.right_margin = Pt(0)
        section.top_margin = section.bottom_margin = Pt(0)
        anchor = result.add_paragraph()
        anchor.paragraph_format.space_before = anchor.paragraph_format.space_after = Pt(0)
        anchor.paragraph_format.line_spacing = Pt(1)
        layout = native_cache.get(index) or page_layout(page, config, detect_borderless=detect_borderless)
        if scan_editable and not layout["fallback"] and index not in native_cache:
            layout = _augment_mixed_page(page, layout, dpi, config, eff_root, opts, stats)
        if layout["fallback"] and scan_editable:
            from engines.scan_office_bridge import analyze_scanned_page_for_office

            scanned = analyze_scanned_page_for_office(
                page,
                dpi,
                config,
                eff_root,
                preprocess=str(opts.get("preprocess", "auto")),
                vectorize_tables=bool(opts.get("vectorize_tables", True)),
                vectorize_diagrams=bool(opts.get("vectorize_diagrams", True)),
                ocr_mode=str(opts.get("ocr_mode", "auto")),
            )
            stats["refined_pages"] += 1
            stats["tables"] += len(scanned["tables"])
            stats["diagrams"] += len(scanned["diagrams"]) + len(scanned["connectors"])
            stats["ocr_used"] = stats["ocr_used"] or scanned["ocr_applied"]
            sw, sh_pt = scanned["width_pt"], scanned["height_pt"]
            section.page_width, section.page_height = Pt(sw), Pt(sh_pt)
            bg_img = _render_diagrams_backdrop_for_word(scanned, config)
            if bg_img:
                word_background(anchor, bg_img, sw, sh_pt)

            lines = list(scanned["lines"])
            for sh in scanned["diagrams"]:
                lines.extend(sh.get("embedded_lines", []))

            # Bloques estructurados para preservar orden de lectura de tablas, columnas y parrafos
            blocks: list[dict] = []
            for p in scanned.get("paragraphs", []):
                clean_lines = []
                for ln in p["lines"]:
                    s_clean = [sp for sp in ln["spans"] if not any(contains(tbl["bbox"], sp["bbox"]) for tbl in scanned["tables"])]
                    if s_clean:
                        clean_lines.append({**ln, "spans": s_clean})
                if clean_lines:
                    blocks.append({
                        "kind": "paragraph",
                        "bbox": p["bbox"],
                        "item": {**p, "lines": clean_lines},
                    })

            for tbl in scanned["tables"]:
                blocks.append({
                    "kind": "table",
                    "bbox": tbl["bbox"],
                    "item": tbl,
                })

            for sh in scanned["diagrams"]:
                for el in sh.get("embedded_lines", []):
                    blocks.append({
                        "kind": "diagram_line",
                        "bbox": el["bbox"],
                        "item": el,
                    })

            if not any(b["kind"] == "paragraph" for b in blocks):
                for line in scanned.get("lines", []):
                    spans = [span for span in line["spans"]
                             if not any(contains(table["bbox"], span["bbox"]) for table in scanned["tables"])]
                    if spans:
                        blocks.append({
                            "kind": "line",
                            "bbox": line["bbox"],
                            "item": {**line, "spans": spans},
                        })

            sorted_blocks = _topological_sort_blocks(blocks, sw)

            prev_bottom = 0.0
            for block in sorted_blocks:
                kind = block["kind"]
                if kind == "paragraph":
                    prev_bottom = _emit_word_paragraph(result, block["item"], sw, layout_mode, prev_bottom)

                elif kind == "table":
                    word_table(
                        result,
                        block["item"],
                        lines,
                        show_borders=(block["item"].get("mode") != "borderless"),
                        floating=(layout_mode != "flow"),
                    )

                elif kind in ("diagram_line", "line"):
                    line = block["item"]
                    spans = line.get("spans", [])
                    if not spans:
                        continue
                    box = pdf.Rect(word_line_box(spans))
                    paragraph = result.add_paragraph()
                    lw = max(1.0, box.x1 - box.x0)
                    line_text = " ".join(s.get("text", "") for s in spans).strip()
                    if _BULLET_RE.match(line_text):
                        paragraph.paragraph_format.left_indent = Pt(18.0)
                        paragraph.paragraph_format.first_line_indent = Pt(-18.0)
                    if layout_mode == "flow":
                        paragraph.paragraph_format.space_before = Pt(max(0.0, min(14.0, box.y0 - prev_bottom)))
                        paragraph.paragraph_format.space_after = Pt(2.0)
                        paragraph.paragraph_format.line_spacing = Pt(max(10.0, box.height))
                    else:
                        word_frame(paragraph, tuple(box), sw, frame_width=lw + 10.0)
                    docx_runs(paragraph, [line])
                    prev_bottom = box.y1

            end = result.add_paragraph()
            end.paragraph_format.space_after = Pt(0)
            end.paragraph_format.line_spacing = Pt(1)
            continue

        if layout["fallback"]:
            word_background(anchor, layout["image"], page.rect.width, page.rect.height)
            fallback += 1
            continue
        tables = [table for table in layout["tables"] if len(table["xs"]) <= 64 and not any(
            tuple(line["dir"]) != (1.0, 0.0) and contains(table["bbox"], line["bbox"])
            for line in layout["lines"]
        )]
        lines = [line for line in layout["lines"] if tuple(line["dir"]) == (1.0, 0.0)]

        if layout_mode == "flow":
            section.left_margin = section.right_margin = Pt(36)
            section.top_margin = section.bottom_margin = Pt(36)
            if hf_info["header_sample"]:
                section.header.is_linked_to_previous = False
                hdr_p = section.header.paragraphs[0]
                docx_runs(hdr_p, hf_info["header_sample"], line_origin_x=None, allow_leading_space=False)
                stats["headers_footers"] += len(hf_info["header_sample"])
            if hf_info["footer_sample"]:
                section.footer.is_linked_to_previous = False
                ftr_p = section.footer.paragraphs[0]
                docx_runs(ftr_p, hf_info["footer_sample"], line_origin_x=None, allow_leading_space=False)
                stats["headers_footers"] += len(hf_info["footer_sample"])

            body_lines = [
                ln for l_idx, ln in enumerate(layout["lines"])
                if tuple(ln.get("dir", (1.0, 0.0))) == (1.0, 0.0)
                and (index, l_idx) not in hf_info["header_lines"]
                and (index, l_idx) not in hf_info["footer_lines"]
            ]
            paragraphs = group_native_paragraphs(body_lines, tables, float(page.rect.width))
            flow_blocks: list[dict] = [
                {"kind": "paragraph", "bbox": p["bbox"], "item": p}
                for p in paragraphs
            ]
            for tbl in tables:
                flow_blocks.append({"kind": "table", "bbox": tbl["bbox"], "item": tbl})
            mixed_regions = layout.get("mixed_regions", [])
            for img in extract_independent_images(page, config):
                img_rect = pdf.Rect(img["bbox"])
                if any((img_rect & mr).get_area() > max(1.0, img_rect.get_area()) * 0.80 for mr in mixed_regions):
                    continue
                flow_blocks.append({"kind": "image", "bbox": img["bbox"], "item": img})

            drawings = page.get_drawings()
            prev_bottom = 0.0
            for block in _topological_sort_blocks(flow_blocks, float(page.rect.width)):
                if block["kind"] == "paragraph":
                    prev_bottom = _emit_word_paragraph(result, block["item"], float(page.rect.width), "flow", prev_bottom)
                elif block["kind"] == "table":
                    word_table(
                        result,
                        block["item"],
                        lines,
                        drawings=drawings,
                        show_borders=(block["item"].get("mode") != "borderless"),
                        floating=False,
                    )
                    prev_bottom = float(block["bbox"][3])
                elif block["kind"] == "image":
                    img = block["item"]
                    ix0, iy0, ix1, iy1 = img["bbox"]
                    img_w = min(max(12.0, ix1 - ix0), max(12.0, float(page.rect.width) - 72.0))
                    img_p = result.add_paragraph()
                    img_p.paragraph_format.space_before = Pt(max(0.0, min(14.0, iy0 - prev_bottom)))
                    img_p.paragraph_format.space_after = Pt(4.0)
                    img_p.add_run().add_picture(io.BytesIO(img["png_bytes"]), width=Pt(img_w))
                    prev_bottom = iy1
            end = result.add_paragraph()
            end.paragraph_format.space_after = Pt(0)
            end.paragraph_format.line_spacing = Pt(1)
            continue

        # Modo retain: conserva fondo exacto (sin texto reconstruido) y posición fija en página.
        with pdf.open() as background:
            background.insert_pdf(doc, from_page=number, to_page=number)
            backdrop = background[0]
            _add_safe_text_redactions(backdrop, lines)
            backdrop.apply_redactions(images=0, graphics=0)
            image = render(backdrop, 144, config).tobytes("png")
        word_background(anchor, image, page.rect.width, page.rect.height)
        for line in sorted(lines, key=lambda item: (item["bbox"][1], item["bbox"][0])):
            spans = [span for span in line["spans"]
                     if not any(contains(table["bbox"], span["bbox"]) for table in tables)]
            if not spans:
                continue
            box = pdf.Rect(word_line_box(spans))
            paragraph = result.add_paragraph()
            line_text = " ".join(s.get("text", "") for s in spans).strip()
            if _BULLET_RE.match(line_text):
                paragraph.paragraph_format.left_indent = Pt(18.0)
                paragraph.paragraph_format.first_line_indent = Pt(-18.0)
            word_frame(paragraph, tuple(box), page.rect.width)
            docx_runs(paragraph, [{**line, "spans": spans}])
        for table in tables:
            word_table(result, table, lines)
        # A normal paragraph keeps floating tables anchored to their source section.
        end = result.add_paragraph()
        end.paragraph_format.space_after = Pt(0)
        end.paragraph_format.line_spacing = Pt(1)
    result.save(output)
    return fallback, stats


def excel_document(doc: pdf.Document, selected: list[int], output: Path, config: dict,
                   *, options: dict | None = None, root: Path | None = None) -> tuple[int, dict]:
    from openpyxl import Workbook
    from openpyxl.drawing.image import Image
    from openpyxl.styles import Border, PatternFill, Side
    from openpyxl.utils import get_column_letter
    from engines.eva_office_model import parse_typed_excel_value, stamp_eva_metadata
    from pdf_engine import excel_text, integer, render
    from settings import ROOT

    opts = options or {}
    scan_editable = bool(opts.get("scan_editable_mode", False))
    detect_borderless = bool(opts.get("detect_borderless", True))
    typed_cells = bool(opts.get("typed_cells", True))
    raw_dpi = opts.get("ocr_dpi", opts.get("dpi", 200))
    dpi = integer(200 if raw_dpi in (None, "") else raw_dpi, 100, 300, "DPI")
    stats = {"refined_pages": 0, "tables": 0, "diagrams": 0, "ocr_used": False}
    eff_root = root or ROOT

    workbook = Workbook()
    workbook.remove(workbook.active)
    stamp_eva_metadata(workbook, kind="xlsx", title="Tablas exportadas por EVA PDF")
    fallback = 0
    for number in selected:
        page = doc[number]
        layout = page_layout(page, config, detect_borderless=detect_borderless)
        if scan_editable and not layout["fallback"]:
            layout = _augment_mixed_page(page, layout, dpi, config, eff_root, opts, stats)
        sheet = workbook.create_sheet(f"Pagina {number + 1}")
        sheet.sheet_view.showGridLines = False
        reference = workbook.create_sheet(f"Original {number + 1}")
        image = Image(io.BytesIO(render(page, 144, config).tobytes("png")))
        image.width, image.height = page.rect.width * 96 / 72, page.rect.height * 96 / 72
        reference.add_image(image, "A1")

        fills_per_table = []
        drawings = []
        if layout["fallback"] and scan_editable:
            from engines.scan_office_bridge import analyze_scanned_page_for_office

            scanned = analyze_scanned_page_for_office(
                page,
                dpi,
                config,
                eff_root,
                preprocess=str(opts.get("preprocess", "auto")),
                vectorize_tables=bool(opts.get("vectorize_tables", True)),
                vectorize_diagrams=bool(opts.get("vectorize_diagrams", True)),
                ocr_mode=str(opts.get("ocr_mode", "auto")),
            )
            stats["refined_pages"] += 1
            stats["tables"] += len(scanned["tables"])
            stats["diagrams"] += len(scanned["diagrams"]) + len(scanned["connectors"])
            stats["ocr_used"] = stats["ocr_used"] or scanned["ocr_applied"]
            extra_lines = []
            for sh in scanned["diagrams"]:
                extra_lines.extend(sh.get("embedded_lines", []))
            layout = {
                "fallback": False,
                "lines": scanned["lines"] + extra_lines,
                "tables": scanned["tables"],
                "visuals": [],
            }
            fills_per_table = [t.get("fills", {}) for t in scanned["tables"]]
        elif layout["fallback"]:
            sheet["A1"] = "Pagina conservada como imagen en la hoja Original; use OCR para recuperar texto."
            sheet.column_dimensions["A"].width = 90
            fallback += 1
            continue
        else:
            drawings = page.get_drawings()

        row_index = 1
        columns = max((len(table["xs"]) - 1 for table in layout["tables"]), default=1)
        events = [(table["bbox"], "table", (idx, table)) for idx, table in enumerate(layout["tables"])]
        for line in layout["lines"]:
            spans = [span for span in line["spans"]
                     if not any(contains(table["bbox"], span["bbox"]) for table in layout["tables"])]
            if spans:
                events.append((line["bbox"], "text", {**line, "spans": spans}))
        for _, kind, content in sorted(events, key=lambda event: (event[0][1], event[0][0])):
            if kind == "text":
                spans = content["spans"]
                cell = sheet.cell(row_index, 1, excel_text(" ".join(span["text"] for span in spans)))
                style_excel_cell(cell, spans)
                if drawings:
                    cell.fill = PatternFill("solid", fgColor=cell_fill(drawings, content["bbox"]))
                sheet.row_dimensions[row_index].height = max(_safe_font_size(span) for span in spans) * 1.5
                if columns > 1:
                    sheet.merge_cells(start_row=row_index, start_column=1,
                                      end_row=row_index, end_column=columns)
                else:
                    sheet.column_dimensions["A"].width = 80
                row_index += 1
            else:
                t_idx, content = content
                xs, ys = content["xs"], content["ys"]
                tbl_fills = fills_per_table[t_idx] if t_idx < len(fills_per_table) else {}
                for column, width in enumerate([b - a for a, b in zip(xs, xs[1:])], 1):
                    letter = get_column_letter(column)
                    sheet.column_dimensions[letter].width = max(
                        sheet.column_dimensions[letter].width, min(100, width * 96 / 72 / 7)
                    )
                for row, column, end_row, end_col, rect in content["cells"]:
                    cell_lines = lines_in(layout["lines"], rect)
                    text = "\n".join(" ".join(span["text"] for span in line["spans"]) for line in cell_lines)
                    if typed_cells and "\n" not in text.strip():
                        val, num_fmt = parse_typed_excel_value(text)
                    else:
                        val, num_fmt = excel_text(text), None
                    cell = sheet.cell(row_index + row, column + 1, val)
                    spans = [span for line in cell_lines for span in line["spans"]]
                    style_excel_cell(cell, spans)
                    if num_fmt:
                        cell.number_format = num_fmt
                    fill_hex = tbl_fills.get((row, column)) or (cell_fill(drawings, rect) if drawings else "FFFFFF")
                    cell.fill = PatternFill("solid", fgColor=fill_hex)
                    if content.get("mode") != "borderless":
                        cell.border = Border(*(Side(style="thin", color="808080") for _ in range(4)))
                    if row != end_row or column != end_col:
                        sheet.merge_cells(start_row=row_index + row, start_column=column + 1,
                                          end_row=row_index + end_row, end_column=end_col + 1)
                for row, height in enumerate([b - a for a, b in zip(ys, ys[1:])]):
                    sheet.row_dimensions[row_index + row].height = height
                row_index += len(ys)
        sheet.freeze_panes = "A2"
    workbook.save(output)
    workbook.close()
    return fallback, stats


def style_excel_cell(cell, spans: list[dict]) -> None:
    from openpyxl.styles import Alignment, Font

    cell.alignment = Alignment(vertical="top", wrap_text=True)
    if spans:
        span = spans[0]
        flags = int(span.get("flags", 0))
        cell.font = Font(name=font_name(span), size=_safe_font_size(span), bold=bool(flags & 16),
                         italic=bool(flags & 2), color=rgb(span))


def ppt_runs(frame, lines: list[dict], scale: float, *, word_wrap: bool = False, align_center: bool = False) -> None:
    from pptx.dml.color import RGBColor
    from pptx.enum.text import PP_ALIGN
    from pptx.util import Pt
    from pdf_engine import clean_text

    frame.clear()
    frame.margin_left = frame.margin_right = frame.margin_top = frame.margin_bottom = 0
    frame.word_wrap = word_wrap
    for index, line in enumerate(lines):
        paragraph = frame.paragraphs[0] if not index else frame.add_paragraph()
        paragraph.space_before = paragraph.space_after = Pt(0)
        paragraph.line_spacing = 1.08 if word_wrap else 1.0
        if align_center:
            paragraph.alignment = PP_ALIGN.CENTER
        previous = None
        for span in line["spans"]:
            run = paragraph.add_run()
            separator = " " if previous is not None and span["bbox"][0] - previous["bbox"][2] > 1 else ""
            run.text = separator + clean_text(span["text"])
            run.font.name = font_name(span)
            run.font.size = Pt(max(1.0, _safe_font_size(span) * scale))
            flags = int(span.get("flags", 0))
            run.font.bold = bool(flags & 16)
            run.font.italic = bool(flags & 2)
            run.font.color.rgb = RGBColor.from_string(rgb(span))
            previous = span


def _set_ppt_cell_borders(cell, hex_color: str, width_pt: float) -> None:
    """Inserta bordes ECMA-376 a:lnL/R/T/B antes de FillProperties dentro de a:tcPr."""
    from lxml import etree
    from pptx.oxml.ns import qn

    tcPr = cell._tc.get_or_add_tcPr()
    emu_w = str(max(6350, int(round(width_pt * 12700))))
    clean_hex = hex_color if len(hex_color) == 6 else "555555"
    ln_tags = ("a:lnL", "a:lnR", "a:lnT", "a:lnB")
    existing = [tcPr.find(qn(t)) for t in ln_tags]
    for node in existing:
        if node is not None:
            tcPr.remove(node)
    nodes = []
    for tag in ln_tags:
        ln = etree.Element(qn(tag))
        ln.set("w", emu_w)
        ln.set("cap", "flat")
        ln.set("cmpd", "sng")
        ln.set("algn", "ctr")
        sf = etree.SubElement(ln, qn("a:solidFill"))
        clr = etree.SubElement(sf, qn("a:srgbClr"))
        clr.set("val", clean_hex)
        nodes.append(ln)
    for node in reversed(nodes):
        tcPr.insert(0, node)


def _add_ppt_diagram_shapes(slide, diagrams: list[dict], connectors: list[dict],
                            left: int, top: int, ratio: float) -> None:
    from lxml import etree
    from pptx.dml.color import RGBColor
    from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
    from pptx.enum.text import MSO_ANCHOR
    from pptx.oxml.ns import qn
    from pptx.util import Emu, Pt

    kind_map = {
        "rect": MSO_SHAPE.RECTANGLE,
        "round_rect": MSO_SHAPE.ROUNDED_RECTANGLE,
        "oval": MSO_SHAPE.OVAL,
        "diamond": MSO_SHAPE.DIAMOND,
    }
    for sh in diagrams:
        x0, y0, x1, y1 = sh["bbox"]
        sx = left + int(x0 * ratio)
        sy = top + int(y0 * ratio)
        sw = max(1, int((x1 - x0) * ratio))
        sh_h = max(1, int((y1 - y0) * ratio))
        if sh["kind"] == "polygon" and len(sh.get("points_pt", [])) >= 3:
            pts = sh["points_pt"]
            fb = slide.shapes.build_freeform(Emu(left + int(pts[0][0] * ratio)), Emu(top + int(pts[0][1] * ratio)))
            fb.add_line_segments([(Emu(left + int(px * ratio)), Emu(top + int(py * ratio))) for px, py in pts[1:]], close=True)
            shape = fb.convert_to_shape()
        else:
            shape = slide.shapes.add_shape(kind_map.get(sh["kind"], MSO_SHAPE.RECTANGLE), sx, sy, sw, sh_h)

        if sh.get("fill_rgb"):
            shape.fill.solid()
            shape.fill.fore_color.rgb = RGBColor.from_string(sh["fill_rgb"])
        else:
            shape.fill.background()

        if sh.get("stroke_rgb"):
            shape.line.color.rgb = RGBColor.from_string(sh["stroke_rgb"])
            shape.line.width = Pt(max(0.75, float(sh.get("stroke_pt", 1.25))))
        else:
            shape.line.fill.background()

        embedded = sh.get("embedded_lines", [])
        if embedded and shape.has_text_frame:
            tf = shape.text_frame
            tf.vertical_anchor = MSO_ANCHOR.MIDDLE
            ppt_runs(tf, embedded, ratio / 12700, word_wrap=True, align_center=True)
            tf.margin_left = tf.margin_right = Pt(3)
            tf.margin_top = tf.margin_bottom = Pt(2)

    for conn in connectors:
        p1x, p1y = conn["p1"]
        p2x, p2y = conn["p2"]
        line_shape = slide.shapes.add_connector(
            MSO_CONNECTOR.STRAIGHT,
            Emu(left + int(p1x * ratio)),
            Emu(top + int(p1y * ratio)),
            Emu(left + int(p2x * ratio)),
            Emu(top + int(p2y * ratio)),
        )
        line_shape.line.color.rgb = RGBColor.from_string(conn.get("stroke_rgb", "222222"))
        line_shape.line.width = Pt(max(0.75, float(conn.get("stroke_pt", 1.5))))
        ln = line_shape.line._get_or_add_ln()
        if conn.get("arrow_start"):
            hs = etree.SubElement(ln, qn("a:headEnd"))
            hs.set("type", "triangle")
            hs.set("w", "med")
            hs.set("len", "med")
        if conn.get("arrow_end"):
            ts = etree.SubElement(ln, qn("a:tailEnd"))
            ts.set("type", "triangle")
            ts.set("w", "med")
            ts.set("len", "med")


def powerpoint_document(doc: pdf.Document, selected: list[int], output: Path, config: dict,
                        *, options: dict | None = None, root: Path | None = None) -> tuple[int, dict]:
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.util import Inches
    from engines.eva_office_model import (
        extract_independent_images,
        group_native_paragraphs,
        stamp_eva_metadata,
    )
    from pdf_engine import integer, render
    from settings import ROOT

    opts = options or {}
    scan_editable = bool(opts.get("scan_editable_mode", False))
    detect_borderless = bool(opts.get("detect_borderless", True))
    layout_mode = str(opts.get("layout_mode", "retain")).strip().lower()
    raw_dpi = opts.get("ocr_dpi", opts.get("dpi", 200))
    dpi = integer(200 if raw_dpi in (None, "") else raw_dpi, 100, 300, "DPI")
    stats = {"refined_pages": 0, "tables": 0, "diagrams": 0, "ocr_used": False}
    eff_root = root or ROOT

    presentation = Presentation()
    stamp_eva_metadata(presentation, kind="pptx", title="Presentacion exportada por EVA PDF")
    first = doc[selected[0]].rect
    presentation.slide_width = Inches(10)
    presentation.slide_height = Inches(max(1, min(56, 10 * first.height / first.width)))
    fallback = 0
    for s_idx, number in enumerate(selected):
        page = doc[number]
        layout = page_layout(page, config, detect_borderless=detect_borderless)
        if scan_editable and not layout["fallback"]:
            layout = _augment_mixed_page(page, layout, dpi, config, eff_root, opts, stats)
        slide = presentation.slides.add_slide(presentation.slide_layouts[6])
        width, height = int(presentation.slide_width), int(presentation.slide_height)
        ratio = min(width / page.rect.width, height / page.rect.height)
        left, top = (width - int(page.rect.width * ratio)) // 2, (height - int(page.rect.height * ratio)) // 2

        if layout["fallback"] and scan_editable:
            from engines.scan_office_bridge import analyze_scanned_page_for_office

            scanned = analyze_scanned_page_for_office(
                page,
                dpi,
                config,
                eff_root,
                preprocess=str(opts.get("preprocess", "auto")),
                vectorize_tables=bool(opts.get("vectorize_tables", True)),
                vectorize_diagrams=bool(opts.get("vectorize_diagrams", True)),
                ocr_mode=str(opts.get("ocr_mode", "auto")),
            )
            stats["refined_pages"] += 1
            stats["tables"] += len(scanned["tables"])
            stats["diagrams"] += len(scanned["diagrams"]) + len(scanned["connectors"])
            stats["ocr_used"] = stats["ocr_used"] or scanned["ocr_applied"]

            sw, sh_pt = scanned["width_pt"], scanned["height_pt"]
            if s_idx == 0 and (abs(sw - page.rect.width) > 1 or abs(sh_pt - page.rect.height) > 1):
                presentation.slide_height = Inches(max(1, min(56, 10 * sh_pt / sw)))
                width, height = int(presentation.slide_width), int(presentation.slide_height)
            ratio = min(width / sw, height / sh_pt)
            left, top = (width - int(sw * ratio)) // 2, (height - int(sh_pt * ratio)) // 2

            if scanned["backdrop_png"]:
                slide.shapes.add_picture(
                    io.BytesIO(scanned["backdrop_png"]),
                    left,
                    top,
                    width=int(sw * ratio),
                    height=int(sh_pt * ratio),
                )
            else:
                slide.background.fill.solid()
                slide.background.fill.fore_color.rgb = RGBColor.from_string(scanned.get("paper_rgb", "FFFFFF"))

            _add_ppt_diagram_shapes(slide, scanned["diagrams"], scanned["connectors"], left, top, ratio)

            all_cell_lines = list(scanned["lines"])
            for table in scanned["tables"]:
                xs, ys = table["xs"], table["ys"]
                shape = slide.shapes.add_table(
                    len(ys) - 1, len(xs) - 1, left + int(xs[0] * ratio), top + int(ys[0] * ratio),
                    max(1, int((xs[-1] - xs[0]) * ratio)), max(1, int((ys[-1] - ys[0]) * ratio)),
                )
                for column, size in zip(shape.table.columns, [b - a for a, b in zip(xs, xs[1:])]):
                    column.width = max(1, int(size * ratio))
                for row, size in zip(shape.table.rows, [b - a for a, b in zip(ys, ys[1:])]):
                    row.height = max(1, int(size * ratio))
                fills_map = table.get("fills", {})
                is_ruled = table.get("mode", "ruled") == "ruled"
                for row, column, end_row, end_col, rect in table["cells"]:
                    cell = shape.table.cell(row, column)
                    if row != end_row or column != end_col:
                        cell.merge(shape.table.cell(end_row, end_col))
                    if is_ruled:
                        _set_ppt_cell_borders(cell, table.get("border_rgb", "555555"), float(table.get("border_pt", 1.0)))
                    fill_hex = fills_map.get((row, column))
                    if fill_hex:
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = RGBColor.from_string(fill_hex)
                    else:
                        cell.fill.background()
                    ppt_runs(cell.text_frame, lines_in(all_cell_lines, rect), ratio / 12700, word_wrap=True)

            # Parrafos editables agrupados fuera de tablas y diagramas ya embebidos
            for para in scanned["paragraphs"]:
                px0, py0, px1, py1 = para["bbox"]
                shape = slide.shapes.add_textbox(
                    left + int(px0 * ratio),
                    top + int(py0 * ratio),
                    max(1, int((px1 - px0 + 8) * ratio)),
                    max(1, int((py1 - py0 + 4) * ratio)),
                )
                ppt_runs(shape.text_frame, para["lines"], ratio / 12700, word_wrap=len(para["lines"]) > 1)
            continue

        if layout["fallback"]:
            image = layout["image"]
            fallback += 1
            lines, tables = [], []
        else:
            drawings = page.get_drawings()
            tables = [table for table in layout["tables"] if not any(
                tuple(line["dir"]) != (1.0, 0.0) and contains(table["bbox"], line["bbox"])
                for line in layout["lines"]
            )]
            lines = [line for line in layout["lines"] if tuple(line["dir"]) == (1.0, 0.0)]
            if layout_mode == "flow":
                slide.background.fill.solid()
                slide.background.fill.fore_color.rgb = RGBColor.from_string("FFFFFF")
                for img in extract_independent_images(page, config):
                    ix0, iy0, ix1, iy1 = img["bbox"]
                    slide.shapes.add_picture(
                        io.BytesIO(img["png_bytes"]),
                        left + int(ix0 * ratio),
                        top + int(iy0 * ratio),
                        width=max(1, int((ix1 - ix0) * ratio)),
                        height=max(1, int((iy1 - iy0) * ratio)),
                    )
                if layout.get("diagrams") or layout.get("connectors"):
                    _add_ppt_diagram_shapes(slide, layout.get("diagrams", []), layout.get("connectors", []), left, top, ratio)
                for table in tables:
                    xs, ys = table["xs"], table["ys"]
                    shape = slide.shapes.add_table(
                        len(ys) - 1, len(xs) - 1, left + int(xs[0] * ratio), top + int(ys[0] * ratio),
                        max(1, int((xs[-1] - xs[0]) * ratio)), max(1, int((ys[-1] - ys[0]) * ratio)),
                    )
                    for column, size in zip(shape.table.columns, [b - a for a, b in zip(xs, xs[1:])]):
                        column.width = max(1, int(size * ratio))
                    for row, size in zip(shape.table.rows, [b - a for a, b in zip(ys, ys[1:])]):
                        row.height = max(1, int(size * ratio))
                    for row, column, end_row, end_col, rect in table["cells"]:
                        cell = shape.table.cell(row, column)
                        if row != end_row or column != end_col:
                            cell.merge(shape.table.cell(end_row, end_col))
                        if table.get("mode", "ruled") == "ruled":
                            _set_ppt_cell_borders(cell, "555555", 1.0)
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = RGBColor.from_string(cell_fill(drawings, rect))
                        ppt_runs(cell.text_frame, lines_in(lines, rect), ratio / 12700, word_wrap=True)
                for para in group_native_paragraphs(lines, tables, float(page.rect.width)):
                    px0, py0, px1, py1 = para["bbox"]
                    shape = slide.shapes.add_textbox(
                        left + int(px0 * ratio),
                        top + int(py0 * ratio),
                        max(1, int((px1 - px0 + 8) * ratio)),
                        max(1, int((py1 - py0 + 4) * ratio)),
                    )
                    ppt_runs(shape.text_frame, para["lines"], ratio / 12700, word_wrap=len(para["lines"]) > 1)
                continue
            with pdf.open() as background:
                background.insert_pdf(doc, from_page=number, to_page=number)
                backdrop = background[0]
                _add_safe_text_redactions(backdrop, lines)
                backdrop.apply_redactions(images=0, graphics=0)
                image = render(backdrop, 144, config).tobytes("png")
        slide.shapes.add_picture(io.BytesIO(image), left, top,
                                 width=int(page.rect.width * ratio), height=int(page.rect.height * ratio))
        if layout.get("diagrams") or layout.get("connectors"):
            _add_ppt_diagram_shapes(slide, layout.get("diagrams", []), layout.get("connectors", []), left, top, ratio)
        for table in tables:
            xs, ys = table["xs"], table["ys"]
            shape = slide.shapes.add_table(
                len(ys) - 1, len(xs) - 1, left + int(xs[0] * ratio), top + int(ys[0] * ratio),
                max(1, int((xs[-1] - xs[0]) * ratio)), max(1, int((ys[-1] - ys[0]) * ratio)),
            )
            for column, size in zip(shape.table.columns, [b - a for a, b in zip(xs, xs[1:])]):
                column.width = max(1, int(size * ratio))
            for row, size in zip(shape.table.rows, [b - a for a, b in zip(ys, ys[1:])]):
                row.height = max(1, int(size * ratio))
            for row, column, end_row, end_col, rect in table["cells"]:
                cell = shape.table.cell(row, column)
                if row != end_row or column != end_col:
                    cell.merge(shape.table.cell(end_row, end_col))
                cell.fill.solid()
                cell.fill.fore_color.rgb = RGBColor.from_string(cell_fill(drawings, rect))
                ppt_runs(cell.text_frame, lines_in(lines, rect), ratio / 12700)
        for line in lines:
            spans = [span for span in line["spans"]
                     if not any(contains(table["bbox"], span["bbox"]) for table in tables)]
            for span in spans:
                x0, y0, x1, y1 = span["bbox"]
                shape = slide.shapes.add_textbox(
                    left + int(x0 * ratio), top + int(y0 * ratio),
                    max(1, int((x1 - x0 + 2) * ratio)), max(1, int((y1 - y0 + 2) * ratio)),
                )
                ppt_runs(shape.text_frame, [{**line, "spans": [span]}], ratio / 12700)
    presentation.save(output)
    return fallback, stats


def export_office(operation: str, doc: pdf.Document, selected: list[int],
                  folder: Path, config: dict, *, options: dict | None = None,
                  root: Path | None = None) -> tuple[Path, str]:
    converters = {
        "pdf_to_docx": (word_document, "documento.docx", "Word: texto y tablas editables en su posicion original sobre un fondo con logos, firmas, marcas y bordes. Disposicion fija: textos largos nuevos no reacomodan el resto de la pagina."),
        "pdf_to_xlsx": (excel_document, "tablas.xlsx", "Excel: tablas editables y texto; cada hoja Original conserva la pagina como imagen. Sin formulas inferidas."),
        "pdf_to_pptx": (powerpoint_document, "presentacion.pptx", "PowerPoint: texto horizontal y tablas editables; imagenes, trazos y texto girado en fondo no editable."),
    }
    convert, filename, notice = converters[operation]
    output = folder / filename
    fallback, stats = convert(doc, selected, output, config, options=options, root=root)
    if stats.get("refined_pages"):
        notice = (
            f"Conversion refinada Acrobat-Pro ({operation.split('_')[-1].upper()}): "
            f"{stats['refined_pages']} pagina(s) escaneadas reconstruidas con "
            f"{stats['tables']} tabla(s), {stats['diagrams']} elemento(s) vectoriales y "
            f"{'OCR local activo' if stats['ocr_used'] else 'texto recuperado'}. Revise fuentes y alineacion."
        )
    elif fallback:
        notice += f" {fallback} paginas complejas, escaneadas/sin texto visible o giradas conservadas como imagen; OCR recupera texto, no reconstruye el diseno."
    notice += " Fuentes sustituidas si no estan instaladas; revise columnas, saltos, colores y celdas combinadas. No equivale a Acrobat."
    return output, notice
