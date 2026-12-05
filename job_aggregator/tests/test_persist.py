"""Persistence keeps its counters while batching lookups; boards fetch concurrently."""

from __future__ import annotations

import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session

from app.ingest import runner
from app.models import Job


def row(n: int, *, ext: str | None = None, url: str | None = None, digest: str | None = None) -> dict:
    return {
        "external_id": ext or f"greenhouse:{n}",
        "title": f"Role {n}",
        "company": "Acme",
        "location": "",
        "description": "",
        "apply_url": url or f"https://example.test/{n}",
        "posted_at": None,
        "source": "greenhouse",
        "content_hash": digest or f"h{n}",
    }


class PersistTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Job.metadata.create_all(self.engine)
        self.addCleanup(self.engine.dispose)

    def persist(self, rows):
        with Session(self.engine) as session:
            counts = runner.persist_normalized_jobs(session, rows)
            session.commit()
        return counts

    def total(self) -> int:
        with Session(self.engine) as session:
            return session.scalar(select(func.count()).select_from(Job))

    def test_inserted_updated_unchanged_counts(self):
        self.persist([row(1), row(2)])
        counts = self.persist([row(1), row(2, digest="new"), row(3)])
        self.assertEqual(counts, {"examined": 3, "inserted": 1, "updated": 1, "unchanged": 1})

    def test_external_id_collision_with_another_url_is_skipped(self):
        self.persist([row(1)])
        counts = self.persist([row(2, ext="greenhouse:1")])
        self.assertEqual((counts["inserted"], counts["unchanged"]), (0, 1))
        self.assertEqual(self.total(), 1)

    def test_external_id_collision_inside_one_batch_is_skipped(self):
        counts = self.persist([row(1), row(2, ext="greenhouse:1")])
        self.assertEqual((counts["inserted"], counts["unchanged"]), (1, 1))

    def test_same_apply_url_twice_in_one_batch_inserts_one_row(self):
        counts = self.persist([row(1), row(1)])
        self.assertEqual((counts["inserted"], counts["unchanged"]), (1, 1))
        self.assertEqual(self.total(), 1)

    def test_lookups_are_batched(self):
        selects: list[str] = []

        def record(conn, cursor, statement, *_):
            if statement.lstrip().upper().startswith("SELECT"):
                selects.append(statement)

        event.listen(self.engine, "before_cursor_execute", record)
        self.persist([row(n) for n in range(1200)])
        self.assertLessEqual(len(selects), 6)


class CollectTests(unittest.TestCase):
    def collect(self, slugs, fetch):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "companies.json"
        path.write_text(json.dumps({"greenhouse": slugs, "lever": [], "ashby": []}), encoding="utf-8")
        with mock.patch.object(runner, "fetch_greenhouse_jobs", side_effect=fetch), \
             mock.patch.object(runner, "fetch_adzuna_jobs", return_value=[]), \
             mock.patch.object(runner, "fetch_usajobs_jobs", return_value=[]), \
             mock.patch.object(runner, "fetch_public_feed_jobs", return_value=[]):
            return runner.collect_normalized_jobs(path)

    def test_boards_are_fetched_concurrently(self):
        gate = threading.Barrier(2, timeout=2)

        def fetch(slug):
            gate.wait()  # only passes if both boards are in flight at once
            return [row(1 if slug == "a" else 2)]

        _, boards = self.collect(["a", "b"], fetch)
        self.assertEqual(boards["failed_boards"], 0)

    def test_rows_keep_the_order_of_the_board_list(self):
        def fetch(slug):
            if slug == "slow":
                time.sleep(0.05)
                return [row(1)]
            return [row(2)]

        rows, _ = self.collect(["slow", "fast"], fetch)
        self.assertEqual([r["external_id"] for r in rows], ["greenhouse:1", "greenhouse:2"])

    def test_run_totals_report_elapsed_seconds(self):
        with mock.patch.object(runner, "collect_normalized_jobs", return_value=([], {
            "greenhouse_boards": 0, "lever_sites": 0, "ashby_slugs": 0, "adzuna_jobs": 0,
            "community_jobs": 0, "failed_boards": 0, "failed_sources": [],
        })):
            engine = create_engine("sqlite://")
            Job.metadata.create_all(engine)
            self.addCleanup(engine.dispose)
            with Session(engine) as session:
                totals = runner.run_full_ingestion(session, Path("unused"))
        self.assertIn("fetch_seconds", totals)
        self.assertIn("persist_seconds", totals)


if __name__ == "__main__":
    unittest.main()
