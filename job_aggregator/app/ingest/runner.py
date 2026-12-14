"""
Orchestrates multi-ATS ingestion + persistence with dedupe rules.

Dedup strategy:
  - Primary key for uniqueness in DB: apply_url (unique constraint).
  - external_id also unique for debugging / cross-system reconciliation.

When apply_url exists but content_hash changed → refresh textual fields & wipe embedding so matcher re-encodes.
"""

from __future__ import annotations

import json
import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.ingest.adzuna import fetch_adzuna_jobs
from app.ingest.ashby import fetch_ashby_jobs
from app.ingest.base import env_int
from app.ingest.company_logos import save_companies_via_rest, save_companies_via_session
from app.ingest.greenhouse import fetch_greenhouse_jobs
from app.ingest.lever import fetch_lever_jobs
from app.ingest.sync_rss import fetch_public_feed_jobs
from app.ingest.usajobs import fetch_usajobs_jobs
from app.ingest.limits import close_jobs_via_rest, limit_rows, trim_jobs_via_rest
from app.models import Job

LOG = logging.getLogger(__name__)

# Board-backed feeds: safe to prune when a full ingest no longer lists an apply_url.
_PRUNE_ATS_SOURCES = frozenset({"greenhouse", "lever", "ashby"})
# Adzuna is search-based and optional (keys may be unset); never bulk-prune it via
# INGEST_PRUNE_MISSING — a transient empty response would wipe the partition.


def prune_jobs_missing_from_fetch(
    session: Session,
    apply_urls: set[str],
    *,
    min_fetched: int,
    skip_sources: frozenset[str] = frozenset(),
) -> int:
    """
    Delete ATS-backed rows whose apply_url was not returned in this ingest pass.

    Guarded by min_fetched so a transient empty API response does not wipe the table.
    """
    if len(apply_urls) < min_fetched:
        LOG.info(
            "Skipping prune: fetched URLs (%s) < INGEST_PRUNE_MIN_FETCHED (%s)",
            len(apply_urls),
            min_fetched,
        )
        return 0
    # A source with a failed board is missing URLs for reasons other than closed roles.
    if skip_sources:
        LOG.warning("Not pruning sources with failed boards: %s", ", ".join(sorted(skip_sources)))
    sources = _PRUNE_ATS_SOURCES - skip_sources
    if not sources:
        return 0
    res = session.execute(delete(Job).where(Job.source.in_(sources), Job.apply_url.not_in(apply_urls)))
    removed = int(res.rowcount or 0)
    if removed:
        LOG.info("Pruned %s jobs no longer returned by ATS feeds", removed)
    return removed


def open_employer_urls(rows: list[dict[str, Any]]) -> list[str]:
    """Every apply link the employer boards returned, including jobs the size limit leaves out."""
    return [row["apply_url"] for row in rows if row.get("source") in _PRUNE_ATS_SOURCES]


