"""What a posting says is kept readable: paragraphs, headings, bullets and stated pay. No live network."""

from __future__ import annotations

import unittest
from unittest import mock

from app.ingest import ashby, lever
from app.utils import clean_description


class StructureTests(unittest.TestCase):
    def test_headings_paragraphs_and_bullets_stay_on_their_own_lines(self):
        raw = (
            "&lt;p&gt;We build &lt;strong&gt;tools&lt;/strong&gt;.&lt;/p&gt;&lt;h3&gt;What you&#39;ll do&lt;/h3&gt;"
            "&lt;ul&gt;\n  &lt;li&gt;&lt;p&gt;Ship   features&lt;/p&gt;&lt;/li&gt;\n  &lt;li&gt;Fix&amp;nbsp;bugs&lt;br&gt;&lt;/li&gt;&lt;/ul&gt;"
        )
        self.assertEqual(clean_description(raw), "We build tools.\nWhat you'll do\n• Ship features\n• Fix bugs")


def ashby_job(**extra):
    return {"id": "1", "title": "SRE", "jobUrl": "https://example.test/1", "descriptionPlain": "Run things", **extra}


def salary(minimum, maximum, currency="USD", interval="1 YEAR"):
    return {"summaryComponents": [
        {"compensationType": "EquityPercentage", "interval": "NONE", "currencyCode": None, "minValue": None, "maxValue": None},
        {"compensationType": "Salary", "interval": interval, "currencyCode": currency, "minValue": minimum, "maxValue": maximum},
    ]}


class AshbyPayTests(unittest.TestCase):
    def description(self, job):
        calls = []

        def fake(url, params=None, **_):
            calls.append(params)
            return {"jobs": [job]}

        with mock.patch.object(ashby, "fetch_board_json", side_effect=fake):
            rows = ashby.fetch_ashby_jobs("Acme")
        self.assertEqual(calls, [{"includeCompensation": "true"}])
        return rows[0]["description"]

    def test_published_salary_is_written_above_the_text(self):
        job = ashby_job(shouldDisplayCompensationOnJobPostings=True, compensation=salary(207000, 285000))
        self.assertEqual(self.description(job), "Pay: USD 207000 - 285000\nRun things")

    def test_hourly_pay_says_so(self):
        job = ashby_job(shouldDisplayCompensationOnJobPostings=True, compensation=salary(40, 50, interval="1 HOUR"))
        self.assertEqual(self.description(job), "Pay: USD 40 - 50 per hour\nRun things")

    def test_pay_the_employer_hides_or_that_cannot_be_read_is_left_out(self):
        for job in (
            ashby_job(shouldDisplayCompensationOnJobPostings=False, compensation=salary(1, 2)),
            ashby_job(shouldDisplayCompensationOnJobPostings=True, compensation=salary(100000, 120000, "CAD")),
            ashby_job(shouldDisplayCompensationOnJobPostings=True, compensation=salary(9000, 9500, interval="1 MONTH")),
            ashby_job(shouldDisplayCompensationOnJobPostings=True, compensation=salary(None, None)),
        ):
            self.assertEqual(self.description(job), "Run things")


class LeverTests(unittest.TestCase):
    def description(self, **extra):
        posting = {"id": "a", "text": "Recruiter", "hostedUrl": "https://example.test/a", "description": "<div>Hire people</div>",
                   "lists": [{"text": "Requirements", "content": "<li>Patience</li>"}], **extra}
        with mock.patch.object(lever, "fetch_board_json", return_value=[posting]):
            return lever.fetch_lever_jobs("acme")[0]["description"]

    def test_lists_and_closing_text_keep_their_shape(self):
        self.assertEqual(
            self.description(additional="<p>Perks</p>"),
            "Hire people\nRequirements\n• Patience\nPerks",
        )

    def test_a_published_yearly_range_is_written_above_the_text(self):
        pay = {"min": 90000, "max": 110000, "currency": "USD", "interval": "per-year-salary"}
        self.assertTrue(self.description(salaryRange=pay).startswith("Pay: USD 90000 - 110000\nHire people"))

    def test_monthly_and_empty_ranges_are_left_out(self):
        for pay in ({"min": 5000, "max": 5000, "currency": "INR", "interval": "per-month-salary"},
                    {"min": 0, "max": 0, "currency": "INR", "interval": "per-year-salary"}):
            self.assertTrue(self.description(salaryRange=pay).startswith("Hire people"))


if __name__ == "__main__":
    unittest.main()
