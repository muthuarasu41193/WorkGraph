"""A write the database cancels for taking too long is retried in smaller pieces, not fatal to the run."""

from __future__ import annotations

import json
import unittest
from unittest import mock

from app.ingest import supabase_rest

_TIMEOUT = '{"code":"57014","message":"canceling statement due to statement timeout"}'


def _row(n: int) -> dict:
    return {
        "external_id": f"e{n}", "title": "t", "company": "c", "location": "l", "description": "d",
        "apply_url": f"https://x/{n}", "posted_at": None, "source": "lever", "content_hash": "h",
    }


def _post(slowest_allowed: int, never: str = "", status: int = 500, body: str = _TIMEOUT):
    """A database that cancels writes of more than slowest_allowed rows, or any holding the row `never`."""
    written: list[str] = []

    def post(*_args, data: str, **_kwargs):
        ids = [r["external_id"] for r in json.loads(data)]
        if len(ids) > slowest_allowed or never in ids:
            return mock.Mock(status_code=status, text=body)
        written.extend(ids)
        return mock.Mock(status_code=201, text="")

    return post, written


def _upsert(rows: list[dict]) -> tuple[int, int]:
    return supabase_rest._upsert_chunk(endpoint="e", headers={}, params={}, rows=rows)


class UpsertTimeoutTests(unittest.TestCase):
    def test_a_cancelled_batch_is_written_in_smaller_pieces(self):
        post, written = _post(slowest_allowed=3)
        with mock.patch.object(supabase_rest.requests, "post", side_effect=post):
            self.assertEqual(_upsert([_row(n) for n in range(10)]), (10, 0))
        self.assertEqual(written, [f"e{n}" for n in range(10)])

    def test_a_row_that_still_times_out_alone_is_skipped_and_the_rest_are_written(self):
        post, written = _post(slowest_allowed=10, never="e2")
        with mock.patch.object(supabase_rest.requests, "post", side_effect=post):
            self.assertEqual(_upsert([_row(n) for n in range(5)]), (4, 1))
        self.assertNotIn("e2", written)

    def test_other_errors_still_stop_the_run(self):
        post, _ = _post(slowest_allowed=0, status=401, body='{"message":"bad key"}')
        with mock.patch.object(supabase_rest.requests, "post", side_effect=post):
            with self.assertRaises(RuntimeError):
                _upsert([_row(1), _row(2)])


if __name__ == "__main__":
    unittest.main()
