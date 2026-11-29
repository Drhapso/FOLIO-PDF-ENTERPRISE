from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf as pdf

from engines.addons import (
    SUPPORTED_TRANSLATION_LANGUAGES,
    addons_status,
    discover_nmt_routes,
)
from engines.typography_and_layout import (
    _normalize_nmt_decoded,
    _resolve_ocr_language_for_translation,
    _should_skip_translation,
    _translate_nmt_route,
    handle_translate_layout,
)
from pdf_engine import ProcessingError
from server import CLIENT_BUILD, ROOT, create_app
from settings import load_settings


class _FakeSentencePiece:
    def __init__(self, mapping: dict[str, str]):
        self.mapping = mapping

    def encode(self, text: str, out_type=str) -> list[str]:
        return [text]

    def decode(self, tokens: list[str]) -> str:
        return "".join(tokens)


class _FakeHyp:
    def __init__(self, text: str):
        self.hypotheses = [[text]]


class _FakeTranslator:
    def __init__(self, table: dict[str, str]):
        self.table = table

    def translate_batch(self, batch: list[list[str]], **_kwargs) -> list[_FakeHyp]:
        out = []
        for toks in batch:
            key = "".join(toks)
            out.append(_FakeHyp(self.table.get(key, key)))
        return out


class MultilingualTranslateTests(unittest.TestCase):
    def test_01_twenty_supported_languages_and_pivot_routes(self):
        self.assertEqual(len(SUPPORTED_TRANSLATION_LANGUAGES), 20)
        codes = [item["code"] for item in SUPPORTED_TRANSLATION_LANGUAGES]
        self.assertEqual(len(set(codes)), 20)
        for expected in ("es", "en", "fr", "pt", "de", "it", "zh", "ja", "ko", "ru", "ar", "hi", "el"):
            self.assertIn(expected, codes)

        routes = discover_nmt_routes(["es_en", "en_es", "fr_en", "en_fr", "es_pt", "pt_es", "en_ja", "ja_en"])
        self.assertIn("es_pt", routes["direct"])
        self.assertIn("es_fr", routes["pivot"])
        self.assertIn("fr_ja", routes["pivot"])
        self.assertNotIn("es_pt", routes["pivot"])

        cfg = load_settings(ROOT)
        st = addons_status(cfg, ROOT)
        self.assertEqual(len(st["nmt_languages"]), 20)
        self.assertIn("nmt_reachable_pairs", st)

    def test_02_unicode_detection_and_cjk_normalization(self):
        for non_es_en in (
            "Résumé de l'accord de confidentialité",
            "Atenção às cláusulas contratuais",
            "Prüfung der technischen Dokumentation",
            "Техническая документация проекта",
            "مرحبا بالعالم في الوثيقة الرسمية",
            "这是一份机密技术文档。",
            "これは機密技術文書です。",
            "이것은 기밀 기술 문서입니다.",
            "यह एक गोपनीय तकनीकी दस्तावेज़ है।",
            "Τεχνική τεκμηρίωση του έργου",
        ):
            self.assertFalse(_should_skip_translation(non_es_en), f"Debio traducirse: {non_es_en}")

        self.assertEqual(
            _normalize_nmt_decoded("这 是 一 份 文档 。", dst_lang="zh"),
            "这是一份文档。",
        )

    def test_03_pivot_translation_preserves_entities_and_signatures(self):
        cfg = load_settings(ROOT)
        es_en_bundle = {
            "kind": "sp",
            "translator": _FakeTranslator({
                "Para soporte visite 417 o escriba a 839.": "For support visit 417 or write to 839.",
                "Contrato confidencial de servicios": "Confidential services contract",
            }),
            "sp": _FakeSentencePiece({}),
        }
        en_fr_bundle = {
            "kind": "sp",
            "translator": _FakeTranslator({
                "For support visit 417 or write to 839.": "Pour assistance visitez 417 ou écrivez à 839.",
                "Confidential services contract": "Contrat confidentiel de services",
            }),
            "sp": _FakeSentencePiece({}),
        }

        def fake_loader(pair, _cfg, _root):
            if pair == ("es", "en"):
                return es_en_bundle
            if pair == ("en", "fr"):
                return en_fr_bundle
            return None

        with patch("engines.typography_and_layout._load_nmt_bundle", side_effect=fake_loader):
            res = _translate_nmt_route(
                [
                    "Para soporte visite https://www.andinas.com.co o escriba a info@andinas.com.co.",
                    "CONTRATO CONFIDENCIAL DE SERVICIOS",
                    "Blanca Nieves",
                ],
                ("es", "fr"),
                cfg,
                ROOT,
                near_sig_flags=[False, False, True],
            )
        self.assertIsNotNone(res)
        texts, mode = res
        self.assertEqual(mode, "nmt_offline_pivot_es_en_fr")
        self.assertEqual(
            texts[0],
            "Pour assistance visitez https://www.andinas.com.co ou écrivez à info@andinas.com.co.",
        )
        self.assertEqual(texts[1], "CONTRAT CONFIDENTIEL DE SERVICES")
        self.assertEqual(texts[2], "Blanca Nieves")

    def test_04_complex_scripts_and_european_pdf_rendering(self):
        cfg = load_settings(ROOT)
        samples = [
            ("fr", "Contrat de services techniques et confidentialité: œuvre, façade."),
            ("de", "Technischer Bericht über Datenschutz und Größe der Anlage."),
            ("ru", "Техническая документация и отчёт по безопасности системы."),
            ("el", "Τεχνική τεκμηρίωση και αναφορά ασφαλείας συστήματος."),
            ("ar", "هذه وثيقة فنية سرية ويجب مراجعتها قبل التوقيع."),
            ("zh", "这是一份机密技术文档，用于验证多语言排版与完整保留。"),
            ("ja", "これは多言語レイアウトを検証するための機密技術文書です。"),
            ("ko", "이것은 다국어 레이아웃을 검증하기 위한 기밀 기술 문서입니다."),
            ("hi", "यह बहुभाषी लेआउट को सत्यापित करने के लिए एक गोपनीय तकनीकी दस्तावेज़ है।"),
        ]
        with tempfile.TemporaryDirectory(prefix="folio-multilang-") as td:
            work = Path(td)
            for dst_code, translated_text in samples:
                src = work / f"src_{dst_code}.pdf"
                with pdf.open() as d:
                    p = d.new_page(width=595, height=400)
                    p.insert_text((50, 70), "Original technical clause for validation.", fontsize=11)
                    d.save(src)
                res = handle_translate_layout(
                    "translate_layout",
                    [src],
                    {
                        "source_lang": "en",
                        "target_lang": dst_code,
                        "translations": {"Original technical clause for validation.": translated_text},
                    },
                    work,
                    cfg,
                    ROOT,
                )
                out_path = work / res["file"]
                self.assertTrue(out_path.is_file())
                with pdf.open(out_path) as out_doc:
                    extracted = out_doc[0].get_text().strip()
                    self.assertTrue(len(extracted) > 4, f"Caja vacia para {dst_code}")
                    self.assertNotIn("Original technical clause", extracted)

    def test_05_missing_uninstalled_pair_raises_clear_error_and_ocr_resolver(self):
        cfg = load_settings(ROOT)
        with tempfile.TemporaryDirectory(prefix="folio-missing-nmt-") as td:
            work = Path(td)
            src = work / "in.pdf"
            with pdf.open() as d:
                p = d.new_page()
                p.insert_text((50, 60), "Bonjour le monde.", fontsize=12)
                d.save(src)
            with self.assertRaises(ProcessingError) as ctx:
                handle_translate_layout(
                    "translate_layout",
                    [src],
                    {"source_lang": "fr", "target_lang": "ja"},
                    work,
                    cfg,
                    work,
                )
            self.assertIn("install-nmt.ps1", str(ctx.exception))

            models = work / "models"
            models.mkdir()
            (models / "fra.traineddata").write_bytes(b"0")
            (models / "eng.traineddata").write_bytes(b"0")
            self.assertEqual(_resolve_ocr_language_for_translation("fr", cfg, work), "fra+eng")
            self.assertEqual(_resolve_ocr_language_for_translation("de", cfg, work), cfg["ocr_language"])

    def test_06_capabilities_and_editor_ui_expose_20_languages(self):
        with tempfile.TemporaryDirectory(prefix="folio-ui-test-") as td:
            app = create_app(Path(td))
            try:
                client = app.test_client()
                caps = client.get("/api/capabilities").get_json()
                langs = caps["addons"]["nmt_languages"]
                self.assertEqual(len(langs), 20)
                editor_html = client.get("/editor", headers={"X-PDF-Client": CLIENT_BUILD}).get_data(as_text=True)
                self.assertIn('id="v2-translate-src"', editor_html)
                self.assertIn('id="v2-translate-dst"', editor_html)
                self.assertIn('<option value="ja">', editor_html)
                self.assertIn('<option value="ar">', editor_html)
            finally:
                app.extensions["instance_lock"].close()


if __name__ == "__main__":
    unittest.main()
