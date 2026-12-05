"""A failed board request is not the same as a board with no jobs. No live network."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import requests
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.config import HTTP_MAX_RETRIES
from app.ingest import board_http, greenhouse, runner
from app.models import Job


def response(status: int, body=None, *, bad_json: bool = False):
    resp = mock.Mock(status_code=status)
    resp.json.side_effect = ValueError("not json") if bad_json else None
    resp.json.return_value = body
    return resp


def row(source: str, n: int) -> dict:
    return {
        "external_id": f"{source}:{n}",
        "title": "Role",
        "company": "Acme",
        "location": "",
        "description": "",
        "apply_url": f"https://example.test/{source}/{n}",
        "posted_at": None,
        "source": source,
        "content_hash": f"h{source}{n}",
    }


class FetchBoardJsonTests(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(board_http.time, "sleep")
        patcher.start()
        self.addCleanup(patcher.stop)

    def get(self, **kwargs):
        patcher = mock.patch.object(board_http.requests, "get", **kwargs)
        self.addCleanup(patcher.stop)
        return patcher.start()

    def test_404_raises_gone_without_retry(self):
        get = self.get(return_value=response(404))
        with self.assertRaises(board_http.BoardGone):
            board_http.fetch_board_json("https://example.test/x")
        self.assertEqual(get.call_count, 1)

    def test_429_retries_then_raises_unavailable(self):
        get = self.get(return_value=response(429))
        with self.assertRaises(board_http.BoardUnavailable):
            board_http.fetch_board_json("https://example.test/x")
        self.assertEqual(get.call_count, HTTP_MAX_RETRIES)

    def test_timeout_retries_then_raises_unavailable(self):
        get = self.get(side_effect=requests.Timeout())
        with self.assertRaises(board_http.BoardUnavailable):
            board_http.fetch_board_json("https://example.test/x")
        self.assertEqual(get.call_count, HTTP_MAX_RETRIES)

    def test_403_and_non_json_raise_unavailable_at_once(self):
        for reply in (response(403), response(200, bad_json=True)):
            with mock.patch.object(board_http.requests, "get", return_value=reply) as get:
                with self.assertRaises(board_http.BoardUnavailable):
                    board_http.fetch_board_json("https://example.test/x")
            self.assertEqual(get.call_count, 1)

    def test_wrong_payload_shape_is_unavailable_not_empty(self):
        with mock.patch.object(greenhouse, "fetch_board_json", return_value={"oops": 1}):
            with self.assertRaises(board_http.BoardUnavailable):
                greenhouse.fetch_greenhouse_jobs("acme")


class RunnerFailureTests(unittest.TestCase):
    def companies(self, data: dict) -> Path:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "companies.json"
        path.write_text(json.dumps(data), encoding="utf-8")
        return path

    def test_one_failed_board_does_not_stop_the_run(self):
        def greenhouse_fetch(token):
            if token == "broken":
                raise board_http.BoardUnavailable("503")
            return [row("greenhouse", 1)]

        path = self.companies({"greenhouse": ["broken", "ok"], "lever": ["fine"], "ashby": []})
        with mock.patch.object(runner, "fetch_greenhouse_jobs", side_effect=greenhouse_fetch), \
             mock.patch.object(runner, "fetch_lever_jobs", return_value=[row("lever", 1)]), \
             mock.patch.object(runner, "fetch_adzuna_jobs", return_value=[]), \
             mock.patch.object(runner, "fetch_usajobs_jobs", return_value=[]), \
             mock.patch.object(runner, "fetch_public_feed_jobs", return_value=[]):
            rows, boards = runner.collect_normalized_jobs(path)

        self.assertEqual([r["external_id"] for r in rows], ["greenhouse:1", "lever:1"])
        self.assertEqual(boards["failed_boards"], 1)
        self.assertEqual(boards["failed_sources"], ["greenhouse"])

    def test_prune_skips_source_with_a_failed_board(self):
        engine = create_engine("sqlite://")
        Job.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        with Session(engine) as session:
            runner.persist_normalized_jobs(session, [row("greenhouse", 1), row("lever", 1), row("lever", 2)])
            removed = runner.prune_jobs_missing_from_fetch(
                session,
                {row("lever", 1)["apply_url"]},
                min_fetched=1,
                skip_sources=frozenset({"greenhouse"}),
            )
            left = sorted(session.scalars(select(Job.external_id)).all())

        self.assertEqual(removed, 1)
        self.assertEqual(left, ["greenhouse:1", "lever:1"])


if __name__ == "__main__":
    unittest.main()