def load_companies(path: Path) -> dict[str, list[str]]:
    if not path.exists():
        raise FileNotFoundError(f"Missing companies file: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("companies.json must be a JSON object")
    out: dict[str, list[str]] = {}
    for key in ("greenhouse", "lever", "ashby"):
        raw = data.get(key, [])
        if raw is None:
            out[key] = []
        elif isinstance(raw, list):
            out[key] = [str(x).strip() for x in raw if str(x).strip()]
        else:
            raise ValueError(f"companies.{key} must be a list")
    return out


def collect_normalized_jobs(companies_path: Path) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch all ATS boards and return normalized rows + board/site counts."""
    companies = load_companies(companies_path)
    boards: dict[str, Any] = {
        "greenhouse_boards": 0,
        "lever_sites": 0,
        "ashby_slugs": 0,
        "adzuna_jobs": 0,
        "usajobs_jobs": 0,
        "community_jobs": 0,
    }
    all_rows: list[dict[str, Any]] = []

    targets: list[tuple[str, str, Any]] = []
    for source, count_key, fetch in (
        ("greenhouse", "greenhouse_boards", fetch_greenhouse_jobs),
        ("lever", "lever_sites", fetch_lever_jobs),
        ("ashby", "ashby_slugs", fetch_ashby_jobs),
    ):
        boards[count_key] = len(companies[source])
        targets.extend((source, slug, fetch) for slug in companies[source])

    def fetch_board(target: tuple[str, str, Any]) -> list[dict[str, Any]] | None:
        source, slug, fetch = target
        try:
            return fetch(slug)
        except Exception as exc:  # one bad board must not end the run
            LOG.warning("Board failed source=%s slug=%s error=%s %s", source, slug, type(exc).__name__, exc)
            return None

    failed: list[str] = []
    with ThreadPoolExecutor(max_workers=env_int("INGEST_WORKERS", 8, min_value=1, max_value=32)) as pool:
        # map() yields in list order, so dedupe results do not depend on which board answers first.
        for (source, _, _), rows in zip(targets, pool.map(fetch_board, targets)):
            if rows is None:
                failed.append(source)
            else:
                all_rows.extend(rows)
    boards["failed_boards"] = len(failed)
    boards["failed_sources"] = sorted(set(failed))

    adzuna_rows = fetch_adzuna_jobs()
    boards["adzuna_jobs"] = len(adzuna_rows)
    all_rows.extend(adzuna_rows)

    usajobs_rows = fetch_usajobs_jobs()
    boards["usajobs_jobs"] = len(usajobs_rows)
    all_rows.extend(usajobs_rows)

    community_rows = fetch_public_feed_jobs()
    boards["community_jobs"] = len(community_rows)
    all_rows.extend(community_rows)

    boards["open_urls"] = open_employer_urls(all_rows)
    return limit_rows(all_rows), boards


def _chunks(values: list[str], size: int = 500):
    unique = list(dict.fromkeys(values))
    for start in range(0, len(unique), size):
        yield unique[start : start + size]


def persist_normalized_jobs(session: Session, normalized_jobs: list[dict[str, Any]]) -> dict[str, int]:
    """
    Upsert normalized rows into Job table.

    Returns counters for observability / CLI reporting.
    """
    counts = {"examined": 0, "inserted": 0, "updated": 0, "unchanged": 0}

    # Two lookups per chunk instead of one or two per row.
    by_url: dict[str, Job] = {}
    url_by_external_id: dict[str, str] = {}
    for chunk in _chunks([row["apply_url"] for row in normalized_jobs]):
        for job in session.scalars(select(Job).where(Job.apply_url.in_(chunk))):
            by_url[job.apply_url] = job
    for chunk in _chunks([row["external_id"] for row in normalized_jobs]):
        found = session.execute(select(Job.external_id, Job.apply_url).where(Job.external_id.in_(chunk)))
        url_by_external_id.update({external_id: url for external_id, url in found})

    for row in normalized_jobs:
        counts["examined"] += 1
        apply_url = row["apply_url"]
        external_id = row["external_id"]

        existing = by_url.get(apply_url)
        if existing is not None:
            if existing.content_hash == row["content_hash"]:
                existing.posted_at = row["posted_at"]
                counts["unchanged"] += 1
                continue
            existing.external_id = external_id
            url_by_external_id[external_id] = apply_url
            existing.title = row["title"]
            existing.company = row["company"]
            existing.location = row["location"]
            existing.description = row["description"]
            existing.posted_at = row["posted_at"]
            existing.source = row["source"]
            existing.kind = row.get("kind") or "listing"
            existing.classification = row.get("classification") or "employer_hiring"
            existing.is_community = bool(row.get("is_community", False))
            existing.content_hash = row["content_hash"]
            existing.embedding_json = None
            existing.embedding_model_version = None
            counts["updated"] += 1
            continue

        # New row — guard against external_id collision with different URL (rare ATS glitch).
        conflict_url = url_by_external_id.get(external_id)
        if conflict_url is not None:
            LOG.warning(
                "Skipping external_id collision (different URL?): ext=%s existing_url=%s new_url=%s",
                external_id,
                conflict_url,
                apply_url,
            )
            counts["unchanged"] += 1
            continue

        job = Job(
            external_id=external_id,
            title=row["title"],
            company=row["company"],
            location=row["location"],
            description=row["description"],
            apply_url=apply_url,
            posted_at=row["posted_at"],
            source=row["source"],
            kind=row.get("kind") or "listing",
            classification=row.get("classification") or "employer_hiring",
            is_community=bool(row.get("is_community", False)),
            content_hash=row["content_hash"],
            embedding_json=None,
            embedding_model_version=None,
        )
        session.add(job)
        by_url[apply_url] = job
        url_by_external_id[external_id] = apply_url
        counts["inserted"] += 1

    session.flush()
    return counts


def run_full_ingestion_via_rest(companies_path: Path) -> dict[str, Any]:
    """Fetch ATS feeds and upsert rows via Supabase PostgREST (service role key)."""
    from app.ingest.supabase_rest import _supabase_rest_base_and_key, persist_normalized_jobs_via_rest

    started = time.monotonic()
    all_rows, boards = collect_normalized_jobs(companies_path)
    fetched = time.monotonic()
    open_urls = boards.pop("open_urls", [])
    totals: dict[str, Any] = {
        **boards,
        "normalized_rows": len(all_rows),
        "inserted": 0,
        "updated": 0,
        "unchanged": 0,
        "pruned": 0,
        "ingestion_backend": "supabase_rest",
    }
    agg = persist_normalized_jobs_via_rest(all_rows)
    totals["companies_saved"] = save_companies_via_rest(all_rows, *_supabase_rest_base_and_key())
    totals["closed"] = close_jobs_via_rest(*_supabase_rest_base_and_key(), open_urls) or 0
    totals["pruned"] = trim_jobs_via_rest(*_supabase_rest_base_and_key()) or 0
    totals["inserted"] = agg["inserted"]
    totals["updated"] = agg["updated"]
    totals["unchanged"] = agg["unchanged"]
    totals["upserted"] = agg["upserted"]
    totals["fetch_seconds"] = round(fetched - started, 1)
    totals["persist_seconds"] = round(time.monotonic() - fetched, 1)
    LOG.info("Ingest timing fetch=%ss persist=%ss", totals["fetch_seconds"], totals["persist_seconds"])

    LOG.info(
        "Ingest complete (REST) boards/gh=%s lever=%s ashby=%s adzuna=%s community=%s rows=%s upserted=%s",
        totals["greenhouse_boards"],
        totals["lever_sites"],
        totals["ashby_slugs"],
        totals["adzuna_jobs"],
        totals["community_jobs"],
        totals["normalized_rows"],
        totals["upserted"],
    )
    return totals


def run_full_ingestion(session: Session, companies_path: Path) -> dict[str, Any]:
    """Fetch every configured board/site/slug and persist normalized rows."""
    started = time.monotonic()
    all_rows, boards = collect_normalized_jobs(companies_path)
    fetched = time.monotonic()
    open_urls = boards.pop("open_urls", [])

    totals: dict[str, Any] = {
        **boards,
        "normalized_rows": len(all_rows),
        "inserted": 0,
        "updated": 0,
        "unchanged": 0,
        "pruned": 0,
        "ingestion_backend": "postgresql",
    }

    agg = persist_normalized_jobs(session, all_rows)
    totals["companies_saved"] = save_companies_via_session(session, all_rows)
    session.flush()
    try:
        with session.begin_nested():
            closed = session.execute(text("select public.close_jobs(:urls)"), {"urls": open_urls}).scalar()
            totals["closed"] = int(closed or 0)
    except Exception as exc:  # the migration may not be applied yet; the rows are already saved
        LOG.warning("close_jobs unavailable: %s", exc)
    try:
        with session.begin_nested():
            totals["pruned"] = int(session.execute(text("select public.trim_jobs()")).scalar() or 0)
    except Exception as exc:  # the migration may not be applied yet; the rows are already saved
        LOG.warning("trim_jobs unavailable: %s", exc)
    totals["inserted"] = agg["inserted"]
    totals["updated"] = agg["updated"]
    totals["unchanged"] = agg["unchanged"]

    prune_flag = os.getenv("INGEST_PRUNE_MISSING", "").strip().lower()
    if prune_flag in ("1", "true", "yes"):
        try:
            min_fetched = int(os.getenv("INGEST_PRUNE_MIN_FETCHED", "80").strip())
        except ValueError:
            min_fetched = 80
        fetched_urls = {row["apply_url"] for row in all_rows}
        totals["pruned"] = prune_jobs_missing_from_fetch(
            session,
            fetched_urls,
            min_fetched=min_fetched,
            skip_sources=frozenset(boards["failed_sources"]),
        )

    totals["fetch_seconds"] = round(fetched - started, 1)
    totals["persist_seconds"] = round(time.monotonic() - fetched, 1)
    LOG.info("Ingest timing fetch=%ss persist=%ss", totals["fetch_seconds"], totals["persist_seconds"])
    LOG.info(
        "Ingest complete boards/gh=%s lever=%s ashby=%s adzuna=%s community=%s rows=%s inserted=%s updated=%s unchanged=%s pruned=%s",
        totals["greenhouse_boards"],
        totals["lever_sites"],
        totals["ashby_slugs"],
        totals["adzuna_jobs"],
        totals["community_jobs"],
        totals["normalized_rows"],
        totals["inserted"],
        totals["updated"],
        totals["unchanged"],
        totals["pruned"],
    )

    return totals
