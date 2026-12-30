"""Every source goes through normalize_job, so line breaks must survive it. No live network."""

from __future__ import annotations

import unittest

from app.ingest.base import compact_text, normalize_job
from app.ingest.jobicy import _plain


def normalized(description):
    row = normalize_job(
        source="arbeitnow", external_id="1", title="Technician", company="Acme", location="Berlin",
        description=description, apply_url="https://example.test/1", posted_at=None,
    )
    assert row is not None
    return row["description"]


class NormalizeDescriptionTests(unittest.TestCase):
    def test_header_lines_and_html_blocks_stay_apart(self):
        raw = compact_text(
            "Tags: Operations",
            "Types: Full Time",
            "<h2>Company\nOverview</h2><p>We deliver   food.</p><ul><li>Fix things</li></ul>",
        )
        self.assertEqual(
            normalized(raw),
            "Tags: Operations\nTypes: Full Time\nCompany Overview\nWe deliver food.\n• Fix things",
        )

    def test_plain_text_keeps_its_own_line_breaks(self):
        self.assertEqual(normalized("About us\nWe build.\n\nYour tasks\n• Ship"), "About us\nWe build.\nYour tasks\n• Ship")

    def test_jobicy_lists_read_as_words(self):
        self.assertEqual(_plain(["Finance & Accounting", "Legal"]), "Finance & Accounting, Legal")
        self.assertEqual(_plain("Senior"), "Senior")
        self.assertEqual(_plain(None), "")


if __name__ == "__main__":
    unittest.main()
