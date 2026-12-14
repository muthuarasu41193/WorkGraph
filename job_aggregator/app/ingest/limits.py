"""
Keeps the jobs table inside the free database plan. The importers write only a spread of the newest
postings of every field, and ask the database to trim after a run (public.trim_jobs).

The field patterns mirror public.jobs_field in supabase/migrations/20261216120000_jobs_limit.sql.
"""

from __future__ import annotations

import logging
import os
import re
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

import requests

LOG = logging.getLogger(__name__)

_START = r"(^|[^a-z])"
_FIELDS: tuple[tuple[str, str], ...] = (
    ("sales", r"sales|account executive|account manager|business development|customer success|partnership|bdr|sdr|revenue"),
    ("healthcare", r"nurs|clinical|clinician|medical|physician|pharmac|therapist|dental|patient|health ?care|caregiver|surgeon|hospital"),
    ("legal", r"legal|counsel|attorney|paralegal|lawyer|compliance|regulatory"),
    ("finance", r"financ|accountant|accounting|audit|tax([^a-z]|$|ation)|payroll|controller|treasury|bookkeep|underwrit|actuar"),
    ("hr", r"recruit|talent|human resources|hr([^a-z]|$)|people (ops|partner|operations|business)"),
    ("marketing", r"marketing|seo([^a-z]|$)|content|brand|growth|social media|communications|copywrit|community manager|pr([^a-z]|$)"),
    ("design", r"design|ux|ui([^a-z]|$)|creative|illustrat|animator|art director"),
    ("product", r"product (manager|owner|lead|management|operations|director)|program manager|project manager|scrum|technical program"),
    ("data", r"data|analytics|analyst|machine learning|ml([^a-z]|ops)|ai([^a-z]|$)|artificial|scientist|statistic"),
    ("support", r"support|help ?desk|customer (service|care|experience)|service desk|technician"),
    ("education", r"teacher|professor|instructor|tutor|lecturer|curriculum|education|trainer|faculty"),
    ("operations", r"operations|logistics|supply chain|warehouse|procurement|facilit|administrat|office|coordinator|driver|manufactur|production|assistant"),
    ("engineering", r"engineer|developer|devops|sre([^a-z]|$)|architect|programmer|software|qa([^a-z]|$)|tester|firmware|embedded|backend|frontend|full ?stack|security"),
)
_COMPILED = tuple((name, re.compile(_START + "(" + pattern + ")", re.IGNORECASE)) for name, pattern in _FIELDS)

# Written a little above what the database keeps, so its own trim decides the final set.
DEFAULT_LISTINGS = 6500
DEFAULT_COMMUNITY = 800
PER_FIELD = 700
PER_COMPANY = 6
MAX_DESCRIPTION = 12000
# Postings read from the employer's own board. Keep in step with direct_employer in the database.
DIRECT_SOURCES = frozenset({"greenhouse", "lever", "ashby", "workday", "smartrecruiters", "usajobs"})


def job_field(title: str | None) -> str:
    text = title or ""
    for name, pattern in _COMPILED:
        if pattern.search(text):
            return name
    return "other"


def _newest_first(row: dict[str, Any]) -> tuple[int, float]:
    posted = row.get("posted_at")
    if isinstance(posted, datetime):
        stamp = (posted if posted.tzinfo else posted.replace(tzinfo=timezone.utc)).timestamp()
        return (1, stamp)
    if isinstance(posted, str) and posted:
        try:
            return (1, datetime.fromisoformat(posted.replace("Z", "+00:00")).timestamp())
        except ValueError:
            pass
    return (0, 0.0)


def limit_rows(
    rows: list[dict[str, Any]],
    *,
    listings: int | None = None,
    community: int | None = None,
) -> list[dict[str, Any]]:
    """Every field's postings, employer boards first then newest, plus the newest community posts."""
    listing_cap = listings if listings is not None else int(os.getenv("JOBS_KEEP_LISTINGS", DEFAULT_LISTINGS))
    community_cap = community if community is not None else int(os.getenv("JOBS_KEEP_COMMUNITY", DEFAULT_COMMUNITY))

    community_rows = sorted((r for r in rows if r.get("is_community")), key=_newest_first, reverse=True)[:community_cap]

    by_field: dict[str, list[dict[str, Any]]] = defaultdict(list)
    listed = (r for r in rows if not r.get("is_community"))
    for row in sorted(listed, key=lambda r: (r.get("source") in DIRECT_SOURCES, _newest_first(r)), reverse=True):
        by_field[job_field(row.get("title"))].append(row)

    spread: list[tuple[int, int, dict[str, Any]]] = []
    for field_rows in by_field.values():
        per_company: dict[str, int] = defaultdict(int)
        position = 0
        for row in field_rows:
            company = str(row.get("company") or "").strip().lower()
            if per_company[company] >= PER_COMPANY:
                continue
            per_company[company] += 1
            position += 1
            if position > PER_FIELD:
                break
            spread.append((position, -int(_newest_first(row)[1]), row))
    spread.sort(key=lambda item: (item[0], item[1]))
    kept = [row for _, _, row in spread[:listing_cap]]

    for row in kept + community_rows:
        description = row.get("description")
        if isinstance(description, str) and len(description) > MAX_DESCRIPTION:
            row["description"] = description[:MAX_DESCRIPTION]
    LOG.info("Job limit: %s fetched -> %s listings + %s community posts", len(rows), len(kept), len(community_rows))
    return kept + community_rows


def close_jobs_via_rest(base: str, key: str, open_urls: list[str]) -> int | None:
    """Ask the database to drop jobs their employer's board no longer lists. Never fails the ingest."""
    if not open_urls:
        return 0
    return _call_rpc(base, key, "close_jobs", {"open_urls": open_urls})


def trim_jobs_via_rest(base: str, key: str) -> int | None:
    """Ask the database to drop everything outside its keep set. Never fails the ingest."""
    return _call_rpc(base, key, "trim_jobs", {})


def _call_rpc(base: str, key: str, name: str, body: dict[str, Any]) -> int | None:
    try:
        resp = requests.post(
            f"{base}/rest/v1/rpc/{name}",
            json=body,
            headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            timeout=float(os.getenv("HTTP_TIMEOUT_SECONDS", "60")),
        )
        if resp.status_code == 200:
            removed = resp.json()
            LOG.info("%s removed %s rows", name, removed)
            return int(removed) if isinstance(removed, int) else None
        LOG.warning("%s failed (HTTP %s): %s", name, resp.status_code, (resp.text or "")[:200])
    except requests.RequestException as exc:
        LOG.warning("%s failed: %s", name, exc)
    return None
