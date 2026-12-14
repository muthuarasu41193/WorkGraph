"""Which jobs come in, which are kept and which are removed. No live network."""

from __future__ import annotations

import os
import unittest
from unittest import mock

from app.ingest import greenhouse, limits, reddit, runner


def listing(title, company, day, source="greenhouse"):
    return {
        "title": title,
        "company": company,
        "posted_at": f"2026-12-{day:02d}T00:00:00+00:00",
        "is_community": False,
        "description": "x",
        "source": source,
    }


class PostedDateTests(unittest.TestCase):
    def test_greenhouse_uses_the_first_published_date_not_the_last_edit(self):
        job = {
            "id": 1,
            "title": "Data Engineer",
            "absolute_url": "https://example.test/1",
            "content": "x",
            "first_published": "2026-10-01T00:00:00Z",
            "updated_at": "2026-12-13T00:00:00Z",
        }

        def fake(url, params=None, **_):
            return {"jobs": [job]} if url.endswith("/jobs") else {"name": "Acme"}

        with mock.patch.object(greenhouse, "fetch_board_json", side_effect=fake):
            rows = greenhouse.fetch_greenhouse_jobs("acme")

        self.assertEqual(rows[0]["posted_at"].date().isoformat(), "2026-10-01")


class DirectFirstTests(unittest.TestCase):
    def test_employer_listings_are_kept_before_newer_job_board_copies(self):
        rows = [listing(f"Software Engineer {i}", f"Agg {i}", 20, "arbeitnow") for i in range(5)]
        rows += [listing(f"Software Engineer D{i}", f"Emp {i}", 1) for i in range(3)]
        kept = limits.limit_rows(rows, listings=4, community=0)
        self.assertEqual(sum(1 for r in kept if r["source"] == "greenhouse"), 3)


class ClosedJobTests(unittest.TestCase):
    def test_open_links_are_every_employer_link_fetched_not_only_the_kept_ones(self):
        rows = [
            {"source": "greenhouse", "apply_url": "https://a/1"},
            {"source": "lever", "apply_url": "https://a/2"},
            {"source": "arbeitnow", "apply_url": "https://a/3"},
        ]
        self.assertEqual(runner.open_employer_urls(rows), ["https://a/1", "https://a/2"])

    def test_the_database_is_asked_to_remove_closed_jobs(self):
        reply = mock.Mock(status_code=200)
        reply.json.return_value = 3
        with mock.patch.object(limits.requests, "post", return_value=reply) as post:
            self.assertEqual(limits.close_jobs_via_rest("https://db", "key", ["https://a/1"]), 3)
        self.assertEqual(post.call_args.args[0], "https://db/rest/v1/rpc/close_jobs")
        self.assertEqual(post.call_args.kwargs["json"], {"open_urls": ["https://a/1"]})

    def test_nothing_is_asked_when_nothing_was_fetched(self):
        with mock.patch.object(limits.requests, "post") as post:
            self.assertEqual(limits.close_jobs_via_rest("https://db", "key", []), 0)
        post.assert_not_called()


class RedditTests(unittest.TestCase):
    def test_reddit_is_off_unless_subreddits_are_named(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("REDDIT_SUBREDDITS", None)
            self.assertEqual(reddit._load_subreddits(), [])


if __name__ == "__main__":
    unittest.main()
