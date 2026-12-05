"""Board verifier: only a confirmed-dead slug is ever removed. No live network."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from app.ingest import verify_boards as vb
from app.ingest.board_http import BoardGone, BoardUnavailable


def posting(n: int, company: str = "Acme Corp") -> dict:
    return {
        "external_id": f"greenhouse:{n}",
        "title": f"Title {n}",
        "company": company,
        "location": "Pune, India",
        "description": "abcde",
        "apply_url": f"https://example.test/{n}",
        "posted_at": None,
        "source": "greenhouse",
    }


def fake_fetch(slug: str):
    if slug == "gone":
        raise BoardGone("HTTP 404")
    if slug == "flaky":
        raise BoardUnavailable("HTTP 429")
    if slug == "quiet":
        return []
    return [posting(n) for n in range(1, 6)]


class VerifyBoardsTests(unittest.TestCase):
    def setUp(self):
        self.fetch = mock.Mock(side_effect=fake_fetch)
        patcher = mock.patch.dict(vb.FETCHERS, {"greenhouse": self.fetch, "lever": self.fetch, "ashby": self.fetch})
        patcher.start()
        self.addCleanup(patcher.stop)

    def verify(self, slugs: list[str]):
        boards = {"greenhouse": slugs, "lever": [], "ashby": []}
        results, rows = vb.verify_boards(boards, workers=2)
        return boards, results, rows

    def test_gone_is_dead(self):
        boards, results, _ = self.verify(["gone", "ok"])
        self.assertEqual([r.status for r in results], ["dead", "live"])
        self.assertEqual(vb.prune_dead(boards, results)["greenhouse"], ["ok"])

    def test_unavailable_is_unknown_and_survives_prune(self):
        boards, results, _ = self.verify(["flaky"])
        self.assertEqual(results[0].status, "unknown")
        self.assertEqual(vb.prune_dead(boards, results)["greenhouse"], ["flaky"])

    def test_zero_jobs_is_empty_and_survives_prune(self):
        boards, results, _ = self.verify(["quiet"])
        self.assertEqual(results[0].status, "empty")
        self.assertEqual(vb.prune_dead(boards, results)["greenhouse"], ["quiet"])

    def test_bad_slug_is_never_requested(self):
        _, results, _ = self.verify(["../admin", "..", "a b"])
        self.assertEqual([r.status for r in results], ["dead", "dead", "dead"])
        self.fetch.assert_not_called()

    def test_duplicates_are_checked_once_and_case_is_kept(self):
        _, results, _ = self.verify(["Ashby", "Ashby"])
        self.assertEqual([r.slug for r in results], ["Ashby"])

    def test_report_names_company_and_sample_titles(self):
        _, results, _ = self.verify(["ok"])
        self.assertEqual(results[0].sample_titles, ["Title 1", "Title 2", "Title 3"])
        report = vb.render_report(results)
        self.assertIn("Acme Corp", report)
        self.assertIn("Title 3", report)
        self.assertNotIn("Title 4", report)

    def test_without_write_the_input_file_is_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "companies.json"
            original = json.dumps({"greenhouse": ["gone", "ok"], "lever": [], "ashby": []})
            source.write_text(original, encoding="utf-8")
            report, rows_out = Path(tmp) / "out" / "r.md", Path(tmp) / "out" / "rows.jsonl"

            vb.run_verify(source, report=report, rows_out=rows_out, write=False)
            self.assertEqual(source.read_text(encoding="utf-8"), original)
            lines = rows_out.read_text(encoding="utf-8").splitlines()
            self.assertEqual(
                sorted(json.loads(lines[0])),
                ["external_id", "location", "posted_at", "source", "title"],
            )
            self.assertTrue(report.exists())

            vb.run_verify(source, write=True)
            self.assertEqual(json.loads(source.read_text(encoding="utf-8"))["greenhouse"], ["ok"])


if __name__ == "__main__":
    unittest.main()
