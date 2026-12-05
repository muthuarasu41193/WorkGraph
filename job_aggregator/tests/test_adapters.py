"""ATS adapters: descriptions arrive as plain, capped text. No live network."""

from __future__ import annotations

import unittest
from unittest import mock

from app.ingest import ashby, greenhouse, lever
from app.utils import clean_description


class AdapterDescriptionTests(unittest.TestCase):
    def test_greenhouse_requests_content_and_returns_plain_text(self):
        calls: list[tuple[str, dict | None]] = []

        def fake(url, params=None, **_):
            calls.append((url, params))
            if url.endswith("/jobs"):
                return {
                    "jobs": [
                        {
                            "id": 1,
                            "title": "Data Engineer",
                            "absolute_url": "https://example.test/1",
                            "content": "&lt;p&gt;Own the &amp;amp; pipeline&lt;/p&gt;",
                        }
                    ]
                }
            return {"name": "Acme"}

        with mock.patch.object(greenhouse, "fetch_board_json", side_effect=fake):
            rows = greenhouse.fetch_greenhouse_jobs("acme")

        jobs_params = [p for u, p in calls if u.endswith("/jobs")][0]
        self.assertEqual(jobs_params, {"content": "true"})
        self.assertEqual(rows[0]["description"], "Own the & pipeline")

    def test_lever_description_has_no_html(self):
        posting = {
            "id": "a",
            "text": "Recruiter",
            "hostedUrl": "https://example.test/a",
            "description": "<div><b>Hire</b> people</div>",
            "lists": [{"text": "You will", "content": "<li>Source candidates</li>"}],
        }
        with mock.patch.object(lever, "fetch_board_json", return_value=[posting]):
            rows = lever.fetch_lever_jobs("acme")

        self.assertNotIn("<", rows[0]["description"])
        self.assertIn("Source candidates", rows[0]["description"])

    def test_ashby_plain_text_keeps_angle_brackets(self):
        job = {
            "id": "z",
            "title": "SRE",
            "jobUrl": "https://example.test/z",
            "descriptionPlain": "Latency < 5ms and uptime > 99%",
        }
        with mock.patch.object(ashby, "fetch_board_json", return_value={"jobs": [job]}):
            rows = ashby.fetch_ashby_jobs("Acme")

        self.assertEqual(rows[0]["description"], "Latency < 5ms and uptime > 99%")

    def test_ashby_html_fallback_is_stripped(self):
        job = {"id": "y", "title": "SRE", "jobUrl": "https://example.test/y", "descriptionHtml": "<p>On call</p>"}
        with mock.patch.object(ashby, "fetch_board_json", return_value={"jobs": [job]}):
            rows = ashby.fetch_ashby_jobs("Acme")

        self.assertEqual(rows[0]["description"], "On call")

    def test_description_is_capped(self):
        self.assertEqual(len(clean_description("a" * 20_000)), 12_000)


if __name__ == "__main__":
    unittest.main()
