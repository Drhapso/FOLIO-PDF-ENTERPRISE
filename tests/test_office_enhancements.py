from __future__ import annotations

import datetime
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf as pdf
from docx import Document
from openpyxl import load_workbook
from PIL import Image, ImageDraw
from pptx import Presentation

from engines.eva_office_model import (
    detect_mixed_scan_regions,
    map_office_font,
    parse_typed_excel_value,
)
from office_export import export_office, page_layout
from pdf_engine import ProcessingError, capabilities, convert_office, validate_office
from settings import DEFAULTS, ROOT


class OfficeEnhancementsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folder = Path(self.tmp.name)
        self.config = DEFAULTS.copy()

    def test_font_mapper_normalizes_subset_and_families(self):
        self.assertEqual(map_office_font("ABCDEF+LiberationSans-Bold"), "Arial")
        self.assertEqual(map_office_font("XYZABC+Carlito-Italic"), "Calibri")
        self.assertEqual(map_office_font("NimbusRomNo9L-Regu"), "Times New Roman")
        self.assertEqual(map_office_font("DejaVuSansMono-Bold"), "Courier New")
        self.assertEqual(map_office_font("SegoeUI-Semibold"), "Segoe UI")

    def test_typed_excel_cells_and_formula_injection_guard(self):
        val, fmt = parse_typed_excel_value("1,250.50")
        self.assertEqual(val, 1250.5)
        self.assertEqual(fmt, "#,##0.00")

        val_pct, fmt_pct = parse_typed_excel_value("18.5%")
        self.assertAlmostEqual(val_pct, 0.185, places=4)
        self.assertEqual(fmt_pct, "0.00%")

        val_cur, fmt_cur = parse_typed_excel_value("$ 4,500.00")
        self.assertEqual(val_cur, 4500.0)
        self.assertIn("#,##0.00", fmt_cur)

        val_dt, fmt_dt = parse_typed_excel_value("2026-11-29")
        self.assertEqual(val_dt, datetime.date(2026, 11, 29))
        self.assertEqual(fmt_dt, "yyyy-mm-dd")

        val_inj, fmt_inj = parse_typed_excel_value("=1+1")
        self.assertEqual(val_inj, "'=1+1")
        self.assertIsNone(fmt_inj)

    def test_native_borderless_table_and_typed_excel_export(self):
        with pdf.open() as doc:
            page = doc.new_page(width=500, height=400)
            page.insert_text((40, 40), "Reporte Financiero", fontname="hebo", fontsize=14)
            rows = [
                ("Concepto", "Monto", "Margen", "Fecha"),
                ("Licencias", "$1,200.00", "25.5%", "2026-11-01"),
                ("Soporte", "$800.00", "15.0%", "2026-11-15"),
            ]
            y = 90
            for c0, c1, c2, c3 in rows:
                page.insert_text((40, y), c0, fontsize=10)
                page.insert_text((180, y), c1, fontsize=10)
                page.insert_text((300, y), c2, fontsize=10)
                page.insert_text((390, y), c3, fontsize=10)
                y += 22

            layout = page_layout(page, self.config)
            self.assertEqual(len(layout["tables"]), 1)
            self.assertEqual(layout["tables"][0]["mode"], "borderless")

            out, _ = export_office("pdf_to_xlsx", doc, [0], self.folder, self.config)
            wb = load_workbook(out)
            self.addCleanup(wb.close)
            self.assertEqual(wb.properties.creator, "EVA PDF Enterprise")
            ws = wb["Pagina 1"]
            values = [c.value for r in ws.iter_rows() for c in r if c.value is not None]
            self.assertIn(1200.0, values)
            self.assertIn(800.0, values)
            self.assertIn(0.255, values)
            self.assertIn(datetime.datetime(2026, 11, 1, 0, 0), values)

    def test_word_flow_groups_paragraphs_headers_footers_and_independent_images(self):
        from docx.oxml.ns import qn

        img = Image.new("RGB", (140, 80), "navy")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        img_bytes = buf.getvalue()

        with pdf.open() as doc:
            for idx in (1, 2):
                p = doc.new_page(width=500, height=700)
                p.insert_text((40, 40), "INFORME ANUAL EVA", fontname="hebo", fontsize=10)
                p.insert_text((40, 140), f"Primer parrafo de la pagina {idx} con texto continuo.", fontsize=11)
                p.insert_text((40, 156), "Segunda linea agrupada dentro del mismo parrafo.", fontsize=11)
                p.insert_image((40, 220, 180, 300), stream=img_bytes)
                p.insert_text((40, 660), f"Pagina {idx} de 2", fontsize=9)

            out, _ = export_office(
                "pdf_to_docx", doc, [0, 1], self.folder, self.config, options={"layout_mode": "flow"}
            )
            word = Document(out)
            self.assertEqual(word.core_properties.author, "EVA PDF Enterprise")
            self.assertGreaterEqual(len(word.inline_shapes), 2)
            hdr_text = "\n".join(p.text for p in word.sections[0].header.paragraphs)
            ftr_text = "\n".join(p.text for p in word.sections[0].footer.paragraphs)
            self.assertIn("INFORME ANUAL EVA", hdr_text)
            self.assertIn("Pagina", ftr_text)
            body_texts = [p.text for p in word.paragraphs if p.text.strip()]
            self.assertTrue(any("Primer parrafo" in t and "Segunda linea" in t for t in body_texts))
            for p in word.paragraphs:
                if p._p.pPr is not None:
                    self.assertIsNone(p._p.pPr.find(qn("w:framePr")))

    def test_pptx_flow_groups_paragraphs_and_separates_images(self):
        img = Image.new("RGB", (120, 70), "teal")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        with pdf.open() as doc:
            p = doc.new_page(width=500, height=400)
            p.insert_text((40, 60), "Linea uno de diapositiva", fontsize=14)
            p.insert_text((40, 78), "Linea dos del mismo bloque", fontsize=14)
            p.insert_image((40, 140, 160, 210), stream=buf.getvalue())

            out, _ = export_office(
                "pdf_to_pptx", doc, [0], self.folder, self.config, options={"layout_mode": "flow"}
            )
            prs = Presentation(out)
            self.assertEqual(prs.core_properties.author, "EVA PDF Enterprise")
            slide = prs.slides[0]
            pictures = [s for s in slide.shapes if s.shape_type == 13]
            textboxes = [s for s in slide.shapes if s.has_text_frame]
            self.assertEqual(len(pictures), 1)
            self.assertEqual(len(textboxes), 1)
            self.assertIn("Linea uno", textboxes[0].text)
            self.assertIn("Linea dos", textboxes[0].text)

    def test_mixed_scan_region_detection_and_ocr_enrichment(self):
        img = Image.new("RGB", (400, 280), "white")
        draw = ImageDraw.Draw(img)
        draw.text((25, 30), "ANEXO ESCANEADO 2026", fill="black")
        buf = io.BytesIO()
        img.save(buf, format="PNG")

        with pdf.open() as doc:
            p = doc.new_page(width=500, height=600)
            p.insert_text((40, 40), "Encabezado vectorial nativo", fontsize=12)
            p.insert_image((50, 120, 450, 400), stream=buf.getvalue())

            layout = page_layout(p, self.config)
            self.assertFalse(layout["fallback"])
            regions = detect_mixed_scan_regions(p, layout["lines"])
            self.assertEqual(len(regions), 1)

            if capabilities(self.config, ROOT)["ocr"]:
                out, notice = export_office(
                    "pdf_to_docx",
                    doc,
                    [0],
                    self.folder,
                    self.config,
                    options={"scan_editable_mode": True, "layout_mode": "flow"},
                    root=ROOT,
                )
                self.assertIn("OCR local activo", notice)
                self.assertGreater(out.stat().st_size, 0)

    def test_office_validation_and_dual_engine_routing(self):
        bad_doc = self.folder / "macro.doc"
        bad_doc.write_bytes(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"junk" + b"_VBA_PROJECT")
        with self.assertRaises(ProcessingError):
            validate_office(bad_doc)

        bad_rtf = self.folder / "embed.rtf"
        bad_rtf.write_bytes(b"{\\rtf1\\ansi {\\object objemb}}")
        with self.assertRaises(ProcessingError):
            validate_office(bad_rtf)

        good_rtf = self.folder / "clean.rtf"
        good_rtf.write_bytes(b"{\\rtf1\\ansi Hola EVA PDF}")
        validate_office(good_rtf)

        caps = capabilities(self.config, ROOT)
        self.assertIn("office_engines", caps)
        self.assertIn("ms_office", caps["office_engines"])

        fake_pdf = self.folder / "out.pdf"
        fake_pdf.write_bytes(b"%PDF-1.4\n%%EOF")
        with patch("pdf_engine.libreoffice_path", return_value=None), \
             patch("pdf_engine._convert_office_ms_com", return_value=fake_pdf) as mock_ms:
            res = convert_office(good_rtf, self.folder, self.config, engine="auto")
            self.assertEqual(res, fake_pdf)
            mock_ms.assert_called_once()

    def test_word_resilience_degenerate_redactions_tblpr_order_and_large_image_scaling(self):
        from docx.oxml.ns import qn
        from engines.eva_office_model import extract_independent_images
        from office_export import _add_safe_text_redactions, word_table

        doc_out = Document()
        content = {
            "bbox": (40.0, 80.0, 440.0, 160.0),
            "xs": [40.0, 240.0, 440.0],
            "ys": [80.0, 120.0, 160.0],
            "cells": [
                (0, 0, 0, 1, (40.0, 80.0, 440.0, 120.0)),
                (0, 1, 0, 1, (240.0, 80.0, 440.0, 120.0)),  # Solapada duplicada: debe ignorarse sin fallar
                (1, 0, 1, 0, (40.0, 120.0, 240.0, 160.0)),
                (1, 1, 1, 1, (240.0, 120.0, 440.0, 160.0)),
            ],
            "mode": "ruled",
        }
        lines = [
            {
                "bbox": (45.0, 90.0, 150.0, 102.0),
                "dir": (1.0, 0.0),
                "spans": [{"bbox": (45.0, 90.0, 150.0, 102.0), "size": 0.0, "flags": 0, "text": "Encabezado", "chars": []}],
            }
        ]
        word_table(doc_out, content, lines, show_borders=True, floating=True)
        tbl_pr_tags = [child.tag.split("}")[-1] for child in doc_out.tables[0]._tbl.tblPr]
        self.assertEqual(tbl_pr_tags[0], "tblpPr")
        self.assertLess(tbl_pr_tags.index("tblBorders"), tbl_pr_tags.index("tblLook"))
        self.assertLess(tbl_pr_tags.index("tblCellMar"), tbl_pr_tags.index("tblLook"))

        big_img = Image.new("RGB", (600, 600), "teal")
        buf = io.BytesIO()
        big_img.save(buf, format="PNG")
        with pdf.open() as pdf_doc:
            page = pdf_doc.new_page(width=800, height=1000)
            page.insert_text((20, 740), "Documento con imagen grande", fontsize=12)
            page.insert_image((20, 20, 700, 700), stream=buf.getvalue())
            # Redaccion segura no debe fallar si hay un span degenerado de ancho/alto 0
            _add_safe_text_redactions(page, [
                {"spans": [{"bbox": (10.0, 10.0, 10.0, 20.0)}, {"bbox": (20.0, 20.0, 80.0, 32.0)}]}
            ])
            low_cfg = {**self.config, "max_render_pixels": 600_000}
            imgs = extract_independent_images(page, low_cfg)
            self.assertEqual(len(imgs), 1)
            self.assertGreater(len(imgs[0]["png_bytes"]), 0)

            out_docx, _ = export_office(
                "pdf_to_docx", pdf_doc, [0], self.folder, low_cfg, options={"layout_mode": "flow"}, root=ROOT
            )
            self.assertTrue(out_docx.is_file())
            self.assertGreater(len(Document(out_docx).inline_shapes), 0)
