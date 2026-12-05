"""
Check every board slug against its public ATS API.

Only a confirmed-dead slug (404/410, or a slug that cannot be valid) is removed.
Anything uncertain stays on the list and is reported as ``unknown``.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from app.ingest.ashby import fetch_ashby_jobs
from app.ingest.board_http import BoardGone
from app.ingest.greenhouse import fetch_greenhouse_jobs
from app.ingest.lever import fetch_lever_jobs
from app.ingest.runner import load_companies
from app.utils import LOG

FETCHERS = {
    "greenhouse": fetch_greenhouse_jobs,
    "lever": fetch_lever_jobs,
    "ashby": fetch_ashby_jobs,
}
_SLUG = re.compile(r"^[A-Za-z0-9._-]+$")
_ROW_FIELDS = ("source", "external_id", "title", "location", "posted_at")
_SAMPLE = 3


@dataclass
class BoardResult:
    ats: str
    slug: str
    status: str  # live | empty | dead | unknown
    company: str = ""
    job_count: int = 0
    sample_titles: list[str] = field(default_factory=list)
    description_chars: int = 0


def _valid_slug(slug: str) -> bool:
    return bool(_SLUG.match(slug)) and bool(slug.strip("."))


def _check(ats: str, slug: str) -> tuple[BoardResult, list[dict[str, Any]]]:
    if not _valid_slug(slug):
        return BoardResult(ats, slug, "dead"), []
    try:
        rows = FETCHERS[ats](slug)
    except BoardGone:
        return BoardResult(ats, slug, "dead"), []
    except Exception as exc:  # anything uncertain keeps the slug
        LOG.warning("Could not verify ats=%s slug=%s error=%s %s", ats, slug, type(exc).__name__, exc)
        return BoardResult(ats, slug, "unknown"), []
    if not rows:
        return BoardResult(ats, slug, "empty"), []
    result = BoardResult(
        ats,
        slug,
        "live",
        company=str(rows[0].get("company") or ""),
        job_count=len(rows),
        sample_titles=[str(r.get("title") or "") for r in rows[:_SAMPLE]],
        description_chars=sum(len(r.get("description") or "") for r in rows),
    )
    return result, rows


def verify_boards(
    boards: dict[str, list[str]], *, workers: int = 8
) -> tuple[list[BoardResult], list[dict[str, Any]]]:
    targets = [(ats, slug) for ats in FETCHERS for slug in dict.fromkeys(boards.get(ats, []))]
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        checked = list(pool.map(lambda t: _check(*t), targets))
    return [result for result, _ in checked], [row for _, rows in checked for row in rows]


def prune_dead(boards: dict[str, list[str]], results: list[BoardResult]) -> dict[str, list[str]]:
    dead = {(r.ats, r.slug) for r in results if r.status == "dead"}
    return {
        ats: [slug for slug in dict.fromkeys(slugs) if (ats, slug) not in dead]
        for ats, slugs in boards.items()
    }


def _cell(text: str) -> str:
    return text.replace("|", "/").replace("\n", " ")


def render_report(results: list[BoardResult]) -> str:
    statuses = Counter(r.status for r in results)
    megabytes = sum(r.description_chars for r in results) / 1_000_000
    lines = [
        "# Board verification",
        "",
        f"Boards checked: {len(results)}. "
        + ", ".join(f"{name}: {statuses.get(name, 0)}" for name in ("live", "empty", "dead", "unknown")),
        "",
        f"Jobs on live boards: {sum(r.job_count for r in results)}. "
        f"Description text: {megabytes:.1f} MB (characters / 1,000,000).",
        "",
        "| ATS | Boards | Live | Jobs |",
        "|---|---|---|---|",
    ]
    for ats in FETCHERS:
        mine = [r for r in results if r.ats == ats]
        live = sum(1 for r in mine if r.status == "live")
        lines.append(f"| {ats} | {len(mine)} | {live} | {sum(r.job_count for r in mine)} |")
    lines += ["", "| ATS | Slug | Status | Company | Jobs | Sample titles |", "|---|---|---|---|---|---|"]
    for r in results:
        samples = "; ".join(r.sample_titles)
        lines.append(
            f"| {r.ats} | {_cell(r.slug)} | {r.status} | {_cell(r.company)} | {r.job_count} | {_cell(samples)} |"
        )
    return "\n".join(lines) + "\n"


def _write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def _row_line(row: dict[str, Any]) -> str:
    out = {key: row.get(key) for key in _ROW_FIELDS}
    if isinstance(out["posted_at"], datetime):
        out["posted_at"] = out["posted_at"].isoformat()
    return json.dumps(out, ensure_ascii=False)


def run_verify(
    source: Path,
    *,
    report: Path | None = None,
    rows_out: Path | None = None,
    write: bool = False,
    workers: int = 8,
) -> list[BoardResult]:
    boards = load_companies(source)
    results, rows = verify_boards(boards, workers=workers)
    if report:
        _write_text(report, render_report(results))
    if rows_out:
        _write_text(rows_out, "".join(_row_line(row) + "\n" for row in rows))
    if write:
        _write_text(source, json.dumps(prune_dead(boards, results), indent=2) + "\n")
    return results
